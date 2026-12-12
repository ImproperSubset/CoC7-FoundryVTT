// The development phase rolled on chat cards, the fork's own (diary decision 2026-12-11: the development phase rolled on chat cards): the Keeper's dialog lists each player's assigned character and its ticked skills, an award's formula Foundry cannot roll is refused, a card's row is rolled once and its Sanity changed by whole points, a player's Roll with no Keeper connected rolls nothing, and the sheets offer upstream's phase only where it is rolled from the sheets
import { documents, settings, unrolledPoolData } from './foundry-stubs.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7DevelopmentPhase from '../coc7/apps/development-phase.js'
import CoC7DicePool from '../coc7/apps/dice-pool.js'
import CoC7ModelsActorDocumentClass from '../coc7/models/actor/document-class.js'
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
 * @param {object} options.row the card's one row in place of the award of 1D6
 * @returns {object} { actor, message, press, sanSets, created, errors, emitted }: the investigator, the card's message, press() which presses a row's Roll, the award's unless given another's key, each setSan call, the messages created, the errors shown and the socket messages sent
 */
function awardCard (t, { total = 3, user = { isGM: true }, users = [], row = {} } = {}) {
  const actor = investigator([], { san: { value: 40 } })
  const sanSets = []
  actor.setSan = async (value, options) => sanSets.push([value, options])
  actor.name = 'Harvey'
  t.mock.method(CoC7Utilities, 'getActorFromUuid', async () => actor)
  globalThis.Roll = class {
    /**
     * Keep the formula
     * @param {string} formula
     */
    constructor (formula) {
      this.formula = formula
      this.dice = (/d/i.test(formula) ? [{ options: {}, values: [3, 4] }] : [])
    }

    /**
     * The total given
     * @returns {object}
     */
    async evaluate () {
      this.total = total
      this.isDeterministic = !/d/i.test(this.formula)
      return this
    }

    /**
     * Foundry's dice block, named by its formula
     * @returns {string}
     */
    async render () {
      return '<roll>' + this.formula + '</roll>'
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
  const load = { as: 'CoC7DevelopmentCard', actorUuid: 'Actor.investigator', rows: [{ key: 'award.0', kind: 'award', name: 'Saved the town', formula: '1D6', rolled: false, ...row }] }
  const message = {
    id: 'card',
    flags: { CoC7: { load } },
    canUserModify: () => user.isGM,
    update: async function (changes) {
      this.flags = changes.flags
    }
  }
  game.messages = { get: () => message }
  return { actor, message, press: (key = 'award.0') => CoC7DevelopmentPhase.request(message, key), sanSets, created, errors, emitted }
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

/**
 * Give each string as its key and the values it was given, until the test ends
 * @param {object} t
 */
function keyedStrings (t) {
  t.mock.method(game.i18n, 'format', (key, data) => key + ' ' + Object.values(data).join(' '))
}

// The operator's words: "it has to look and behave like the standard card" (diary decision 2026-12-11: the development card's results shown as the standard cards show theirs)
test('a card\'s unrolled rows are buttons that begin with Roll, the skill\'s through the system\'s own string, and a rolled row does not', async (t) => {
  keyedStrings(t)
  const { press, message } = awardCard(t)
  message.flags.CoC7.load.rows.push({ key: 'skill.library', kind: 'skill', name: 'Library Use', value: 15, rolled: false }, { key: 'mastery.skill.library', kind: 'mastery', name: 'Library Use', value: 92, rolled: false })
  let labels
  t.mock.method(foundry.applications.handlebars, 'renderTemplate', async (path, data) => {
    labels = data.rows.map(row => row.label)
    return ''
  })
  await press()
  assert.deepEqual(labels, ['CoC7.DevelopmentRollAward Saved the town 1D6', 'CoC7.AskRoll Library Use 15', 'CoC7.DevelopmentRoll CoC7.DevelopmentRollMastery Library Use'])
})

test('an award\'s result is its line, then its dice in Foundry\'s block, and a constant award has no block', async (t) => {
  keyedStrings(t)
  const rolled = awardCard(t)
  await rolled.press()
  assert.equal(rolled.created[0].content, '<div class="coc7-chat-gap">CoC7.DevelopmentAwardRaised Harvey Saved the town 3</div><roll>1D6</roll>')
  assert.equal(rolled.created[0].rolls.length, 1)
  const fixed = awardCard(t, { row: { formula: '3' } })
  await fixed.press()
  assert.equal(fixed.created[0].content, '<div class="coc7-chat-gap">CoC7.DevelopmentAwardRaised Harvey Saved the town 3</div>')
})

/**
 * Roll an improvement with Dice So Nice active or not and the client's colour setting given
 * @param {object} t
 * @param {boolean} active
 * @param {string} colorset
 * @returns {Promise<Array>} each die's options
 */
async function improvementDice (t, active, colorset) {
  game.modules = { get: () => ({ active }) }
  settings.dieImprovement = colorset
  globalThis.Roll = class {
    dice = [{ options: {} }, { options: {} }]

    /**
     * The roll as it is
     * @returns {object}
     */
    async evaluate () {
      return this
    }
  }
  return (await CoC7DicePool.rollImprovement('1D10+1D10')).dice.map(die => die.options)
}

// The operator's words: "We should roll the check and the improvement amount checks with different colored dice." (diary decision 2026-12-11: the improvement dice in a colour of their own)
test('improvement dice take the colour the client\'s setting names where Dice So Nice is active, and none where the setting is blank or it is not', async (t) => {
  assert.deepEqual(await improvementDice(t, true, 'toxic'), [{ colorset: 'toxic' }, { colorset: 'toxic' }])
  assert.deepEqual(await improvementDice(t, true, ''), [{}, {}])
  assert.deepEqual(await improvementDice(t, false, 'toxic'), [{}, {}])
})

/**
 * A card of Library Use 85's row, its development roll 95, over it, and its 1D10 a 7, to 92, a first mastery, with Dice So Nice active and the improvement dice's colour setting toxic
 * @param {object} t
 * @returns {object} what awardCard returns
 */
function masteringCard (t) {
  game.modules = { get: () => ({ active: true }) }
  settings.dieImprovement = 'toxic'
  settings.displayResultType = false
  settings.displayCheckSuccessLevel = true
  t.mock.method(CoC7DicePool, 'rollNewPool', async () => ({ total: 95, newRolls: [{ formula: 'd100', dice: [{ options: {} }] }], diceGroups: [], thresholdString: '85', difficulty: 1 }))
  documents['Actor.investigator.Item.library'] = { id: 'library', name: 'Library Use', type: 'skill', system: { value: 85, flags: { developement: true }, adjustments: { experience: 0 } } }
  const card = awardCard(t, { total: 7, row: { key: 'skill.library', kind: 'skill', name: 'Library Use', value: 85, uuid: 'Actor.investigator.Item.library' } })
  card.actor.updateEmbeddedDocuments = async () => []
  return card
}

/**
 * Whom a message is whispered to and the rolls it carries
 * @param {object} data the message's data
 * @returns {object} { whisper, rolls }, each roll its formula and its dice's colour sets, null for the roller's own dice
 */
function posted (data) {
  return { whisper: data.whisper ?? [], rolls: data.rolls?.map(roll => [roll.formula, ...roll.dice.map(die => die.options.colorset ?? null)]) }
}

// Each result is public (diary decision 2026-12-11: the development phase rolled on chat cards), and the improvement dice alone take the colour (diary decision 2026-12-11: the improvement dice in a colour of their own)
test('a skill\'s result on the card is public and carries its d100 in the roller\'s colour and its 1D10 in the improvement colour', async (t) => {
  const { press, created } = masteringCard(t)
  await press('skill.library')
  assert.deepEqual(created.map(posted), [{ whisper: [], rolls: [['d100', null], ['1D10', 'toxic']] }])
})

test('a mastery\'s result on the card is public and carries its 2D6 in the improvement colour', async (t) => {
  const { press, created } = masteringCard(t)
  await press('skill.library')
  await press('mastery.skill.library')
  assert.deepEqual(created.slice(1).map(posted), [{ whisper: [], rolls: [['2D6', 'toxic']] }])
})

test('an award\'s result on the card is public and carries its dice in the roller\'s colour', async (t) => {
  game.modules = { get: () => ({ active: true }) }
  settings.dieImprovement = 'toxic'
  const { press, created } = awardCard(t)
  await press()
  assert.deepEqual(created.map(posted), [{ whisper: [], rolls: [['1D6', null]] }])
})

test('a ticked skill clicked on the sheet to a first mastery posts one public result, its 1D10 and its 2D6 in the improvement colour', async (t) => {
  const { actor, created } = masteringCard(t)
  await actor.developSkill('Actor.investigator.Item.library')
  assert.deepEqual(created.map(posted), [{ whisper: [], rolls: [['d100', null], ['1D10', 'toxic'], ['2D6', 'toxic']] }])
})

/**
 * One skill's development message, its d100 and skill given, the check card's block named by its result
 * @param {object} t
 * @param {object} options
 * @param {integer} options.tens the tens die
 * @param {integer} options.units the units die
 * @param {integer} options.value the skill
 * @param {integer|null} options.augment what the 1D10 rolled, null for no improvement
 * @returns {Promise<object>} { path, data, message }: the template rendered and its data, and the message's data
 */
async function skillMessage (t, { tens, units, value, augment = null }) {
  keyedStrings(t)
  CONFIG.Dice = { fulfillment: { methods: {} } }
  settings.displayResultType = true
  settings.displayCheckSuccessLevel = true
  globalThis.Roll = class {
    /**
     * Keep the formula
     * @param {string} formula
     */
    constructor (formula) {
      this.formula = formula
    }

    /**
     * The formula's terms unrolled, as the pool reads a rolled d100 back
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
  }
  game.modules = { get: () => undefined }
  globalThis.ChatMessage = { getSpeaker: ({ actor }) => ({ actor: actor.id, alias: actor.name }) }
  const pool = CoC7DicePool.newPool({ threshold: value }).toObject()
  pool.rolledDice = [{ rolled: true, baseDie: tens, penaltyDice: [], bonusDice: [], unitDie: units }]
  const render = t.mock.method(foundry.applications.handlebars, 'renderTemplate', async (path, data) => '<block>' + data.diceGroups[0].resultType + '</block>')
  const actor = { id: 'harvey', name: 'Harvey' }
  const message = await CoC7ModelsActorDocumentClass.prototype.developSkillMessageData.call(actor, {
    name: 'Library Use',
    value,
    success: augment !== null,
    dicePool: CoC7DicePool.fromObject(pool),
    ...(augment !== null ? { augment, augmentRoll: { render: async () => '<roll>1D10</roll>' } } : {})
  }, [])
  // Nothing rendered leaves path undefined, for the test to assert on
  const [path, data] = render.mock.calls[0]?.arguments ?? []
  return { path, data, message }
}

test('a skill\'s development result is a check card\'s title and roll block, then what it means, then the 1D10 in Foundry\'s block, with no button', async (t) => {
  // 97 against 15 is the standard block's Fumble, Keeper Rulebook p. 90, 96-100 below 50, and improves the skill, p. 94
  const { path, data, message } = await skillMessage(t, { tens: 9, units: 7, value: 15, augment: 5 })
  assert.equal(path, 'systems/CoC7/templates/chat/roll-result.hbs')
  assert.equal(data.diceGroups[0].total, 97)
  assert.equal(data.buttons, undefined)
  assert.equal(message.flavor, 'CoC7.CheckResult Library Use 15 CoC7.RegularDifficulty')
  assert.deepEqual(message.speaker, { actor: 'harvey', alias: 'Harvey' })
  assert.equal(message.content, '<block>CoC7.Fumble</block><div class="coc7-upgrade-success">CoC7.DevSuccessDetails Library Use 5</div><roll>1D10</roll>')
})

test('a development roll not over the skill shows its block and that the skill is not improved, with no other dice', async (t) => {
  const { message } = await skillMessage(t, { tens: 3, units: 5, value: 70 })
  assert.equal(message.content, '<block>CoC7.HardSuccess</block><div class="coc7-upgrade-failed">CoC7.DevFailureDetails Library Use</div>')
})

// Keeper Rulebook p. 169: each development phase lowers the limit of Sanity lost to a kind of monster by 1; the records come back new, so the actor's own are left for the update to change (diary decision 2026-12-11: the monster records reduced in new records)
test('the monster records a phase reduces come back new, a record only lowered among them, the actor\'s own left as they were', () => {
  const actor = investigator([])
  actor.system.sanityLossEvents = [{ type: 'Ghoul', totalLoss: 3, immunity: false }, { type: 'Byakhee', totalLoss: 5, immunity: true }]
  const reduced = actor.reducedSanityLossEvents()
  assert.deepEqual(reduced, [{ type: 'Ghoul', totalLoss: 2, immunity: false }, { type: 'Byakhee', totalLoss: 5, immunity: true }])
  assert.deepEqual(actor.system.sanityLossEvents, [{ type: 'Ghoul', totalLoss: 3, immunity: false }, { type: 'Byakhee', totalLoss: 5, immunity: true }])
})
