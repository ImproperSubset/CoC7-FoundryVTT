import { documents, settings } from './foundry-stubs.js'
import { changes, EMPTY_COSTS, investigator, setRolls, TestDialog, TestRoll } from './actor-costs.js'
import { skillWithEffects } from './item-effects.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7ActorCosts from '../coc7/apps/actor-costs.js'
import CoC7ChaseParticipant from '../coc7/models/chase/participant.js'
import CoC7ChaseParticipantDialog from '../coc7/apps/chase-participant-dialog.js'
import CoC7ChatChaseObstacle from '../coc7/apps/chat-chase-obstacle.js'
import CoC7ChatCombinedMessage from '../coc7/apps/chat-combined-message.js'
import CoC7ChatOpposedMessage from '../coc7/apps/chat-opposed-message.js'
import CoC7Check from '../coc7/apps/check.js'
import CoC7DicePool from '../coc7/apps/dice-pool.js'
import CoC7ModelsActorDocumentClass from '../coc7/models/actor/document-class.js'
import CoC7ModelsItemChaseSheet from '../coc7/models/item/chase-sheet.js'
import CoC7RollNormalize from '../coc7/apps/roll-normalize.js'

game.user = { id: 'user', isGM: false }
settings.stanbyGMRolls = false
settings.xpEnabled = false
game.users = { filter: () => [] }
ChatMessage.applyRollMode = chatData => chatData
globalThis.document = { querySelector: () => ({ classList: { remove: () => {} } }) }

const PSYCHOMETRY = 'i.skill.psychometry'
const PSYCHOLOGY = 'i.skill.psychology'
const MP_SPENT_9 = { isPush: false, losses: [{ name: 'hint.mp', value: '-9 CoC7.Points' }], dice: ['<roll>hint.mp: 1D6+4 = 9</roll>'] }

/**
 * An effect of Psychometry's own, not applied to the actor, with Override changes
 * @param {object} values values keyed by change key
 * @param {object} options itemEffect options replacing the defaults
 * @returns {object} itemEffect options
 */
function ownEffect (values, options = {}) {
  return { name: 'Drains the psychic', changes: Object.entries(values).map(([key, value]) => ({ key, mode: 5, type: 'override', value })), ...options }
}

// The same cost set by each of the two things that can set it, the talent's adjustment matching Psychometry and Psychometry's own effect
const COST_SOURCES = {
  'a talent': {},
  'the skill\'s own effect': { costs: [], psychometryEffects: [ownEffect({ 'system.skillCost.mp': '1D6+4' })] }
}

/**
 * A skill Item as the actor carries it
 * @param {string} cocid
 * @param {string} name
 * @param {Array} effects itemEffect options of each of its own effects
 * @returns {object}
 */
function skill (cocid, name, effects = []) {
  const doc = skillWithEffects({ cocid, name, effects })
  documents[doc.uuid] = doc
  return doc
}

/**
 * A talent with one Cost on Skill Check adjustment
 * @param {string} cocid
 * @param {Array} costs
 * @returns {object}
 */
function talent (cocid, costs) {
  return {
    type: 'talent',
    effects: [],
    system: {
      appliesToKey: () => false,
      adjustments: [{ type: 'costOnSkillCheck', config: { cocid, costs } }]
    }
  }
}

/**
 * An investigator with Psychometry and Psychology, and a talent costing as given for the CoC ID pattern
 * @param {object} options
 * @param {string} options.pattern
 * @param {Array} options.costs
 * @param {Array} options.psychometryEffects itemEffect options of each of Psychometry's own effects
 * @param {integer} options.mp
 * @param {boolean} options.canUpdate
 * @returns {object}
 */
function psychic ({ pattern = PSYCHOMETRY, costs = [{ modify: 'mp', value: '1D6+4' }], psychometryEffects = [], mp = 10, canUpdate = true } = {}) {
  const skills = [skill(PSYCHOMETRY, 'Psychometry', psychometryEffects), skill(PSYCHOLOGY, 'Psychology')]
  const items = Object.assign([...skills, talent(pattern, costs)], {
    get: id => skills.find(doc => doc.id === id)
  })
  const actor = investigator({ mp, items, canUpdate })
  actor.system.infos = { type: '' }
  actor.system.special = {}
  actor.getFirstItemByCoCID = cocid => skills.find(doc => doc.flags.CoC7.cocidFlag.id === cocid)
  actor.getItemByName = name => skills.find(doc => doc.name === name)
  actor.getItemOrAdd = async key => skills.find(doc => doc.uuid === key)
  actor.getRollData = () => ({ pow: 50 })
  documents[actor.uuid] = actor
  return actor
}

/**
 * Count the d100s rolled and pushed, without rolling dice
 * @param {object} t
 * @returns {object}
 */
function countD100s (t) {
  return {
    roll: t.mock.method(CoC7DicePool.prototype, 'roll', async () => {}),
    pushRoll: t.mock.method(CoC7DicePool.prototype, 'pushRoll', async () => {})
  }
}

/**
 * Roll a skill from the actor's sheet, answering its roll dialog
 * @param {object} t
 * @param {object} actor
 * @param {string} name
 * @param {boolean} confirmed whether the roll dialog is confirmed or cancelled
 * @returns {CoC7Check|undefined}
 */
async function rollFromSheet (t, actor, name, confirmed = true) {
  t.mock.method(CoC7RollNormalize, 'createRoll', async () => confirmed)
  return await CoC7RollNormalize.trigger({
    actor,
    cardType: CoC7RollNormalize.CARD_TYPE.NORMAL,
    chatMessage: false,
    itemUuid: 'Item.' + name.toLowerCase(),
    rollType: CoC7RollNormalize.ROLL_TYPE.SKILL
  })
}

/**
 * The saved flags of a check card, the template data it renders being stubbed
 * @param {object} t
 * @param {CoC7Check} check
 * @returns {object}
 */
async function savedCard (t, check) {
  t.mock.method(CoC7Check.prototype, 'getTemplateData', async () => ({ actorUuid: 'Actor.investigator' }))
  const chatData = await check.getChatData()
  return { id: 'message', speaker: {}, rolls: [], flags: chatData.flags }
}

/**
 * Click a check card's button, returning the check it saved
 * @param {object} t
 * @param {object} message
 * @param {string} action
 * @returns {CoC7Check|undefined}
 */
async function clickCheckCard (t, message, action) {
  let updated
  t.mock.method(CoC7Check.prototype, 'updateMessage', function () {
    updated = this
  })
  await CoC7Check._onClickEvent({ currentTarget: { dataset: { action } } }, message)
  return updated
}

/**
 * A combined card's saved message rolling the skills together
 * @param {Array} keys each skill's roll key
 * @returns {object}
 */
function combinedMessage (keys = ['Item.psychometry', 'Item.psychology']) {
  return {
    id: 'message',
    flags: {
      CoC7: {
        load: {
          as: 'CoC7ChatCombinedMessage',
          actorRolls: {
            'Actor/investigator': {
              rolls: keys.map(key => ({ type: 'skill', key, poolModifier: 0 })),
              dicePool: CoC7DicePool.newPool({}).toObject()
            }
          },
          cardOpen: true,
          combinedFixed: false,
          combinedType: 'all',
          isCombat: false
        }
      }
    }
  }
}

/**
 * Roll the investigator's d100 on a combined card rolling the skills together
 * @param {object} t
 * @param {Array} keys each skill's roll key
 * @returns {Function} gives the card as last saved
 */
async function rollCombined (t, keys) {
  let updated
  t.mock.method(CoC7ChatCombinedMessage.prototype, 'updateMessage', function () {
    updated = this
  })
  t.mock.method(CoC7ChatCombinedMessage.prototype, 'getTemplateData', async () => ({ rollActors: {} }))
  await CoC7ChatCombinedMessage._onClickEvent({ currentTarget: { dataset: { action: 'rollActor', actorUuid: 'Actor.investigator' } } }, combinedMessage(keys))
  return () => updated
}

/**
 * Roll a chase obstacle's skill check for the actor, the check being the option
 * @param {object} t
 * @param {object} actor
 * @param {object} option the participant's list option the obstacle names, { name, type, key }
 */
async function rollChaseObstacle (t, actor, option) {
  t.mock.method(CoC7ChatChaseObstacle.prototype, 'updateMessage', () => {})
  documents['Item.chase'] = {
    system: {
      allParticipants: async () => ({
        all: [{ uuid: 'participant', actor, listOptions: [option] }]
      })
    }
  }
  const load = { as: 'CoC7ChatChaseObstacle', chaseUuid: 'Item.chase', participantId: 'participant', obstacle: { checkName: option.name }, dicePool: CoC7DicePool.newPool({}).toObject() }
  for (const key of ['breakOrNegotiateDefined', 'cardOpen', 'cardResolved', 'checkThreshold', 'closed', 'consumeBonusDice', 'failedConsequencesRolled', 'forward', 'locationId', 'hasBonusDice', 'ignoreArmor', 'movementActionArray', 'movePlayer', 'obstacleDamageRolled', 'obstacleDefined', 'obstacleDestroyed', 'playerActionDefined', 'reflectObstacleChanges', 'targetArmor', 'totalActionCost', 'totalCautiousApproach', 'totalObstacleDamage', 'tryToBreak', 'tryToNegotiate', 'weaponKey', 'weaponOtherDamage']) {
    load[key] = (key === 'totalActionCost' ? 0 : false)
  }
  const classes = new Set()
  const button = { dataset: { action: 'rollSkillCheck' }, classList: { contains: name => classes.has(name), add: name => classes.add(name), remove: name => classes.delete(name) } }
  await CoC7ChatChaseObstacle._onClickEvent({ currentTarget: button }, { id: 'message', flags: { CoC7: { load } } })
}

/**
 * Dreaming, a skill the investigator does not have, as the world or a compendium holds it with its own cost, which the CoC ID lookup finds
 * @returns {object}
 */
function dreamingElsewhere () {
  const dreaming = skillWithEffects({ cocid: 'i.skill.dreaming', name: 'Dreaming', effects: [ownEffect({ 'system.skillCost.mp': '1D6+4' })] })
  game.CoC7 = { cocid: { fromCoCIDBest: async ({ cocid }) => (cocid === 'i.skill.dreaming' ? [dreaming] : []) } }
  return dreaming
}

/**
 * Click Roll Speed Check on the chase participant dialog for the actor, rolling Psychometry
 * @param {object} t
 * @param {object} actor
 * @param {boolean} confirmed whether the roll dialog is confirmed or cancelled
 * @returns {object} the participant's speed check
 */
async function rollSpeedCheckFromDialog (t, actor, confirmed = true) {
  foundry.applications.api.ApplicationV2.prototype._onRender = async () => {}
  foundry.applications.ux.DragDrop = class {
    /**
     * Nothing to drag in a test
     */
    bind () {}
  }
  CONFIG.Actor.documentClass = { everyField: async () => [{ name: 'Psychometry', type: 'skill', value: 40, uuid: 'Item.psychometry' }] }
  t.mock.method(CoC7RollNormalize, 'createRoll', async () => confirmed)
  t.mock.method(CoC7Check.prototype, 'getTemplateData', async () => ({ actorUuid: actor.uuid }))
  const dialog = new CoC7ChaseParticipantDialog({ participant: { docUuid: actor.uuid, speedCheck: { name: 'Psychometry' } } })
  let onClick
  dialog.element = { querySelectorAll: () => [{ addEventListener: (type, listener) => { onClick = listener } }] }
  dialog.render = () => {}
  await dialog._onRender({}, {})
  await onClick({ currentTarget: { dataset: { action: 'rollSpeedCheck' } } })
  return dialog.coc7Config.participant.speedCheck
}

for (const [source, options] of Object.entries(COST_SOURCES)) {
  /**
   * Run a test of a cost set by this source, with the rolls set
   * @param {string} name
   * @param {Function} fn
   * @returns {Promise}
   */
  const on = (name, fn) => test('a cost set by ' + source + ': ' + name, async (t) => {
    setRolls({ '1D6+4': 9 })
    await fn(t)
  })

  on('a skill roll spends its rolled MP before its d100', async (t) => {
    const actor = psychic({ ...options, mp: 10 })
    const d100s = countD100s(t)
    const check = await rollFromSheet(t, actor, 'Psychometry')
    // 10 MP less the 9 rolled
    assert.deepEqual(changes(actor), { update: [{ 'system.attribs.mp.value': 1 }], loseSanity: [], dealDamage: [] })
    assert.equal(d100s.roll.mock.callCount(), 1)
    assert.deepEqual((await savedCard(t, check)).flags.CoC7.load.costsSpent, [MP_SPENT_9])
  })

  on('the card carries its cost roll on its message, so Dice So Nice shows it, and a card loaded again carries none', async (t) => {
    const actor = psychic({ ...options, mp: 10 })
    countD100s(t)
    const check = await rollFromSheet(t, actor, 'Psychometry')
    t.mock.method(CoC7Check.prototype, 'getTemplateData', async () => ({ actorUuid: 'Actor.investigator' }))
    // The 1D6+4 rolled, then the d100's own, none here as countD100s rolls none
    assert.deepEqual((await check.getChatData()).rolls.map(roll => roll.formula + '=' + roll.total), ['1D6+4=9'])
    const loaded = await CoC7Check.loadFromMessage(await savedCard(t, check))
    assert.deepEqual((await loaded.getChatData()).rolls, [])
  })

  on('the cost is rolled with the actor\'s roll data', async (t) => {
    const actor = psychic({ ...options, mp: 10 })
    countD100s(t)
    await rollFromSheet(t, actor, 'Psychometry')
    assert.deepEqual(TestRoll.rollData, [{ pow: 50 }])
  })

  on('a push spends again and the card keeps both spends', async (t) => {
    const actor = psychic({ ...options, mp: 20 })
    const d100s = countD100s(t)
    const message = await savedCard(t, await rollFromSheet(t, actor, 'Psychometry'))
    const pushed = await clickCheckCard(t, message, 'push')
    // 20 MP less 9 on the roll, then 11 MP less 9 on the push
    assert.deepEqual(changes(actor).update, [{ 'system.attribs.mp.value': 11 }, { 'system.attribs.mp.value': 2 }])
    assert.equal(d100s.pushRoll.mock.callCount(), 1)
    assert.deepEqual((await savedCard(t, pushed)).flags.CoC7.load.costsSpent, [MP_SPENT_9, { ...MP_SPENT_9, isPush: true }])
  })

  on('a standby card spends when it is rolled, not when it is made', async (t) => {
    const actor = psychic({ ...options, mp: 10 })
    const d100s = countD100s(t)
    const check = new CoC7Check()
    check.actor = actor.uuid
    check.standby = true
    await check.rollSkill('Item.psychometry')
    assert.deepEqual(changes(actor).update, [])
    const rolled = await clickCheckCard(t, await savedCard(t, check), 'rollCheckCard')
    assert.deepEqual(changes(actor).update, [{ 'system.attribs.mp.value': 1 }])
    assert.equal(d100s.roll.mock.callCount(), 1)
    assert.deepEqual((await savedCard(t, rolled)).flags.CoC7.load.costsSpent, [MP_SPENT_9])
  })

  on('a user who cannot change the actor spends nothing and rolls no d100', async (t) => {
    const actor = psychic({ ...options, mp: 10, canUpdate: false })
    const d100s = countD100s(t)
    const warned = t.mock.method(ui.notifications, 'warn')
    assert.equal(await rollFromSheet(t, actor, 'Psychometry'), undefined)
    assert.deepEqual(TestRoll.formulas, [])
    assert.deepEqual(changes(actor), { update: [], loseSanity: [], dealDamage: [] })
    assert.equal(d100s.roll.mock.callCount(), 0)
    assert.deepEqual(warned.mock.calls.map(call => call.arguments[0]), ['CoC7.SkillCheckCostOwnerMustRoll'])
  })

  on('an opposed card spends when the actor\'s skill is rolled, and keeps the spend', async (t) => {
    const actor = psychic({ ...options, mp: 10 })
    const d100s = countD100s(t)
    let updated
    t.mock.method(CoC7ChatOpposedMessage.prototype, 'updateMessage', function () {
      updated = this
    })
    t.mock.method(CoC7ChatOpposedMessage.prototype, 'getTemplateData', async () => ({}))
    const message = {
      id: 'message',
      flags: {
        CoC7: {
          load: {
            as: 'CoC7ChatOpposedMessage',
            actorRolls: { 'Actor/investigator': { type: 'skill', key: 'Psychometry', skillUuid: 'Item.psychometry', dicePool: CoC7DicePool.newPool({}).toObject() } },
            advantage: '',
            cardOpen: true,
            isCombat: false,
            isRolling: true
          }
        }
      }
    }
    await CoC7ChatOpposedMessage._onClickEvent({ currentTarget: { dataset: { action: 'rollActor', actorUuid: 'Actor.investigator' } } }, message)
    assert.deepEqual(changes(actor).update, [{ 'system.attribs.mp.value': 1 }])
    assert.equal(d100s.roll.mock.callCount(), 1)
    assert.deepEqual((await updated.getChatData()).flags.CoC7.load.actorRolls['Actor/investigator'].costsSpent, [MP_SPENT_9])
  })

  on('a combined card spends the cost once for its d100, and again on a push', async (t) => {
    const actor = psychic({ pattern: 'i.skill.psych*', ...options, mp: 20 })
    const d100s = countD100s(t)
    const updated = await rollCombined(t, ['Item.psychometry', 'Item.psychology'])
    // One cost, matching both skills where it is the talent's, spends 9 once
    assert.deepEqual(changes(actor).update, [{ 'system.attribs.mp.value': 11 }])
    assert.equal(d100s.roll.mock.callCount(), 1)
    const rolled = (await updated().getChatData()).flags
    await CoC7ChatCombinedMessage._onClickEvent({ currentTarget: { dataset: { action: 'push' } } }, { id: 'message', flags: rolled })
    assert.equal(changes(actor).update.length, 2)
    assert.equal(d100s.pushRoll.mock.callCount(), 1)
    assert.deepEqual((await updated().getChatData()).flags.CoC7.load.actorRolls['Actor/investigator'].costsSpent, [MP_SPENT_9, { ...MP_SPENT_9, isPush: true }])
  })

  on('a chase obstacle\'s skill check spends before its d100', async (t) => {
    const actor = psychic({ ...options, mp: 10 })
    const d100s = countD100s(t)
    await rollChaseObstacle(t, actor, { name: 'Psychometry', type: 'skill', key: 'psychometry' })
    assert.deepEqual(changes(actor).update, [{ 'system.attribs.mp.value': 1 }])
    assert.equal(d100s.roll.mock.callCount(), 1)
  })

  on('a speed check rolled from the chase participant dialog spends nothing', async (t) => {
    const actor = psychic({ ...options, mp: 10 })
    const d100s = countD100s(t)
    const speedCheck = await rollSpeedCheckFromDialog(t, actor)
    assert.deepEqual(changes(actor), { update: [], loseSanity: [], dealDamage: [] })
    assert.equal(d100s.roll.mock.callCount(), 1)
    assert.notEqual(speedCheck.checkData, undefined)
  })

  on('a speed check rolled from the chase sheet spends nothing', async (t) => {
    const actor = psychic({ ...options, mp: 10 })
    const d100s = countD100s(t)
    t.mock.method(CoC7RollNormalize, 'createRoll', async () => true)
    t.mock.method(CoC7ChaseParticipant.prototype, 'loadUuids', async () => {})
    t.mock.getter(CoC7ChaseParticipant.prototype, 'actor', () => actor)
    t.mock.getter(CoC7ChaseParticipant.prototype, 'listOptions', () => [{ name: 'Psychometry', type: 'skill', value: 40, uuid: 'Item.psychometry' }])
    const toMessage = t.mock.method(CoC7Check.prototype, 'toMessage', async () => {})
    const sheet = {
      document: {
        uuid: 'Item.chase',
        system: { participants: [{ uuid: 'participant', speedCheck: { name: 'Psychometry' } }] },
        update: async () => {}
      }
    }
    const button = { dataset: { action: 'rollSpeedCheck' }, closest: () => ({ dataset: { uuid: 'participant' } }) }
    await CoC7ModelsItemChaseSheet.prototype._onButtonClick.call(sheet, { preventDefault: () => {}, currentTarget: button })
    // The sheet does not wait for the roll it starts
    await new Promise(resolve => setTimeout(resolve, 0))
    assert.deepEqual(changes(actor), { update: [], loseSanity: [], dealDamage: [] })
    assert.equal(d100s.roll.mock.callCount(), 1)
    assert.equal(toMessage.mock.callCount(), 1)
  })
}

for (const generation of [13, 14]) {
  /**
   * Run a test on this Foundry generation
   * @param {string} name
   * @param {Function} fn
   * @returns {Promise}
   */
  const on = (name, fn) => test('Foundry ' + generation + ': ' + name, async (t) => {
    // The cards rolled in the other tests read the settings of the generation the stubs set up
    const stubbed = game.release.generation
    game.release.generation = generation
    try {
      await fn(t)
    } finally {
      game.release.generation = stubbed
    }
  })

  on('a skill\'s own Override effect of 1D6+4 on MP sets the text 1D6+4 and leaves the other costs empty', () => {
    const doc = skill(PSYCHOMETRY, 'Psychometry', [ownEffect({ 'system.skillCost.mp': '1D6+4' })])
    assert.deepEqual({ ...doc.system.skillCost }, { ...EMPTY_COSTS, mp: '1D6+4' })
    assert.deepEqual(doc.system.skillCosts, [{ modify: 'mp', value: '1D6+4' }])
  })

  on('a skill\'s own Add effect on a cost, and its own changes to anything but a cost, leave the skill as it was', () => {
    const doc = skill(PSYCHOMETRY, 'Psychometry', [
      { name: 'Adds', changes: [{ key: 'system.skillCost.mp', mode: 2, type: 'add', value: '1' }] },
      ownEffect({ 'system.base': '90', 'system.bonusDice': '1', 'system.attackCost.mp': '1' })
    ])
    assert.deepEqual({ ...doc.system.skillCost }, EMPTY_COSTS)
    assert.equal(doc.system.base, '5')
    assert.equal(doc.system.bonusDice, 0)
    assert.equal(doc.system.attackCost, undefined)
  })

  on('a skill\'s own effect that is disabled, or applied to the actor, sets no cost', () => {
    for (const options of [{ disabled: true }, { transfer: true }]) {
      const doc = skill(PSYCHOMETRY, 'Psychometry', [ownEffect({ 'system.skillCost.mp': '1D6+4' }, options)])
      assert.deepEqual({ ...doc.system.skillCost }, EMPTY_COSTS)
      assert.deepEqual(doc.system.skillCosts, [])
    }
  })
}

test('a skill\'s own cost and a matching talent\'s cost both spend on one d100', async (t) => {
  setRolls({ '1D6+4': 9, 2: 2 })
  const actor = psychic({ psychometryEffects: [ownEffect({ 'system.skillCost.mp': '2' })], mp: 20 })
  const d100s = countD100s(t)
  const check = await rollFromSheet(t, actor, 'Psychometry')
  // 20 MP less the talent's 9 rolled and the skill's 2
  assert.deepEqual(changes(actor), { update: [{ 'system.attribs.mp.value': 9 }], loseSanity: [], dealDamage: [] })
  assert.deepEqual(TestRoll.formulas, ['1D6+4', '2'])
  assert.equal(d100s.roll.mock.callCount(), 1)
  assert.deepEqual((await savedCard(t, check)).flags.CoC7.load.costsSpent, [{ isPush: false, losses: [{ name: 'hint.mp', value: '-11 CoC7.Points' }], dice: ['<roll>hint.mp: 1D6+4 = 9</roll>'] }])
})

test('a combined card rolling the same skill twice spends its own cost once', async (t) => {
  setRolls({ '1D6+4': 9 })
  const actor = psychic({ costs: [], psychometryEffects: [ownEffect({ 'system.skillCost.mp': '1D6+4' })], mp: 20 })
  countD100s(t)
  await rollCombined(t, ['Item.psychometry', 'Item.psychometry'])
  // 20 MP less 9 once
  assert.deepEqual(changes(actor).update, [{ 'system.attribs.mp.value': 11 }])
  assert.deepEqual(TestRoll.formulas, ['1D6+4'])
})

test('a combined card rolling by CoC ID a skill the actor does not have spends the own cost of the skill it adds', async (t) => {
  setRolls({ '1D6+4': 9 })
  const actor = psychic({ costs: [], mp: 10 })
  const dreaming = dreamingElsewhere()
  actor.getItemOrAdd = async key => (key === 'i.skill.dreaming' ? dreaming : undefined)
  const d100s = countD100s(t)
  await rollCombined(t, ['i.skill.dreaming'])
  // 10 MP less the 9 rolled
  assert.deepEqual(changes(actor).update, [{ 'system.attribs.mp.value': 1 }])
  assert.equal(d100s.roll.mock.callCount(), 1)
})

test('a chase obstacle\'s check of a skill the actor does not have spends the own cost of the skill its CoC ID finds', async (t) => {
  setRolls({ '1D6+4': 9 })
  const actor = psychic({ costs: [], mp: 10 })
  dreamingElsewhere()
  const d100s = countD100s(t)
  await rollChaseObstacle(t, actor, { name: 'Dreaming', type: 'cocid', key: 'i.skill.dreaming' })
  // 10 MP less the 9 rolled
  assert.deepEqual(changes(actor).update, [{ 'system.attribs.mp.value': 1 }])
  assert.equal(d100s.roll.mock.callCount(), 1)
})

test('a cancelled roll dialog spends nothing and rolls no d100', async (t) => {
  setRolls({ '1D6+4': 9 })
  const actor = psychic({ mp: 10 })
  const d100s = countD100s(t)
  assert.equal(await rollFromSheet(t, actor, 'Psychometry', false), undefined)
  assert.deepEqual(TestRoll.formulas, [])
  assert.deepEqual(changes(actor), { update: [], loseSanity: [], dealDamage: [] })
  assert.equal(d100s.roll.mock.callCount(), 0)
})

test('a skill the talent does not match spends nothing', async (t) => {
  setRolls({ '1D6+4': 9 })
  const actor = psychic({ mp: 10 })
  const d100s = countD100s(t)
  const check = await rollFromSheet(t, actor, 'Psychology')
  assert.deepEqual(TestRoll.formulas, [])
  assert.deepEqual(changes(actor), { update: [], loseSanity: [], dealDamage: [] })
  assert.equal(d100s.roll.mock.callCount(), 1)
  assert.deepEqual((await savedCard(t, check)).flags.CoC7.load.costsSpent, [])
})

test('a * pattern matches the whole CoC ID and nothing else', async (t) => {
  setRolls({ '1D6+4': 9 })
  const actor = psychic({ pattern: 'i.skill.*metry', mp: 10 })
  countD100s(t)
  await rollFromSheet(t, actor, 'Psychometry')
  assert.deepEqual(changes(actor).update, [{ 'system.attribs.mp.value': 1 }])
  await rollFromSheet(t, actor, 'Psychology')
  assert.equal(changes(actor).update.length, 1)
  assert.equal(CoC7ActorCosts.matchesCoCID('i.skill.psy*', PSYCHOMETRY), true)
  assert.equal(CoC7ActorCosts.matchesCoCID('skill.psy*', PSYCHOMETRY), false)
  assert.equal(CoC7ActorCosts.matchesCoCID('i.skill.psy*', 'i.skill.psychometry.other'), true)
  assert.equal(CoC7ActorCosts.matchesCoCID('i.skill.*.x', 'i.skill.psychometry'), false)
})

test('a skill roll short of MP offers HP, and proceeding takes the rest as HP ignoring armour', async (t) => {
  setRolls({ '1D6+4': 9 }, 'proceed')
  const actor = psychic({ mp: 6 })
  const d100s = countD100s(t)
  await rollFromSheet(t, actor, 'Psychometry')
  assert.equal(TestDialog.shown.length, 1)
  // 9 rolled against 6 MP: all 6 MP spent, the 3 short taken as HP
  assert.deepEqual(changes(actor), { update: [{ 'system.attribs.mp.value': 0 }], loseSanity: [], dealDamage: [[3, { ignoreArmor: true }]] })
  assert.equal(d100s.roll.mock.callCount(), 1)
})

test('a skill roll short of MP whose HP offer is cancelled spends nothing and rolls no d100', async (t) => {
  setRolls({ '1D6+4': 9 }, 'cancel')
  const actor = psychic({ mp: 6 })
  const d100s = countD100s(t)
  assert.equal(await rollFromSheet(t, actor, 'Psychometry'), undefined)
  assert.deepEqual(changes(actor), { update: [], loseSanity: [], dealDamage: [] })
  assert.equal(d100s.roll.mock.callCount(), 0)
})

test('a push short of MP whose HP offer is cancelled leaves the card unpushed', async (t) => {
  setRolls({ '1D6+4': 9 })
  const actor = psychic({ mp: 10 })
  const d100s = countD100s(t)
  const message = await savedCard(t, await rollFromSheet(t, actor, 'Psychometry'))
  // 10 MP less 9 leaves 1, short of the 9 rolled for the push
  TestDialog.answer = 'cancel'
  assert.equal(await clickCheckCard(t, message, 'push'), undefined)
  assert.equal(changes(actor).update.length, 1)
  assert.equal(d100s.pushRoll.mock.callCount(), 0)
})

test('SAN goes through loseSanity as a cost, no loss taken, and HP through dealDamage ignoring armour', async (t) => {
  setRolls({ '1D3': 2, 2: 2 })
  const actor = psychic({ costs: [{ modify: 'san', value: '1D3' }, { modify: 'hp', value: '2' }] })
  countD100s(t)
  await rollFromSheet(t, actor, 'Psychometry')
  // 2 SAN rolled; 2 HP fixed
  assert.deepEqual(changes(actor), { update: [], loseSanity: [[2, false]], dealDamage: [[2, { ignoreArmor: true }]] })
})

test('a cost that cannot be rolled spends nothing, rolls no d100 and is told', async (t) => {
  setRolls({ 1: 1 })
  const actor = psychic({ mp: 10, costs: [{ modify: 'mp', value: 'abc' }, { modify: 'san', value: '1' }] })
  const d100s = countD100s(t)
  const warned = t.mock.method(ui.notifications, 'warn')
  assert.equal(await rollFromSheet(t, actor, 'Psychometry'), undefined)
  assert.deepEqual(changes(actor), { update: [], loseSanity: [], dealDamage: [] })
  assert.equal(d100s.roll.mock.callCount(), 0)
  assert.deepEqual(warned.mock.calls.map(call => call.arguments[0]), ['CoC7.CostUnrollable'])
})

test('a combined card rolls without adding a skill it cannot find', async (t) => {
  const actor = psychic({ costs: [] })
  actor.getItemOrAdd = async () => {
    throw new Error('CoC7.ErrorNotFound')
  }
  const d100s = countD100s(t)
  t.mock.method(CoC7ChatCombinedMessage.prototype, 'updateMessage', () => {})
  const message = combinedMessage()
  // A skill deleted from the world after the card was made
  message.flags.CoC7.load.actorRolls['Actor/investigator'].rolls[1].key = 'Item.deleted'
  await CoC7ChatCombinedMessage._onClickEvent({ currentTarget: { dataset: { action: 'rollActor', actorUuid: 'Actor.investigator' } } }, message)
  assert.equal(d100s.roll.mock.callCount(), 1)
})

test('a third party roll whose cost is refused returns nothing rather than throwing', async (t) => {
  setRolls({ '1D6+4': 9 }, 'cancel')
  const actor = psychic({ mp: 6 })
  const d100s = countD100s(t)
  const result = await CoC7ModelsActorDocumentClass.prototype.runRoll.call(actor, {
    fastForward: true,
    itemUuid: 'Item.psychometry',
    rollType: CoC7RollNormalize.ROLL_TYPE.SKILL
  })
  assert.equal(result, undefined)
  assert.equal(d100s.roll.mock.callCount(), 0)
})

test('a speed check whose roll dialog is cancelled on the chase participant dialog records nothing', async (t) => {
  const actor = psychic({ mp: 10 })
  countD100s(t)
  const speedCheck = await rollSpeedCheckFromDialog(t, actor, false)
  assert.equal(speedCheck.checkData, undefined)
})
