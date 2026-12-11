// The development phase rolled on chat cards, the fork's own (diary decision 2026-12-11: the development phase rolled on chat cards): the Keeper's dialog lists each player's assigned character and its ticked skills, an award's formula Foundry cannot roll is refused, a card's row is rolled once and its Sanity changed by whole points, a player's Roll with no Keeper connected rolls nothing, and the sheets offer upstream's phase only where it is rolled from the sheets
import { settings } from './foundry-stubs.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7DevelopmentPhase from '../coc7/apps/development-phase.js'
import CoC7Utilities from '../coc7/apps/utilities.js'
import { investigator } from './investigators.js'

/**
 * A skill item, ticked or not
 * @param {string} id
 * @param {string} name
 * @param {int} value
 * @param {boolean} developement
 * @returns {object}
 */
function skill (id, name, value, developement = true) {
  return { id, uuid: 'Actor.investigator.Item.' + id, name, type: 'skill', system: { value, flags: { developement } } }
}

test('the dialog lists each player\'s assigned character once, a player with none and the Keeper left out', () => {
  const harvey = { id: 'harvey', name: 'Harvey' }
  const cecil = { id: 'cecil', name: 'Cecil' }
  game.users = { players: [{ character: harvey }, { character: null }, { character: cecil }, { character: harvey }] }
  assert.deepEqual(CoC7DevelopmentPhase.investigators(), [harvey, cecil])
})

test('the dialog lists an investigator\'s ticked skills by name, with their values, and no unticked one', () => {
  const actor = { items: [skill('spot', 'Spot Hidden', 60), skill('climb', 'Climb', 40, false), skill('library', 'Library Use', 75)] }
  assert.deepEqual(CoC7DevelopmentPhase.ticked(actor).map(row => [row.name, row.value]), [['Library Use', 75], ['Spot Hidden', 60]])
})

test('an award whose formula Foundry cannot roll is refused, an empty row dropped, a constant kept, and the sign left to the formula', () => {
  // Foundry's own accepts a constant as well as dice
  Roll.validate = formula => /^-?(\d*d\d+([+-]\d+)?|\d+)$/i.test(formula)
  const { awards, invalid } = CoC7DevelopmentPhase.awards([
    { reason: 'Saved the town', formula: '1D6' },
    { reason: '', formula: '' },
    { reason: 'Saw too much', formula: '-1D4' },
    { reason: 'Typo', formula: 'one die' },
    { reason: 'No dice', formula: '' },
    { reason: 'A fixed point', formula: '1' }
  ])
  assert.deepEqual(awards, [{ reason: 'Saved the town', formula: '1D6' }, { reason: 'Saw too much', formula: '-1D4' }, { reason: 'A fixed point', formula: '1' }])
  assert.deepEqual(invalid, ['one die', 'No dice'])
})

test('the sheets offer upstream\'s development controls only where the phase is rolled from the sheets and the switch is on, so with chat cards a switch left on shows none', () => {
  const offered = []
  for (const developmentPhase of ['cards', 'sheets']) {
    for (const developmentEnabled of [false, true]) {
      settings.developmentPhase = developmentPhase
      settings.developmentEnabled = developmentEnabled
      offered.push(CoC7DevelopmentPhase.sheetsOfferPhase())
    }
  }
  assert.deepEqual(offered, [false, false, false, true])
})

/**
 * A card of one award row for an investigator of Sanity 40, its formula rolling the total given, pressed by the user given with the users given connected
 * @param {object} t the test's context, for its mocks
 * @param {object} options
 * @param {number} options.total what the award's formula rolls
 * @param {object} options.user the user pressing Roll
 * @param {Array} options.users the users connected
 * @returns {object} { message, press, sanSets, created, errors, emitted }: the card's message, press() which presses its Roll, each setSan call, the messages created, the errors shown and the socket messages sent
 */
function awardCard (t, { total = 3, user = { isGM: true }, users = [] } = {}) {
  const actor = investigator([], { san: { value: 40 } })
  const sanSets = []
  actor.setSan = async (value, options) => sanSets.push([value, options])
  actor.name = 'Harvey'
  t.mock.method(CoC7Utilities, 'getActorFromUuid', async () => actor)
  t.mock.method(CoC7Utilities, 'rollAnchor', (...args) => String(args[1]))
  globalThis.Roll = class {
    /**
     * Keep the formula
     * @param {string} formula
     */
    constructor (formula) {
      this.formula = formula
    }

    /**
     * The total given
     * @returns {object}
     */
    async evaluate () {
      this.total = total
      return this
    }
  }
  const created = []
  globalThis.ChatMessage = { create: async data => created.push(data), getSpeaker: () => ({}) }
  const errors = []
  globalThis.ui = { notifications: { error: key => errors.push(key) } }
  const emitted = []
  game.user = user
  game.users = users
  game.socket = { emit: (name, data) => emitted.push(data) }
  const load = { as: 'CoC7DevelopmentCard', actorUuid: 'Actor.investigator', rows: [{ key: 'award.0', kind: 'award', name: 'Saved the town', formula: '1D6', rolled: false }] }
  const message = {
    id: 'card',
    flags: { CoC7: { load } },
    canUserModify: () => user.isGM,
    update: async function (changes) {
      this.flags = changes.flags
    }
  }
  game.messages = { get: () => message }
  return { message, press: () => CoC7DevelopmentPhase.request(message, 'award.0'), sanSets, created, errors, emitted }
}

test('a card\'s award row is rolled once, whether pressed twice at once or again after it is saved, and adjusts Sanity with no talent or Luck', async (t) => {
  const { message, sanSets, created } = awardCard(t)
  await Promise.all([CoC7DevelopmentPhase.once('card', 'award.0'), CoC7DevelopmentPhase.once('card', 'award.0')])
  await CoC7DevelopmentPhase.once('card', 'award.0')
  // 40 + 3, as an adjustment
  assert.deepEqual(sanSets, [[43, { adjust: true }]])
  assert.equal(created.length, 1)
  assert.equal(message.flags.CoC7.load.rows[0].rolled, true)
})

test('an award whose formula divides changes Sanity by whole points, its fraction dropped either way', async (t) => {
  const raised = awardCard(t, { total: 1.5 })
  await CoC7DevelopmentPhase.once('card', 'award.0')
  const lowered = awardCard(t, { total: -2.5 })
  await CoC7DevelopmentPhase.once('card', 'award.0')
  // 40 + 1, and 40 - 2
  assert.deepEqual([raised.sanSets, lowered.sanSets], [[[41, { adjust: true }]], [[38, { adjust: true }]]])
})

test('a player\'s Roll with no Keeper connected rolls nothing, saves nothing and tells the player a Keeper is missing', async (t) => {
  const player = { isGM: false, active: true }
  const { message, press, sanSets, created, errors, emitted } = awardCard(t, { user: player, users: [player] })
  await press()
  assert.deepEqual(sanSets, [])
  assert.equal(created.length, 0)
  assert.equal(message.flags.CoC7.load.rows[0].rolled, false)
  assert.deepEqual(emitted, [])
  assert.deepEqual(errors, ['CoC7.ErrorMissingKeeperUser'])
})

test('a player\'s Roll with a Keeper connected is sent to the Keeper\'s client, the player\'s rolling nothing', async (t) => {
  const player = { isGM: false, active: true }
  const keeper = { id: 'keeper', isGM: true, active: true }
  const { press, sanSets, errors, emitted } = awardCard(t, { user: player, users: [keeper, player] })
  await press()
  assert.deepEqual(sanSets, [])
  assert.deepEqual(emitted, [{ type: 'developmentRoll', messageId: 'card', key: 'award.0', listener: 'keeper' }])
  assert.deepEqual(errors, [])
})

// Keeper Rulebook p. 169: each development phase lowers the limit of Sanity lost to a kind of monster by 1; the records come back new, so the actor's own are left for the update to change (diary decision 2026-12-11: the monster records reduced in new records)
test('the monster records a phase reduces come back new, a record only lowered among them, the actor\'s own left as they were', () => {
  const actor = investigator([])
  actor.system.sanityLossEvents = [{ type: 'Ghoul', totalLoss: 3, immunity: false }, { type: 'Byakhee', totalLoss: 5, immunity: true }]
  const reduced = actor.reducedSanityLossEvents()
  assert.deepEqual(reduced, [{ type: 'Ghoul', totalLoss: 2, immunity: false }, { type: 'Byakhee', totalLoss: 5, immunity: true }])
  assert.deepEqual(actor.system.sanityLossEvents, [{ type: 'Ghoul', totalLoss: 3, immunity: false }, { type: 'Byakhee', totalLoss: 5, immunity: true }])
})
