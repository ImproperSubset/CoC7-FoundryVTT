import { documents, settings } from './foundry-stubs.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7ChatDamage from '../coc7/apps/chat-damage.js'
import CoC7ModelsActorDocumentClass from '../coc7/models/actor/document-class.js'
import CoC7ModelsItemTalentSystem from '../coc7/models/item/talent-system.js'
import CoC7PickTalentDialog from '../coc7/apps/pick-talent-dialog.js'

// Pulp Cthulhu, p. 24, the talents table, Tough Guy: "may spend 10 Luck points to shrug off up to 5 hit points worth of damage taken in one combat round"; offered on each loss until invoked, never reaching back to a loss before it (diary decision 2026-12-09: Tough Guy's budget once per combat round)
settings.pulpRuleIgnoreMajorWounds = false
settings.pulpRuleLuckHalfSanityLoss = false
settings.displayActorOnCard = false
globalThis.ui = { notifications: { warn: () => {} } }

/**
 * A talent with one Luck-for-loss adjustment
 * @param {object} options
 * @param {string} options.id
 * @param {string} options.name
 * @param {string} options.type takingDamage or takingSanityLoss
 * @param {object} options.config the adjustment's config
 * @returns {object}
 */
function talent ({ id = 'toughGuy', name = 'Tough Guy', type = 'takingDamage', config = { type: 'fixed', luckValue: '10', reductionValue: '5', perRound: true } } = {}) {
  return {
    id,
    name,
    type: 'talent',
    link: name,
    system: Object.assign(Object.create(CoC7ModelsItemTalentSystem.prototype), { adjustments: [{ type, config }] })
  }
}

/**
 * Set a value at a dotted path, making each object on the way
 * @param {object} object
 * @param {string} key
 * @param {any} value
 */
function setPath (object, key, value) {
  const keys = key.split('.')
  const last = keys.pop()
  keys.reduce((c, k) => (c[k] ??= {}), object)[last] = value
}

/**
 * An investigator with 15 hit points, 60 Sanity and 50 Luck, holding the given talents
 * @param {Array} talents
 * @returns {CoC7ModelsActorDocumentClass}
 */
function investigator (talents = [talent()]) {
  const actor = new CoC7ModelsActorDocumentClass()
  const items = Object.assign([...talents], { get: id => talents.find(doc => doc.id === id) })
  const data = {
    system: {
      attribs: {
        hp: { value: 15, max: 15 },
        armor: { value: '0' },
        lck: { value: 50 },
        san: { value: 60, max: 99, dailyLoss: 0, dailyLimit: 12 }
      },
      schema: { getField: () => ({ getField: () => ({}) }) }
    },
    flags: {}
  }
  Object.defineProperties(actor, {
    uuid: { value: 'Actor.investigator' },
    system: { value: data.system },
    flags: { value: data.flags },
    items: { value: items },
    updates: { value: [] },
    update: {
      value: async function (changes) {
        this.updates.push(changes)
        for (const key in changes) {
          setPath(data, key, changes[key])
        }
        return this
      }
    },
    getFlag: { value: (scope, key) => key.split('.').reduce((c, k) => c?.[k], data.flags[scope]) },
    conditionsSet: { value: async () => {} },
    hasConditionStatus: { value: () => false },
    reasons: { value: [] },
    getReasonSanLoss: { value: () => ({ immunity: false }) },
    setReasonSanLoss: {
      value: async function (reason, loss) {
        this.reasons.push([reason, loss])
      }
    }
  })
  return actor
}

/**
 * A started combat in the given round holding the actor
 * @param {string} id
 * @param {int} round
 * @param {object} actor
 * @returns {object}
 */
function combat (id, round, actor) {
  return { id, round, started: true, combatants: [{ actor: { uuid: actor.uuid } }] }
}

/**
 * Put the actor in the given combats, the first viewed
 * @param {Array} combats
 */
function inCombats (combats) {
  game.combats = combats
  game.combat = combats[0] ?? null
}

/**
 * Stub the Pick Talent dialog: each call is recorded with the talents it offers, and answered by the next answer given, a function of the dialog's config
 * @param {object} t the test context
 * @param {Array} answers
 * @returns {Array} each call's offered talent names and lossMax
 */
function dialog (t, answers) {
  const calls = []
  t.mock.method(CoC7PickTalentDialog, 'create', async (config) => {
    calls.push({ offered: config.options.map(option => option.talent.name), lossMax: config.lossMax })
    return answers.shift()(config)
  })
  return calls
}

// The player enables Tough Guy alone: 10 Luck for 5 points, used up to the loss
const invokeToughGuy = config => ({ spentLuck: 10, reductionValue: Math.min(5, config.lossMax), talents: [{ id: 'toughGuy', luck: 10, loss: 5, used: Math.min(5, config.lossMax) }] })
// The player takes the loss
const decline = () => ({ spentLuck: 0, reductionValue: 0 })

/**
 * Put the actor in the given combats and hit it for 3, the player invoking Tough Guy, whose 5 shrug off all 3; the next dialog is answered by taking the loss
 * @param {object} t the test context
 * @param {object} actor
 * @param {Array} combats
 * @returns {Promise<Array>} the dialog's calls, as dialog gives them
 */
async function invokedOnThree (t, actor, combats) {
  inCombats(combats)
  const calls = dialog(t, [invokeToughGuy, decline])
  assert.equal(await actor.dealDamage(3, { ignoreArmor: true, taken: true }), 0)
  return calls
}

/**
 * A second hit of 4 after invokedOnThree, where no budget may be kept: the talent is offered again, the player takes the whole loss, and nothing is stored
 * @param {object} actor
 * @param {Array} calls from invokedOnThree
 */
async function offeredAgainWithNoBudget (actor, calls) {
  assert.equal(await actor.dealDamage(4, { ignoreArmor: true, taken: true }), 4)
  assert.equal(calls.length, 2)
  assert.equal(actor.getFlag('CoC7', 'talentRound'), undefined)
}

test('in a combat round Tough Guy is offered, invoked on a hit of 3, and its 2 left reduce the next hit of 4 to 2 with no dialog; a third hit that round takes it all, not offered', async (t) => {
  const actor = investigator()
  inCombats([combat('combat1', 1, actor)])
  const calls = dialog(t, [invokeToughGuy])
  // 3 damage, all shrugged off, for 10 Luck
  assert.equal(await actor.dealDamage(3, { ignoreArmor: true, taken: true }), 0)
  assert.deepEqual(calls, [{ offered: ['Tough Guy'], lossMax: 3 }])
  assert.equal(actor.system.attribs.lck.value, 40)
  assert.equal(actor.system.attribs.hp.value, 15)
  assert.deepEqual(actor.getFlag('CoC7', 'talentRound.takingDamage.toughGuy'), { combatId: 'combat1', round: 1, left: 2 })
  // 4 damage, 2 of it from what Tough Guy has left
  const report = {}
  assert.equal(await actor.dealDamage(4, { ignoreArmor: true, taken: true, report }), 2)
  assert.equal(calls.length, 1)
  assert.deepEqual(report.budget, [{ name: 'Tough Guy', loss: 2 }])
  assert.equal(actor.system.attribs.hp.value, 13)
  assert.equal(actor.system.attribs.lck.value, 40)
  // 4 more, nothing left and not offered again this round
  const spent = {}
  assert.equal(await actor.dealDamage(4, { ignoreArmor: true, taken: true, report: spent }), 4)
  assert.equal(calls.length, 1)
  assert.deepEqual(spent.budget, [])
  assert.equal(actor.system.attribs.hp.value, 9)
})

test('a new round offers Tough Guy afresh', async (t) => {
  const actor = investigator()
  const first = combat('combat1', 1, actor)
  const calls = await invokedOnThree(t, actor, [first])
  first.round = 2
  assert.equal(await actor.dealDamage(4, { ignoreArmor: true, taken: true }), 4)
  assert.deepEqual(calls, [{ offered: ['Tough Guy'], lossMax: 3 }, { offered: ['Tough Guy'], lossMax: 4 }])
  assert.equal(actor.system.attribs.hp.value, 11)
})

test('another combat offers Tough Guy afresh', async (t) => {
  const actor = investigator()
  const calls = await invokedOnThree(t, actor, [combat('combat1', 1, actor)])
  inCombats([combat('combat2', 1, actor)])
  assert.equal(await actor.dealDamage(4, { ignoreArmor: true, taken: true }), 4)
  assert.equal(calls.length, 2)
})

test('outside combat Tough Guy is offered on each hit and keeps no budget', async (t) => {
  const actor = investigator()
  const calls = await invokedOnThree(t, actor, [])
  // The 3 all shrugged off
  assert.equal(actor.system.attribs.hp.value, 15)
  await offeredAgainWithNoBudget(actor, calls)
  assert.equal(actor.system.attribs.hp.value, 11)
})

test('a combat the actor is not in does not count', async (t) => {
  const actor = investigator()
  const calls = await invokedOnThree(t, actor, [{ id: 'elsewhere', round: 1, started: true, combatants: [{ actor: { uuid: 'Actor.other' } }] }])
  await offeredAgainWithNoBudget(actor, calls)
})

test('a hit before Tough Guy is invoked is never reduced, and the budget starts at the hit that invokes it', async (t) => {
  const actor = investigator()
  inCombats([combat('combat1', 1, actor)])
  const calls = dialog(t, [decline, invokeToughGuy])
  assert.equal(await actor.dealDamage(3, { ignoreArmor: true, taken: true }), 3)
  assert.equal(actor.getFlag('CoC7', 'talentRound'), undefined)
  // 4 damage, all shrugged off, 1 left
  assert.equal(await actor.dealDamage(4, { ignoreArmor: true, taken: true }), 0)
  assert.equal(calls.length, 2)
  assert.equal(actor.system.attribs.hp.value, 12)
  assert.deepEqual(actor.getFlag('CoC7', 'talentRound.takingDamage.toughGuy'), { combatId: 'combat1', round: 1, left: 1 })
})

test('a loss not taken, such as a cost or an edit of the value, keeps today\'s dialog and leaves the budget alone', async (t) => {
  const actor = investigator()
  const calls = await invokedOnThree(t, actor, [combat('combat1', 1, actor)])
  assert.equal(await actor.dealDamage(4, { ignoreArmor: true }), 4)
  assert.deepEqual(calls[1], { offered: ['Tough Guy'], lossMax: 4 })
  assert.deepEqual(actor.getFlag('CoC7', 'talentRound.takingDamage.toughGuy'), { combatId: 'combat1', round: 1, left: 2 })
})

test('a talent not set per combat round is offered on every hit, in combat too', async (t) => {
  const actor = investigator([talent({ config: { type: 'fixed', luckValue: '10', reductionValue: '5', perRound: false } })])
  const calls = await invokedOnThree(t, actor, [combat('combat1', 1, actor)])
  await offeredAgainWithNoBudget(actor, calls)
})

test('a budget used up still leaves another talent offered, for what remains of the loss', async (t) => {
  const thickSkin = talent({ id: 'thickSkin', name: 'Thick Skin', config: { type: 'fixed', luckValue: '5', reductionValue: '1' } })
  const actor = investigator([talent(), thickSkin])
  const calls = await invokedOnThree(t, actor, [combat('combat1', 1, actor)])
  // 4 damage: 2 from Tough Guy's budget, the 2 left go to the dialog, which offers Thick Skin alone
  assert.equal(await actor.dealDamage(4, { ignoreArmor: true, taken: true }), 2)
  assert.deepEqual(calls[1], { offered: ['Thick Skin'], lossMax: 2 })
})

test('Sanity loss in combat takes a per combat round talent\'s budget the same way, through loseSan', async (t) => {
  const steady = talent({ id: 'steady', name: 'Steady', type: 'takingSanityLoss' })
  const actor = investigator([steady])
  inCombats([combat('combat1', 1, actor)])
  const calls = dialog(t, [config => ({ spentLuck: 10, reductionValue: Math.min(5, config.lossMax), talents: [{ id: 'steady', luck: 10, loss: 5, used: Math.min(5, config.lossMax) }] })])
  await actor.loseSan('Ghoul', 3)
  assert.equal(actor.system.attribs.san.value, 60)
  const report = {}
  await actor.loseSan('Ghoul', 4, { report })
  // 4 lost less the 2 left
  assert.equal(actor.system.attribs.san.value, 58)
  assert.deepEqual(report.budget, [{ name: 'Steady', loss: 2 }])
  assert.equal(actor.system.attribs.san.dailyLoss, 2)
  assert.equal(calls.length, 1)
})

test('the loss a reason keeps is the loss the actor took, once the round\'s budget reduced it', async (t) => {
  const steady = talent({ id: 'steady', name: 'Steady', type: 'takingSanityLoss' })
  const actor = investigator([steady])
  inCombats([combat('combat1', 1, actor)])
  dialog(t, [config => ({ spentLuck: 10, reductionValue: Math.min(5, config.lossMax), talents: [{ id: 'steady', luck: 10, loss: 5, used: Math.min(5, config.lossMax) }] })])
  // 3 lost, all taken by Steady, 2 left: the Ghoul has cost no Sanity yet
  const first = {}
  await actor.loseSan('Ghoul', 3, { report: first })
  assert.equal(first.taken, 0)
  // 4 lost, 2 of it from Steady's 2 left: the actor and the Ghoul's record lose 2
  const second = {}
  await actor.loseSan('Ghoul', 4, { report: second })
  assert.equal(second.taken, 2)
  assert.deepEqual(actor.reasons, [['Ghoul', 2]])
})

test('a Sanity value set from the sheet keeps today\'s dialog, the budget unused', async (t) => {
  const steady = talent({ id: 'steady', name: 'Steady', type: 'takingSanityLoss' })
  const actor = investigator([steady])
  inCombats([combat('combat1', 1, actor)])
  const calls = dialog(t, [config => ({ spentLuck: 10, reductionValue: Math.min(5, config.lossMax), talents: [{ id: 'steady', luck: 10, loss: 5, used: Math.min(5, config.lossMax) }] }), decline])
  await actor.loseSan('Ghoul', 3)
  await actor.setSan(56)
  assert.equal(actor.system.attribs.san.value, 56)
  assert.equal(calls.length, 2)
})

test('the dialog gives each enabled talent\'s Luck, its uncapped reduction and the part of the loss it takes, in its order', async () => {
  const ratio = talent({ id: 'resilient', name: 'Resilient', config: { type: 'ratio', luckValue: '1', reductionValue: '1' } })
  const config = {
    options: [{ talent: talent(), enabled: true, luck: 0 }, { talent: ratio, enabled: true, luck: 4 }, { talent: talent({ id: 'off', name: 'Off' }), enabled: false, luck: 0 }],
    adjustmentType: 'takingDamage',
    lossMax: 7,
    output: { spentLuck: 0, reductionValue: 0, talents: [] }
  }
  await new CoC7PickTalentDialog({}, {}, config)._prepareContext({})
  // Tough Guy 5 of the 7, Resilient's 4 bought by 4 Luck takes the other 2
  assert.deepEqual(config.output, {
    spentLuck: 14,
    reductionValue: 7,
    talents: [{ id: 'toughGuy', luck: 10, loss: 5, used: 5 }, { id: 'resilient', luck: 4, loss: 4, used: 2 }]
  })
})

test('the damage card\'s Inflict adds a line for the part a talent\'s round budget took, then one for the wound and the conditions it applied', async (t) => {
  documents['Actor.attacker'] = { isToken: false, img: '', name: 'Attacker', uuid: 'Actor.attacker', system: { attribs: { db: { value: '0' } } } }
  documents['Actor.target'] = {
    isToken: false,
    img: '',
    name: 'Target',
    uuid: 'Actor.target',
    async dealDamage (amount, options) {
      options.report.budget = [{ name: 'Tough Guy', loss: 2 }]
      options.report.wound = 'majorWound'
      options.report.conditions = ['criticalWounds', 'prone']
      return amount - 2
    }
  }
  const message = {
    id: 'message',
    rolls: [{ total: 4, render: async () => '' }],
    flags: { CoC7: { load: { as: 'CoC7ChatDamage', attackerUuid: 'Actor.attacker', cardOpen: true, damageRange: 'normal', ignoreArmor: true, isCritical: false, isDamageInflicted: false, isImpale: false, resultText: '', rollDamage: true, targetArmor: '0', targetUuid: 'Actor.target' } } }
  }
  const saved = []
  t.mock.method(CoC7ChatDamage.prototype, 'updateMessage', async function () {
    const data = await this.getTemplateData()
    saved.push([data.roundBudgetLines, data.woundLines])
  })
  await CoC7ChatDamage._onClickEvent({ currentTarget: { dataset: { action: 'dealDamage' } } }, message)
  // Saved first as inflicted, then again with the lines once the damage is dealt
  assert.deepEqual(saved, [[[], []], [['CoC7.Talent.RoundBudgetUsed'], ['CoC7.Wound.Major. CoC7.Wound.ConditionsApplied']]])
})
