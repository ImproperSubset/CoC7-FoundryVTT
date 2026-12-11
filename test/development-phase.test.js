// The development phase rolled on chat cards, the fork's own (diary decision 2026-12-11: the development phase rolled on chat cards): the Keeper's dialog lists each player's assigned character and its ticked skills, an award's formula that is not dice is refused, a card's row is rolled once, and the sheets offer upstream's phase only where it is rolled from the sheets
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

test('an award whose formula is not dice is refused, an empty row dropped, and the sign left to the formula', () => {
  Roll.validate = formula => /^-?\d*d\d+([+-]\d+)?$/i.test(formula)
  const { awards, invalid } = CoC7DevelopmentPhase.awards([
    { reason: 'Saved the town', formula: '1D6' },
    { reason: '', formula: '' },
    { reason: 'Saw too much', formula: '-1D4' },
    { reason: 'Typo', formula: 'one die' },
    { reason: 'No dice', formula: '' }
  ])
  assert.deepEqual(awards, [{ reason: 'Saved the town', formula: '1D6' }, { reason: 'Saw too much', formula: '-1D4' }])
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

test('a card\'s award row is rolled once, whether pressed twice at once or again after it is saved, and adjusts Sanity with no talent or Luck', async (t) => {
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
     * A total of 3
     * @returns {object}
     */
    async evaluate () {
      this.total = 3
      return this
    }
  }
  const created = []
  globalThis.ChatMessage = { create: async data => created.push(data), getSpeaker: () => ({}) }
  const load = { as: 'CoC7DevelopmentCard', actorUuid: 'Actor.investigator', rows: [{ key: 'award.0', kind: 'award', name: 'Saved the town', formula: '1D6', rolled: false }] }
  const message = {
    id: 'card',
    flags: { CoC7: { load } },
    update: async function (changes) {
      this.flags = changes.flags
    }
  }
  game.messages = { get: () => message }
  await Promise.all([CoC7DevelopmentPhase.once('card', 'award.0'), CoC7DevelopmentPhase.once('card', 'award.0')])
  await CoC7DevelopmentPhase.once('card', 'award.0')
  // 40 + 3, as an adjustment
  assert.deepEqual(sanSets, [[43, { adjust: true }]])
  assert.equal(created.length, 1)
  assert.equal(message.flags.CoC7.load.rows[0].rolled, true)
})
