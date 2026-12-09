import { documents, settings } from './foundry-stubs.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7ActorPickerDialog from '../coc7/apps/actor-picker-dialog.js'
import CoC7ChatDamage from '../coc7/apps/chat-damage.js'
import CoC7ConCheck from '../coc7/apps/con-check.js'
import CoC7ModelsActorDocumentClass from '../coc7/models/actor/document-class.js'
import CoC7ModelsItemTalentSystem from '../coc7/models/item/talent-system.js'
import CoC7Utilities from '../coc7/apps/utilities.js'

// The wound rules of the Keeper Rulebook, pp. 119-120, and of Pulp Cthulhu's Ignore Major Wounds, p. 66 (diary decision 2026-12-09: damage equal to maximum hit points a Major Wound) (diary decision 2026-12-09: the damage card's wound line)
settings.displayActorOnCard = false
globalThis.ui = { notifications: { warn: () => {} } }
game.combats = []
game.combat = null

/**
 * An investigator with 15 maximum hit points, Harvey's of Keeper Rulebook p. 120, in a world with status icons off, so the conditions and what they set are its own fields
 * @param {object} options
 * @param {int} options.hp hit points now
 * @param {Array} options.held conditions already held
 * @returns {CoC7ModelsActorDocumentClass}
 */
function investigator ({ hp = 15, held = [] } = {}) {
  const actor = new CoC7ModelsActorDocumentClass()
  const conditions = {}
  for (const conditionName of held) {
    conditions[conditionName] = { value: true }
  }
  const data = {
    system: {
      attribs: {
        hp: { value: hp, max: 15 },
        armor: { value: '0' }
      },
      conditions,
      schema: { getField: () => ({ getField: () => ({}) }) }
    }
  }
  Object.defineProperties(actor, {
    uuid: { value: 'Actor.harvey' },
    system: { value: data.system },
    items: { value: [] },
    update: {
      value: async function (changes) {
        for (const key in changes) {
          foundry.utils.setProperty(data, key, changes[key])
        }
        return this
      }
    }
  })
  return actor
}

/**
 * The conditions the actor holds
 * @param {CoC7ModelsActorDocumentClass} actor
 * @returns {Array}
 */
function held (actor) {
  return Object.keys(actor.system.conditions).filter(conditionName => actor.system.conditions[conditionName].value).sort()
}

/**
 * Deal damage to the actor as a hit does, under the rules given, counting the CON rolls asked
 * @param {object} t the test context
 * @param {CoC7ModelsActorDocumentClass} actor
 * @param {int} damage
 * @param {object} options
 * @param {boolean} options.pulp the Pulp rule Ignore Major Wounds
 * @returns {Promise<object>} the damage dealt, the report and the CON rolls asked
 */
async function hit (t, actor, damage, { pulp = false } = {}) {
  settings.enableStatusIcons = false
  settings.pulpRuleIgnoreMajorWounds = pulp
  const conRolls = t.mock.method(CoC7ConCheck, 'create', async () => {})
  const report = {}
  const dealt = await actor.dealDamage(damage, { ignoreArmor: true, taken: true, report })
  return { dealt, report, conRolls: conRolls.mock.callCount() }
}

test('regular damage: 3 to an investigator of 15 hit points, less than half, takes 3 and applies nothing', async (t) => {
  // Keeper Rulebook p. 119: regular damage is less than half the character's maximum hit points
  const actor = investigator()
  const { dealt, report, conRolls } = await hit(t, actor, 3)
  assert.equal(dealt, 3)
  assert.equal(actor.system.attribs.hp.value, 12)
  assert.deepEqual(held(actor), [])
  assert.equal(conRolls, 0)
  assert.deepEqual(report, { budget: [], wound: 'regular', conditions: [] })
})

test('a Major Wound: 8 to an investigator of 15 hit points, as Harvey takes, is a Major Wound, prone, with a CON roll to stay conscious', async (t) => {
  // Keeper Rulebook p. 120: Harvey has 15 hit points, so 8 or more in one attack is a Major Wound; the character falls prone and makes a CON roll to stay conscious
  const actor = investigator()
  const { report, conRolls } = await hit(t, actor, 8)
  assert.equal(actor.system.attribs.hp.value, 7)
  assert.deepEqual(held(actor), ['criticalWounds', 'prone'])
  assert.equal(conRolls, 1)
  assert.deepEqual(report, { budget: [], wound: 'majorWound', conditions: ['criticalWounds', 'prone'] })
})

test('regular damage to zero: 5 to an investigator on 5 hit points, with no Major Wound, leaves it unconscious, not dying', async (t) => {
  // Keeper Rulebook p. 120: hit points reaching zero without a Major Wound, the character falls unconscious
  const actor = investigator({ hp: 5 })
  const { report, conRolls } = await hit(t, actor, 5)
  assert.equal(actor.system.attribs.hp.value, 0)
  assert.deepEqual(held(actor), ['unconscious'])
  assert.equal(conRolls, 0)
  assert.deepEqual(report, { budget: [], wound: 'regular', conditions: ['unconscious'] })
})

test('regular damage to zero with a Major Wound already held leaves it unconscious and dying; the Major Wound held is not applied again', async (t) => {
  // Keeper Rulebook p. 120: hit points reaching zero with a Major Wound, the character is dying, and unconscious
  const actor = investigator({ hp: 4, held: ['criticalWounds', 'prone'] })
  const { report, conRolls } = await hit(t, actor, 6)
  assert.equal(actor.system.attribs.hp.value, 0)
  assert.deepEqual(held(actor), ['criticalWounds', 'dying', 'prone', 'unconscious'])
  assert.equal(conRolls, 0)
  assert.deepEqual(report, { budget: [], wound: 'regular', conditions: ['unconscious', 'dying'] })
})

/**
 * Deal a Major Wound that takes the investigator to zero, and assert it is dying, unconscious and prone at 0, not below, with no CON roll: Keeper Rulebook p. 120, Dying, the character immediately falls unconscious, so no roll to stay conscious
 * @param {object} t the test context
 * @param {int} hp hit points before the hit
 * @param {int} damage
 */
async function majorWoundToZero (t, hp, damage) {
  const actor = investigator({ hp })
  const { dealt, report, conRolls } = await hit(t, actor, damage)
  assert.equal(dealt, damage)
  assert.equal(actor.system.attribs.hp.value, 0)
  assert.deepEqual(held(actor), ['criticalWounds', 'dying', 'prone', 'unconscious'])
  assert.equal(conRolls, 0)
  assert.deepEqual(report, { budget: [], wound: 'majorWound', conditions: ['criticalWounds', 'prone', 'unconscious', 'dying'] })
}

test('a Major Wound to zero: 9 to an investigator on 6 hit points is a Major Wound, prone, unconscious and dying, at 0 not below, with no CON roll', async (t) => {
  // Keeper Rulebook p. 120: hit points never go below zero
  await majorWoundToZero(t, 6, 9)
})

test('damage equal to the maximum hit points from full, 15 of 15, is a Major Wound and dying, not death, under the Keeper Rulebook', async (t) => {
  // Keeper Rulebook p. 120: if an uninjured character takes a wound equal to their maximum hit points, this would be a major wound, and at zero they are dying
  await majorWoundToZero(t, 15, 15)
})

test('damage more than the maximum hit points, 16 of 15, is death: Dead alone', async (t) => {
  // Keeper Rulebook p. 119: more than the character's maximum hit points, the result is death
  const actor = investigator()
  const { report } = await hit(t, actor, 16)
  assert.deepEqual(held(actor), ['dead'])
  assert.deepEqual(report, { budget: [], wound: 'death', conditions: ['dead'] })
})

test('a second Major Wound on one card, its Major Wound and Prone on the target as status effects whose fields the hook has not yet set, lists neither again', async (t) => {
  // Keeper Rulebook p. 120: Harvey's 15 hit points, a second hit of 8 after a first of 8 the ranged card dealt just before (diary decision 2026-12-09: held conditions read as status effects too)
  const actor = investigator({ hp: 7 })
  Object.defineProperty(actor, 'statuses', { value: new Set(['criticalWounds', 'prone']) })
  const { report } = await hit(t, actor, 8)
  assert.equal(actor.system.attribs.hp.value, 0)
  assert.deepEqual(report, { budget: [], wound: 'majorWound', conditions: ['unconscious', 'dying'] })
})

test('a target already Dead hit again takes the damage, and no condition and no wound line', async (t) => {
  // Keeper Rulebook p. 120, Zero Hit Points: further damage is generally ignored (diary decision 2026-12-09: a dead target's further damage applies nothing)
  const actor = investigator({ hp: 0, held: ['dead'] })
  const { dealt, report, conRolls } = await hit(t, actor, 5)
  assert.equal(dealt, 5)
  assert.equal(actor.system.attribs.hp.value, 0)
  assert.deepEqual(held(actor), ['dead'])
  assert.equal(conRolls, 0)
  assert.deepEqual(report, { budget: [] })
  assert.deepEqual(CoC7ModelsItemTalentSystem.woundLines(report), [])
})

test('under Pulp\'s Ignore Major Wounds, damage equal to the maximum hit points kills, with no wound kind', async (t) => {
  // Pulp Cthulhu p. 66, Ignore Major Wounds: heroes die if they take a single amount of damage equal to or greater than their maximum hit point total
  const actor = investigator()
  const { report } = await hit(t, actor, 15, { pulp: true })
  assert.deepEqual(held(actor), ['dead'])
  assert.deepEqual(report, { budget: [], conditions: ['dead'] })
})

test('under Pulp\'s Ignore Major Wounds, half or more taking a hero to zero is dying, less is unconscious, and half or more above zero asks a CON roll and applies nothing', async (t) => {
  // Pulp Cthulhu p. 66, Dying and Death
  const dying = investigator({ hp: 8 })
  assert.deepEqual((await hit(t, dying, 8, { pulp: true })).report, { budget: [], conditions: ['dying'] })
  assert.deepEqual(held(dying), ['dying'])
  const knockedOut = investigator({ hp: 3 })
  assert.deepEqual((await hit(t, knockedOut, 3, { pulp: true })).report, { budget: [], conditions: ['unconscious'] })
  assert.deepEqual(held(knockedOut), ['unconscious'])
  const standing = investigator()
  const { report, conRolls } = await hit(t, standing, 8, { pulp: true })
  assert.equal(conRolls, 1)
  assert.deepEqual(report, { budget: [], conditions: [] })
})

test('with status icons on, a Major Wound\'s effect asks no CON roll where the Unconscious effect is already on the actor, its condition not yet updated', async (t) => {
  // Keeper Rulebook p. 120, Dying: the character immediately falls unconscious, so the roll to stay conscious is not made
  settings.enableStatusIcons = true
  const conRolls = t.mock.method(CoC7ConCheck, 'create', async () => {})
  const actor = investigator({ hp: 0 })
  Object.defineProperties(actor, {
    statuses: { value: new Set(['unconscious', 'dying']) },
    // Prone's effect, which the Major Wound's own call updates
    effects: { value: [{ id: 'prone', statuses: new Set(['prone']) }] },
    updateEmbeddedDocuments: { value: async () => [] }
  })
  // The createActiveEffect hook's call, once the Major Wound effect is created
  await actor.conditionsSet(['criticalWounds'], { forceValue: true })
  assert.equal(conRolls.mock.callCount(), 0)
})

test('the wound line names the kind of wound, then the conditions applied, by their labels', () => {
  const line = CoC7ModelsItemTalentSystem.woundLines
  assert.deepEqual(line({ budget: [], wound: 'regular', conditions: [] }), ['CoC7.Wound.Regular'])
  assert.deepEqual(line({ budget: [], wound: 'majorWound', conditions: ['criticalWounds', 'prone'] }), ['CoC7.Wound.Major. CoC7.Wound.ConditionsApplied'])
  assert.deepEqual(line({ budget: [], wound: 'death', conditions: ['dead'] }), ['CoC7.Wound.Death. CoC7.Wound.ConditionsApplied'])
  // Pulp: the conditions alone, and nothing where none are applied
  assert.deepEqual(line({ budget: [], conditions: ['dying'] }), ['CoC7.Wound.ConditionsApplied'])
  assert.deepEqual(line({ budget: [], conditions: [] }), [])
  // No damage dealt, or no report
  assert.deepEqual(line({ budget: [] }), [])
  assert.deepEqual(line(undefined), [])
})

test('the wound line\'s conditions are the labels of those applied, in order', (t) => {
  const formats = []
  t.mock.method(game.i18n, 'format', (key, data) => {
    formats.push([key, data])
    return key
  })
  CoC7ModelsItemTalentSystem.woundLines({ wound: 'majorWound', conditions: ['criticalWounds', 'prone', 'unconscious', 'dying'] })
  assert.deepEqual(formats, [['CoC7.Wound.ConditionsApplied', { conditions: 'CoC7.CriticalWounds, CoC7.Prone, CoC7.Unconscious, CoC7.Dying' }]])
})

test('the damage card\'s apply-a-value action posts the damage inflicted, then the wound and the conditions it applied', async (t) => {
  documents['Actor.attacker'] = { isToken: false, img: '', name: 'Attacker', uuid: 'Actor.attacker', system: { attribs: { db: { value: '0' } } } }
  const actor = investigator()
  documents['Actor.harvey'] = actor
  settings.enableStatusIcons = false
  settings.pulpRuleIgnoreMajorWounds = false
  t.mock.method(CoC7ConCheck, 'create', async () => {})
  t.mock.method(CoC7ActorPickerDialog, 'create', async () => 'Actor.harvey')
  t.mock.method(CoC7Utilities, 'getActorFromUuid', async () => actor)
  const posted = []
  globalThis.ChatMessage = { create: data => posted.push(data.content) }
  const message = {
    id: 'message',
    rolls: [{ total: 8, render: async () => '' }],
    flags: { CoC7: { load: { as: 'CoC7ChatDamage', attackerUuid: 'Actor.attacker', cardOpen: true, damageRange: 'normal', ignoreArmor: true, isCritical: false, isDamageInflicted: false, isImpale: false, resultText: '', rollDamage: true, targetArmor: '0', targetUuid: 'Actor.harvey' } } }
  }
  await CoC7ChatDamage._onClickEvent({ currentTarget: { dataset: { action: 'applyValue' } } }, message)
  // Keeper Rulebook p. 120: Harvey's 8 of 15 is a Major Wound
  assert.deepEqual(posted, ['CoC7.DamageInflicted: 8<br>CoC7.Wound.Major. CoC7.Wound.ConditionsApplied'])
})
