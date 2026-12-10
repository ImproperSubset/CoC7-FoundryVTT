import { settings } from './foundry-stubs.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7ConCheck from '../coc7/apps/con-check.js'
import CoC7DicePool from '../coc7/apps/dice-pool.js'
import CoC7UpdateChatMessage from '../coc7/hooks/update-chat-message.js'
import { healDice, healRoll, held, investigator, pulpLuckSpends } from './wounded.js'

// The CON roll card's conditions follow its result once the players can see it: Keeper Rulebook p. 120, a Major Wound asks a successful CON roll to avoid falling unconscious, and a dying character who fails a CON roll dies; p. 99, Spending Luck, Luck alters a characteristic roll 1 for 1 (diary decision 2026-12-09: the CON card's conditions follow its shown result)
settings.defaultCheckDifficulty = 'regular'
settings.displayResultType = false
settings.displayCheckSuccessLevel = false
settings.enableStatusIcons = false
pulpLuckSpends(false)
globalThis.ChatMessage = { getSpeaker: () => ({}) }
game.user = { id: 'keeper', isGM: true }
globalThis.ui = { notifications: { warn: () => {} } }
// Foundry's gives what the second object changes of the first; the whole second is enough for the card stub, which merges it
foundry.utils.diffObject = (...objects) => objects[1]
// The dice pool's terms: the tens die, CoC7's own, and Foundry's d10 for the units
const TensDie = class {}
const UnitDie = class {}
CONFIG.Dice = { fulfillment: { methods: {} }, terms: { t: TensDie, d: UnitDie } }
settings.diceConfiguration = {}
settings.hiddendevmenu = false
// The dice the next roll shows, as the card saves them
let nextDice = null
// The dice pool rolls a formula's dice, and builds the Foundry rolls of a result the Keeper forces from its formula, then reads the dice back
globalThis.Roll = class {
  /**
   * A roll of a pool's formula, such as 1dt+1d10
   * @param {string} formula
   */
  constructor (formula) {
    this.formula = formula
  }

  /**
   * The roll's terms, each die unrolled
   * @returns {object}
   */
  toJSON () {
    return {
      terms: this.formula.split('+').filter(part => part !== '').map(part => ({ class: (part.endsWith('d10') ? 'Die' : 'CoC7DecaderDie'), number: parseInt(part, 10), results: [] }))
    }
  }

  /**
   * Roll 1dt+1d10, showing the dice the test set, or a Pulp Luck spend's heal
   * @returns {object}
   */
  async roll () {
    const heal = healRoll(this.formula)
    if (heal) {
      return heal
    }
    const data = this.toJSON()
    data.terms[0].results.push({ result: nextDice.baseDie, active: true })
    data.terms[1].results.push({ result: nextDice.unitDie, active: true })
    return Roll.fromData(data)
  }

  /**
   * The roll its data describes, its dice those of its terms
   * @param {object} data
   * @returns {object}
   */
  static fromData (data) {
    return { ...data, dice: data.terms.map(term => Object.assign((term.class === 'Die' ? new UnitDie() : new TensDie()), term)) }
  }
}

/**
 * Merge changes into a target as Foundry's update does: dotted keys set their path, plain objects merge, anything else replaces
 * @param {object} target
 * @param {object} changes
 */
function merge (target, changes) {
  for (const [key, value] of Object.entries(changes)) {
    if (key.includes('.')) {
      foundry.utils.setProperty(target, key, value)
    } else if (value !== null && typeof value === 'object' && !Array.isArray(value) && target[key] !== null && typeof target[key] === 'object') {
      merge(target[key], value)
    } else {
      target[key] = value
    }
  }
}

/**
 * A d100 rolled as the card saves it: the tens die 1 to 10, 10 for 00, and the units die 1 to 10, 10 for 0
 * @param {int} total 1 to 100
 * @returns {object}
 */
function rolled (total) {
  const tens = Math.floor((total % 100) / 10)
  const units = total % 10
  return { rolled: true, baseDie: (tens === 0 ? 10 : tens), bonusDice: [], penaltyDice: [], unitDie: (units === 0 ? 10 : units) }
}

/**
 * A CON roll card for the actor, as CoC7ConCheck.create saves it, not yet rolled; its update merges the changes and runs the updateChatMessage hook for the user given, as Foundry does on the client that made it, keeping what the hook does for settle
 * @param {object} actor
 * @param {object} options
 * @param {boolean} options.stayAlive the sheet's check for death
 * @param {boolean} options.blind hidden from the players, as a blind roll
 * @param {boolean} options.record false for a card made before the card kept its record
 * @returns {object}
 */
function conCard (actor, { stayAlive = false, blind = false, record = true } = {}) {
  const load = {
    as: 'CoC7ConCheck',
    actorUuid: actor.uuid,
    cardOpen: true,
    dicePool: CoC7DicePool.newPool({ threshold: 75 }).toObject(),
    isForced: false,
    isForcedFailure: false,
    isForcedSuccess: false,
    stayAlive
  }
  if (record) {
    Object.assign(load, { appliedResult: false, appliedCondition: '', clearedConditions: [] })
  }
  const message = {
    id: 'con',
    blind,
    whisper: (blind ? ['keeper'] : []),
    rolls: [],
    flags: { CoC7: { load } },
    pending: [],
    updater: 'keeper',
    canUserModify: () => true,
    toObject () {
      return structuredClone({ blind: this.blind, whisper: this.whisper, flags: this.flags })
    },
    async update (changes) {
      merge(this, changes)
      this.pending.push(CoC7UpdateChatMessage(this, changes, {}, this.updater))
      return this
    }
  }
  return message
}

/**
 * Wait for everything the card's updates set off, the hook's own update of the card included: the card's handlers do not wait for the update they make, so the stubs' promises, none waiting on a timer, are let run first
 * @param {object} message
 */
async function settle (message) {
  do {
    await new Promise(resolve => setImmediate(resolve))
    while (message.pending.length) {
      await message.pending.shift()
    }
  } while (message.pending.length)
}

/**
 * Click a control on the card, as the Keeper or the player does
 * @param {object} message
 * @param {string} action
 * @param {object} dataset more of the control's data
 */
async function click (message, action, dataset = {}) {
  await CoC7ConCheck._onClickEvent({ currentTarget: { dataset: { action, ...dataset } } }, message)
  await settle(message)
}

/**
 * Click the card's roll button, the dice showing the total given
 * @param {object} message
 * @param {int} total
 */
async function roll (message, total) {
  nextDice = rolled(total)
  await click(message, 'rollConCheck')
}

/**
 * The investigator, findable by its uuid, its card, and the CON cards a condition set back would ask
 * @param {object} t the test context
 * @param {object} options investigator's and card's
 * @returns {object} { actor, message, conRolls }
 */
function setUp (t, options = {}) {
  const actor = investigator(options)
  globalThis.fromUuid = async uuid => (uuid === actor.uuid ? actor : null)
  const conRolls = t.mock.method(CoC7ConCheck, 'create', async () => {})
  const message = conCard(actor, options)
  return { actor, message, conRolls }
}

test('the d100 helper saves the totals the tests roll', () => {
  for (const total of [30, 95, 100, 1, 10, 75]) {
    const pool = CoC7DicePool.newPool({ threshold: 75 }).toObject()
    pool.rolledDice = [rolled(total)]
    assert.equal(CoC7DicePool.fromObject(pool).total, total)
  }
})

test('an open CON roll failed, 95 against CON 75, leaves the investigator Unconscious once the roll is saved', async (t) => {
  const { actor, message } = setUp(t, { held: ['criticalWounds', 'prone'] })
  await roll(message, 95)
  assert.deepEqual(held(actor), ['criticalWounds', 'prone', 'unconscious'])
  assert.equal(message.flags.CoC7.load.appliedCondition, 'unconscious')
})

test('a hidden CON roll\'s failure applies nothing while hidden, and Unconscious once the card\'s reveal button shows it', async (t) => {
  const { actor, message } = setUp(t, { blind: true })
  await roll(message, 95)
  assert.deepEqual(held(actor), [])
  await click(message, 'revealCheck')
  assert.equal(message.blind, false)
  assert.deepEqual(held(actor), ['unconscious'])
})

test('a hidden CON roll\'s failure applies once Foundry\'s chat menu reveals it, with none of the card\'s own handlers', async (t) => {
  const { actor, message } = setUp(t, { blind: true })
  await roll(message, 95)
  // Foundry's "Reveal" entry in the chat message's menu
  await message.update({ whisper: [], blind: false })
  await settle(message)
  assert.deepEqual(held(actor), ['unconscious'])
})

test('the Keeper\'s forced failure on a hidden roll of 30, a success, takes effect at the reveal', async (t) => {
  const { actor, message } = setUp(t, { blind: true })
  await roll(message, 30)
  await click(message, 'forceFail')
  assert.deepEqual(held(actor), [])
  await click(message, 'revealCheck')
  assert.deepEqual(held(actor), ['unconscious'])
})

test('Luck turning a failed 95 into a success, 20 points to reach CON 75, removes the Unconscious the card set', async (t) => {
  const { actor, message } = setUp(t)
  await roll(message, 95)
  assert.deepEqual(held(actor), ['unconscious'])
  await click(message, 'luck', { luckSpend: '20' })
  // 50 - 20
  assert.equal(actor.system.attribs.lck.value, 30)
  assert.deepEqual(held(actor), [])
  assert.equal(message.flags.CoC7.load.appliedResult, false)
})

test('Luck turning the roll into a success leaves an Unconscious the investigator held before the card', async (t) => {
  const { actor, message } = setUp(t, { held: ['unconscious'] })
  await roll(message, 95)
  await click(message, 'luck', { luckSpend: '20' })
  assert.deepEqual(held(actor), ['unconscious'])
})

test('Luck clicked before the failure\'s record was saved, the record landing between the click\'s load of the card and its save, still removes the Unconscious', async (t) => {
  const { actor, message } = setUp(t)
  // The roll saved by another client, whose hook has not yet acted on it here
  message.updater = 'player'
  await roll(message, 95)
  message.updater = 'keeper'
  // The Luck click loads the card as it then stands, with no record
  const loaded = {
    ...message,
    flags: structuredClone(message.flags),
    toObject: () => message.toObject(),
    update: changes => message.update(changes)
  }
  // The roll's hook then saves the record and sets Unconscious
  message.pending.push(CoC7UpdateChatMessage(message, {}, {}, 'keeper'))
  await settle(message)
  assert.deepEqual(held(actor), ['unconscious'])
  // The click's save, of the card it loaded
  await click(loaded, 'luck', { luckSpend: '20' })
  await settle(message)
  assert.deepEqual(held(actor), [])
  assert.equal(message.flags.CoC7.load.appliedResult, false)
})

test('a later update of a failed card puts back no Unconscious the Keeper removed by hand', async (t) => {
  const { actor, message } = setUp(t)
  await roll(message, 95)
  await actor.conditionsUnset(['unconscious'])
  await message.update({ flags: { CoC7: { load: { cardOpen: true } } } })
  await settle(message)
  assert.deepEqual(held(actor), [])
})

test('an update made on another client applies nothing on this one', async (t) => {
  const { actor, message } = setUp(t)
  message.updater = 'player'
  await roll(message, 95)
  assert.deepEqual(held(actor), [])
})

test('a card made before the card kept its record applies nothing when revealed', async (t) => {
  const { actor, message } = setUp(t, { blind: true, record: false })
  await roll(message, 95)
  await click(message, 'revealCheck')
  assert.deepEqual(held(actor), [])
})

test('the death roll failed sets Dead, clearing the wound conditions; Luck turning it to a success removes Dead and sets them back, asking no new CON roll', async (t) => {
  // Keeper Rulebook p. 120, Dying: a dying character, Major Wound and Unconscious at 0 hit points, makes a CON roll each round and dies on a failure
  const { actor, message, conRolls } = setUp(t, { hp: 0, stayAlive: true, held: ['criticalWounds', 'dying', 'prone', 'unconscious'] })
  await roll(message, 95)
  assert.deepEqual(held(actor), ['dead', 'prone'])
  await click(message, 'luck', { luckSpend: '20' })
  assert.deepEqual(held(actor), ['criticalWounds', 'dying', 'prone', 'unconscious'])
  assert.equal(conRolls.mock.callCount(), 0)
})

test('the death roll\'s success after Luck sets back a Major Wound held without Unconscious while Dead still stops its CON roll', async (t) => {
  const { actor, message, conRolls } = setUp(t, { hp: 0, stayAlive: true, held: ['criticalWounds', 'dying'] })
  await roll(message, 95)
  assert.deepEqual(held(actor), ['dead'])
  await click(message, 'luck', { luckSpend: '20' })
  // Setting the Major Wound back lays the investigator prone, as it does whenever it is set
  assert.deepEqual(held(actor), ['criticalWounds', 'dying', 'prone'])
  assert.equal(conRolls.mock.callCount(), 0)
})

/**
 * The Pulp Luck spends the card now offers, by name, as its saved content would show them
 * @param {object} t the test context
 * @param {object} message
 * @returns {Promise<Array>}
 */
async function offeredSpends (t, message) {
  let data
  const render = t.mock.method(foundry.applications.handlebars, 'renderTemplate', async (path, templateData) => {
    data = templateData
    return ''
  })
  await (await CoC7ConCheck.loadFromMessage(message)).getChatData()
  render.mock.restore()
  return data.luckSpends.map(row => row.spend)
}

/**
 * Make a Pulp Luck spend on the card, as the Keeper's page does for the hero's player
 * @param {object} message
 * @param {object} actor
 * @param {string} spend
 */
async function spendLuck (message, actor, spend) {
  await CoC7ConCheck.makeLuckSpend(message, { actorUuid: actor.uuid, spend })
  await settle(message)
}

// Pulp Cthulhu v1.7 p. 60, Avoiding Unconsciousness: "Whenever a hero fails a CON roll to remain conscious", "Cost: 1 Luck point, doubles each round thereafter" (diary decision 2026-12-09: Pulp Luck spends offered on the cards)
test('a failed CON roll offers the Pulp hero Avoid Unconsciousness, whose 1 Luck removes the Unconscious; a later success by Luck sets back nothing', async (t) => {
  pulpLuckSpends(true)
  t.after(() => pulpLuckSpends(false))
  const { actor, message } = setUp(t, { held: ['criticalWounds', 'prone'] })
  await roll(message, 95)
  assert.deepEqual(held(actor), ['criticalWounds', 'prone', 'unconscious'])
  assert.deepEqual(await offeredSpends(t, message), ['avoidUnconsciousness'])
  await spendLuck(message, actor, 'avoidUnconsciousness')
  assert.equal(actor.system.attribs.lck.value, 49)
  assert.equal(actor.system.config.luckAvoidUnconsciousness, 2)
  assert.deepEqual(held(actor), ['criticalWounds', 'prone'])
  assert.equal(message.flags.CoC7.load.appliedResult, true)
  assert.equal(message.flags.CoC7.load.appliedCondition, '')
  assert.deepEqual(message.flags.CoC7.load.luckSpent, [{ spend: 'avoidUnconsciousness', luck: 1, lifted: ['unconscious'] }])
  assert.deepEqual(await offeredSpends(t, message), [])
  // Keeper Rulebook p. 99: Luck alters the roll 1 for 1, 20 taking 95 to 75
  await click(message, 'luck', { luckSpend: '20' })
  assert.equal(actor.system.attribs.lck.value, 29)
  assert.deepEqual(held(actor), ['criticalWounds', 'prone'])
  assert.equal(message.flags.CoC7.load.appliedResult, false)
})

test('after Avoid Unconsciousness, the Keeper stepping the result to a success sets back nothing, and back to a failure, a new failure, sets Unconscious again', async (t) => {
  pulpLuckSpends(true)
  t.after(() => pulpLuckSpends(false))
  const { actor, message } = setUp(t)
  await roll(message, 95)
  await spendLuck(message, actor, 'avoidUnconsciousness')
  await click(message, 'increaseSuccessLevel')
  assert.deepEqual(held(actor), [])
  await click(message, 'decreaseSuccessLevel')
  assert.deepEqual(held(actor), ['unconscious'])
  // Avoid Unconsciousness is made once on the card
  assert.deepEqual(await offeredSpends(t, message), [])
})

test('a hidden CON roll\'s failure offers no spend until it is revealed', async (t) => {
  pulpLuckSpends(true)
  t.after(() => pulpLuckSpends(false))
  const { message } = setUp(t, { blind: true })
  await roll(message, 95)
  assert.deepEqual(await offeredSpends(t, message), [])
  await click(message, 'revealCheck')
  assert.deepEqual(await offeredSpends(t, message), ['avoidUnconsciousness'])
})

test('an Unconscious the Keeper removed by hand after a failed CON roll is no longer answered: a click spends no Luck, and the button goes', async (t) => {
  pulpLuckSpends(true)
  t.after(() => pulpLuckSpends(false))
  const { actor, message } = setUp(t)
  await roll(message, 95)
  assert.deepEqual(await offeredSpends(t, message), ['avoidUnconsciousness'])
  await actor.conditionsUnset(['unconscious'])
  // The spends the content the click's save renders shows
  let saved
  const render = t.mock.method(foundry.applications.handlebars, 'renderTemplate', async (path, templateData) => {
    saved = templateData.luckSpends.map(row => row.spend)
    return ''
  })
  await spendLuck(message, actor, 'avoidUnconsciousness')
  render.mock.restore()
  assert.equal(actor.system.attribs.lck.value, 50)
  assert.equal(actor.system.config.luckAvoidUnconsciousness, 1)
  assert.deepEqual(message.flags.CoC7.load.luckSpent, [])
  assert.deepEqual(saved, [])
})

test('with the spends\' settings off, a failed CON roll offers none', async (t) => {
  const { message } = setUp(t)
  await roll(message, 95)
  assert.deepEqual(await offeredSpends(t, message), [])
})

// Pulp Cthulhu v1.7 p. 61, Avoiding Certain Death: "Cost: all Luck points, 30 points minimum", "regains 1D6+1 hit points" (diary decision 2026-12-09: Avoid Certain Death removes Dead alone)
test('a failed death roll offers Avoid Certain Death, which spends all 50 Luck, heals 1D6+1 and removes Dead, setting back nothing then or at a later success', async (t) => {
  pulpLuckSpends(true)
  t.after(() => pulpLuckSpends(false))
  healDice.face = 4
  const { actor, message, conRolls } = setUp(t, { hp: 0, stayAlive: true, held: ['criticalWounds', 'dying', 'prone', 'unconscious'] })
  await roll(message, 95)
  assert.deepEqual(held(actor), ['dead', 'prone'])
  assert.deepEqual(await offeredSpends(t, message), ['avoidDeath'])
  await spendLuck(message, actor, 'avoidDeath')
  assert.equal(actor.system.attribs.lck.value, 0)
  // 0 + 4 + 1
  assert.equal(actor.system.attribs.hp.value, 5)
  assert.deepEqual(held(actor), ['prone'])
  assert.equal(message.flags.CoC7.load.appliedCondition, '')
  assert.deepEqual(message.flags.CoC7.load.clearedConditions, [])
  await click(message, 'increaseSuccessLevel')
  assert.deepEqual(held(actor), ['prone'])
  assert.equal(conRolls.mock.callCount(), 0)
})
