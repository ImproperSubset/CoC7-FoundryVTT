// Development, ticks and tomes as the Keeper Rulebook has them: p. 94, a development roll improves a skill where it is higher than the skill or over 95, and no tick is earned if the roll used a bonus die; p. 99, nor if Luck points altered it; p. 175, a tome is a Mythos reference once a full study of it is completed
import { documents, settings, unrolledPoolData } from './foundry-stubs.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import Handlebars from 'handlebars'
import CoC7DicePool from '../coc7/apps/dice-pool.js'
import CoC7RollNormalize from '../coc7/apps/roll-normalize.js'
import CoC7ModelsActorDocumentClass from '../coc7/models/actor/document-class.js'
import CoC7ModelsItemBookSystem from '../coc7/models/item/book-system.js'

// The dice pool's terms, the tens die, CoC7's own, and Foundry's d10 for the units, and no Dice So Nice
CONFIG.Dice = { fulfillment: { methods: {} }, terms: { t: class {}, d: class {} } }
game.modules = { get: () => undefined }
settings.diceConfiguration = {}

/**
 * Roll that totals what a test sets, and reads a dice pool's formula into its unrolled terms
 */
class TestRoll {
  static total = 0

  /**
   * Keep the formula
   * @param {string} formula
   */
  constructor (formula) {
    this.formula = formula
  }

  /**
   * The formula's terms, each die unrolled, as the pool reads a rolled d100 back
   * @returns {object}
   */
  toJSON () {
    return unrolledPoolData(this.formula)
  }

  /**
   * The roll its data describes
   * @param {object} data
   * @returns {object}
   */
  static fromData (data) {
    return data
  }

  /**
   * Total is the one the test set
   * @returns {TestRoll}
   */
  async evaluate () {
    this.total = TestRoll.total
    return this
  }

  /**
   * Total is the one the test set
   * @returns {TestRoll}
   */
  async roll () {
    return this.evaluate()
  }
}

globalThis.Roll = TestRoll

/**
 * Roll one development roll for a skill marked for development
 * @param {object} t
 * @param {object} options
 * @param {integer} options.skill the skill's value
 * @param {integer} options.d100 the development roll
 * @returns {object} the skill's message row
 */
async function develop (t, { skill, d100 }) {
  t.mock.method(CoC7DicePool, 'rollNewPool', async () => ({ total: d100, newRolls: [{}] }))
  TestRoll.total = 4
  documents['Actor.developer.Item.skill'] = {
    id: 'skill',
    name: 'Library Use',
    type: 'skill',
    system: { value: skill, flags: { developement: true }, adjustments: { experience: 0 } }
  }
  const actor = { system: { attribs: { san: { value: 45 } } } }
  const development = await CoC7ModelsActorDocumentClass.prototype.developSkills.call(actor, ['Actor.developer.Item.skill'], true)
  return development.messageRows[0]
}

test('a development roll of 95 improves no skill of 95', async (t) => {
  assert.equal((await develop(t, { skill: 95, d100: 95 })).success, false)
})

test('a development roll of 95 improves no skill of 97', async (t) => {
  assert.equal((await develop(t, { skill: 97, d100: 95 })).success, false)
})

test('a development roll of 96, over 95, improves a skill of 97', async (t) => {
  const row = await develop(t, { skill: 97, d100: 96 })
  assert.equal(row.success, true)
  assert.equal(row.augment, 4)
})

test('a development roll of 95, higher than the skill, improves a skill of 94', async (t) => {
  assert.equal((await develop(t, { skill: 94, d100: 95 })).success, true)
})

test('a development roll equal to the skill below 95 improves nothing', async (t) => {
  assert.equal((await develop(t, { skill: 60, d100: 60 })).success, false)
})

/**
 * A rolled d100 against 50, as a card saves it: the tens die, the penalty and bonus dice the pool rolled, and the units die; the result keeps the dice its pool modifier names, as a combined card sets it for each of its rolls from the one pool
 * @param {object} options
 * @param {integer} options.tens the base tens die, 10 for 00
 * @param {integer} options.units the units die, 10 for 0
 * @param {integer} options.poolModifier the dice this result keeps: -1 for one penalty die, 1 for one bonus die
 * @param {Array} options.penaltyDice the penalty dice's tens the pool rolled
 * @param {Array} options.bonusDice the bonus dice's tens the pool rolled
 * @param {integer} options.luckSpent
 * @returns {CoC7DicePool}
 */
function rolledPool ({ tens, units, poolModifier = 0, penaltyDice = [], bonusDice = [], luckSpent = 0 }) {
  const pool = CoC7DicePool.newPool({ threshold: 50 }).toObject()
  pool.currentPoolModifier = poolModifier
  pool.penaltyCount = penaltyDice.length
  pool.bonusCount = bonusDice.length
  pool.luckSpent = luckSpent
  pool.rolledDice = [{ rolled: true, baseDie: tens, penaltyDice, bonusDice, unitDie: units }]
  return CoC7DicePool.fromObject(pool)
}

test('a success with no die added earns a tick', () => {
  const pool = rolledPool({ tens: 3, units: 5 })
  assert.equal(pool.total, 35)
  assert.equal(pool.isSuccess, true)
  assert.equal(pool.isRolledSuccess, true)
})

test('a success with a penalty die earns a tick: 25 and 35 take 35 against 50', () => {
  const pool = rolledPool({ tens: 2, units: 5, poolModifier: -1, penaltyDice: [3] })
  assert.equal(pool.total, 35)
  assert.equal(pool.isSuccess, true)
  assert.equal(pool.isRolledSuccess, true)
})

test('a failure with a penalty die earns no tick: 25 and 65 take 65 against 50', () => {
  const pool = rolledPool({ tens: 2, units: 5, poolModifier: -1, penaltyDice: [6] })
  assert.equal(pool.total, 65)
  assert.equal(pool.isRolledSuccess, false)
})

test('a success with a bonus die earns no tick: 65 and 35 take 35 against 50', () => {
  const pool = rolledPool({ tens: 6, units: 5, poolModifier: 1, bonusDice: [3] })
  assert.equal(pool.total, 35)
  assert.equal(pool.isSuccess, true)
  assert.equal(pool.isRolledSuccess, false)
})

test('on a combined card, a success that keeps no bonus die earns a tick though another roll\'s bonus die was rolled: 35 against 50, the bonus die\'s 15 not kept', () => {
  const pool = rolledPool({ tens: 3, units: 5, bonusDice: [1] })
  assert.equal(pool.total, 35)
  assert.equal(pool.isSuccess, true)
  assert.equal(pool.isRolledSuccess, true)
})

test('on a combined card, a success with a penalty die earns a tick though another roll\'s bonus die was rolled: 25 and 35 take 35 against 50', () => {
  const pool = rolledPool({ tens: 2, units: 5, poolModifier: -1, penaltyDice: [3], bonusDice: [1] })
  assert.equal(pool.total, 35)
  assert.equal(pool.isSuccess, true)
  assert.equal(pool.isRolledSuccess, true)
})

test('a success Luck made earns no tick: 55 less 5 Luck is 50 against 50', () => {
  const pool = rolledPool({ tens: 5, units: 5, luckSpent: 5 })
  assert.equal(pool.total, 50)
  assert.equal(pool.isSuccess, true)
  assert.equal(pool.isRolledSuccess, false)
})

/**
 * Use a tome as a Mythos reference, its reader's record of it given
 * @param {object} t
 * @param {object} knownBook the reader's record of the tome
 * @returns {integer} the reference checks made
 */
async function reference (t, knownBook) {
  const trigger = t.mock.method(CoC7RollNormalize, 'trigger', async () => false)
  const tome = { name: 'Cultes des Goules' }
  tome.actor = { system: { getBook: document => (document === tome ? knownBook : undefined) } }
  await CoC7ModelsItemBookSystem.prototype.attemptReference.call({ parent: tome, mythosRating: 20 })
  return trigger.mock.callCount()
}

test('a tome read but not fully studied is no Mythos reference', async (t) => {
  assert.equal(await reference(t, { initialReading: true, fullStudies: 0, progress: 3, necessary: 10 }), 0)
})

test('a tome fully studied is a Mythos reference, a second study under way included', async (t) => {
  assert.equal(await reference(t, { initialReading: true, fullStudies: 1, progress: 10, necessary: 10 }), 1)
  assert.equal(await reference(t, { initialReading: true, fullStudies: 1, progress: 0, necessary: 20 }), 1)
})

const handlebars = Handlebars.create()
handlebars.registerHelper('localize', key => key)
handlebars.registerHelper('and', (...args) => args.slice(0, -1).every(Boolean))
handlebars.registerHelper('or', (...args) => args.slice(0, -1).some(Boolean))
handlebars.registerHelper('lt', (a, b) => a < b)
const header = handlebars.compile(fs.readFileSync(new URL('../static/templates/items/book-header.hbs', import.meta.url), 'utf8'))

/**
 * Render a Mythos tome's sheet header for its reader, as the sheet's context gives it
 * @param {integer} fullStudies
 * @returns {string}
 */
function renderHeader (fullStudies) {
  return header({
    isEmbedded: true,
    isOwner: true,
    initialReading: true,
    mythos: true,
    fullStudies,
    progress: 0,
    necessary: 10,
    units: 'CoC7.weeks',
    studyCompleted: false,
    document: { name: 'Cultes des Goules', img: 'icons/svg/book.svg', system: {} }
  })
}

test('the tome sheet offers Reference only once a full study is completed', () => {
  assert.doesNotMatch(renderHeader(0), /data-action="attemptReference"/)
  assert.match(renderHeader(1), /data-action="attemptReference"/)
})
