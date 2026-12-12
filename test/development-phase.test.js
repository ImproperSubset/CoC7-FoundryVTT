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
 * A card of one award row for an investigator of Sanity 40, every roll giving the total given, pressed by the user given with the users given connected; the chat keeps the messages posted, updated and deleted
 * @param {object} t the test's context, for its mocks
 * @param {object} options
 * @param {number} options.total what the award's formula rolls
 * @param {object} options.user the user pressing Roll
 * @param {Array} options.users the users connected
 * @param {object} options.row fields of the card's first row over the award of 1D6
 * @param {Array} options.others the card's further rows
 * @returns {object} { actor, message, chat, cards, press, sanSets, created, errors, emitted }: the investigator, the card's message, the messages in chat in order, cards() those that are development cards, press() which presses a Roll, the award's on the first card unless given another's key and message, each setSan call, the messages created, the errors shown and the socket messages sent
 */
function awardCard (t, { total = 3, user = { isGM: true }, users = [], row = {}, others = [] } = {}) {
  const actor = investigator([], { san: { value: 40 } })
  const sanSets = []
  actor.setSan = async (value, options) => {
    // Saved on the server, so the actor's value changes later
    await new Promise(resolve => setImmediate(resolve))
    sanSets.push([value, options])
    actor.system.attribs.san.value = value
  }
  actor.name = 'Harvey'
  t.mock.method(CoC7Utilities, 'getActorFromUuid', async () => actor)
  globalThis.Roll = class {
    /**
     * Keep the formula
     * @param {string} formula
     */
    constructor (formula) {
      this.formula = formula
      this.options = {}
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
  const chat = Object.assign([], { get: id => chat.find(message => message.id === id) })
  const addMessage = (id, data) => {
    const message = {
      id,
      timestamp: chat.length,
      flags: {},
      ...data,
      canUserModify: () => user.isGM,
      update: async changes => Object.assign(message, changes),
      delete: async () => chat.splice(chat.indexOf(message), 1)
    }
    chat.push(message)
    return message
  }
  const created = []
  globalThis.ChatMessage = {
    create: async data => {
      created.push(data)
      addMessage('posted' + created.length, data)
    },
    getSpeaker: () => ({})
  }
  const errors = []
  globalThis.ui = { notifications: { error: key => errors.push(key) } }
  const emitted = []
  game.user = user
  game.users = users
  game.socket = { emit: (name, data) => emitted.push(data) }
  const load = { as: 'CoC7DevelopmentCard', actorUuid: 'Actor.investigator', rows: [{ key: 'award.0', kind: 'award', name: 'Saved the town', formula: '1D6', ...row }, ...others] }
  const message = addMessage('card', { speaker: { alias: 'Harvey' }, whisper: ['keeper', 'player'], flags: { CoC7: { load } } })
  game.messages = chat
  const cards = () => chat.filter(message => message.flags.CoC7?.load.as === 'CoC7DevelopmentCard')
  return { actor, message, chat, cards, press: (key = 'award.0', on = message) => CoC7DevelopmentPhase.request(on, key), sanSets, created, errors, emitted }
}

test('a card\'s award row is rolled once, whether pressed twice at once or again after it is saved, and adjusts Sanity with no talent or Luck', async (t) => {
  const { press, sanSets, created } = awardCard(t)
  await Promise.all([press(), press()])
  await press()
  // 40 + 3, as an adjustment
  assert.deepEqual(sanSets, [[43, { adjust: true }]])
  assert.equal(created.length, 1)
})

// The operator's words: "the remaining checks should be presented at the bottom of chat. Otherwise they get lost." (diary decision 2026-12-11: the improvement rolled by its own button and the card kept last)
test('after a row\'s result the card stands last with the rows left, whispered to the same users, and after the last row no card is left', async (t) => {
  const { chat, cards, press } = awardCard(t, { others: [{ key: 'award.1', kind: 'award', name: 'Saw too much', formula: '1D4' }] })
  await press('award.0')
  assert.equal(cards().length, 1)
  assert.equal(chat.at(-1), cards()[0])
  assert.deepEqual(chat.at(-1).flags.CoC7.load.rows.map(row => row.key), ['award.1'])
  assert.deepEqual([chat.at(-1).whisper, chat.at(-1).speaker], [['keeper', 'player'], { alias: 'Harvey' }])
  await press('award.1', chat.at(-1))
  assert.deepEqual(cards(), [])
  assert.equal(chat.length, 2)
})

// (diary decision 2026-12-11: the new development card created before the old is deleted)
test('a card whose next posting fails stays with its unrolled rows, and one left behind is passed over for the newest and removed with it', async (t) => {
  const { message, cards, press, sanSets } = awardCard(t, { others: [{ key: 'award.1', kind: 'award', name: 'Saw too much', formula: '1D4' }, { key: 'award.2', kind: 'award', name: 'Slept well', formula: '1D4' }] })
  const create = ChatMessage.create
  ChatMessage.create = async data => {
    if (data.flags) {
      throw new Error('The card not posted')
    }
    await create(data)
  }
  await assert.rejects(press('award.0'), /The card not posted/)
  assert.deepEqual(cards().map(card => card.flags.CoC7.load.rows.map(row => row.key)), [['award.0', 'award.1', 'award.2']])
  ChatMessage.create = create
  // The next card posted and the old one's removal failing
  const remove = message.delete
  message.delete = async () => {
    throw new Error('The card not removed')
  }
  await assert.rejects(press('award.1'), /The card not removed/)
  assert.equal(cards().length, 2)
  message.delete = remove
  // 40 + 3 + 3, then a row the newest card no longer holds, then one it does
  assert.deepEqual(sanSets.map(([value]) => value), [43, 46])
  await press('award.1')
  assert.deepEqual(sanSets.map(([value]) => value), [43, 46])
  await press('award.2')
  assert.deepEqual(sanSets.map(([value]) => value), [43, 46, 49])
  // One card, its one row the award whose own result was posted when the posting failed
  assert.deepEqual(cards().map(card => card.flags.CoC7.load.rows.map(row => row.key)), [['award.0']])
})

test('two rows of one card pressed at once are both rolled, each from the Sanity the other left, and a row pressed on the card since replaced is rolled', async (t) => {
  const award = (key, name) => ({ key, kind: 'award', name, formula: '1D4' })
  const { cards, press, sanSets } = awardCard(t, { others: [award('award.1', 'Saw too much'), award('award.2', 'Slept well')] })
  await Promise.all([press('award.0'), press('award.1')])
  assert.deepEqual(cards().map(card => card.flags.CoC7.load.rows.map(row => row.key)), [['award.2']])
  await press('award.2')
  // 40 + 3 + 3 + 3
  assert.deepEqual(sanSets.map(([value]) => value), [43, 46, 49])
  assert.deepEqual(cards(), [])
})

test('a card of the earlier build, its rolled rows still on it and a mastery among the others, rolls what is left and drops what was rolled', async (t) => {
  game.modules = { get: () => undefined }
  const { cards, press, sanSets } = awardCard(t, { total: 7, row: { rolled: true }, others: [{ key: 'mastery.skill.library', kind: 'mastery', name: 'Library Use', value: 92, rolled: false }, { key: 'award.1', kind: 'award', name: 'Saw too much', formula: '1D4', rolled: false }] })
  await press('award.0')
  assert.deepEqual(sanSets, [])
  await press('mastery.skill.library')
  assert.deepEqual(sanSets, [[47, { adjust: true }]])
  assert.deepEqual(cards().map(card => card.flags.CoC7.load.rows.map(row => row.key)), [['award.1']])
})

test('an award whose formula divides changes Sanity by whole points, its fraction dropped either way', async (t) => {
  const raised = awardCard(t, { total: 1.5 })
  await raised.press()
  const lowered = awardCard(t, { total: -2.5 })
  await lowered.press()
  // 40 + 1, and 40 - 2
  assert.deepEqual([raised.sanSets, lowered.sanSets], [[[41, { adjust: true }]], [[38, { adjust: true }]]])
})

test('a player\'s Roll with no Keeper connected rolls nothing, saves nothing and tells the player a Keeper is missing', async (t) => {
  const player = { isGM: false, active: true }
  const { message, chat, press, sanSets, created, errors, emitted } = awardCard(t, { user: player, users: [player] })
  await press()
  assert.deepEqual(sanSets, [])
  assert.equal(created.length, 0)
  assert.deepEqual([...chat], [message])
  assert.deepEqual(emitted, [])
  assert.deepEqual(errors, ['CoC7.ErrorMissingKeeperUser'])
})

test('a player\'s Roll with a Keeper connected is sent to the Keeper\'s client, the player\'s rolling nothing', async (t) => {
  const player = { isGM: false, active: true }
  const keeper = { id: 'keeper', isGM: true, active: true }
  const { press, sanSets, errors, emitted } = awardCard(t, { user: player, users: [keeper, player] })
  await press()
  assert.deepEqual(sanSets, [])
  assert.deepEqual(emitted, [{ type: 'developmentRoll', messageId: 'card', actorUuid: 'Actor.investigator', key: 'award.0', listener: 'keeper' }])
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
test('a card\'s rows are buttons that begin with Roll, the skill\'s through the system\'s own string', async (t) => {
  keyedStrings(t)
  const { press } = awardCard(t, { others: [{ key: 'skill.library', kind: 'skill', name: 'Library Use', value: 15 }, { key: 'award.1', kind: 'award', name: 'Saw too much', formula: '-1D4' }] })
  let labels
  t.mock.method(foundry.applications.handlebars, 'renderTemplate', async (path, data) => {
    labels = data.rows.map(row => row.label)
    return ''
  })
  await press()
  assert.deepEqual(labels, ['CoC7.AskRoll Library Use 15', 'CoC7.DevelopmentRoll CoC7.DevelopmentRollAward Saw too much -1D4'])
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
 * A card of Library Use's row, its d100 and 1D10 given, with Dice So Nice active and the improvement dice's colour setting toxic; unless given, Library Use 85 rolls 95, over it, and 7, to 92, a first mastery
 * @param {object} t
 * @param {object} options
 * @param {integer} options.value the skill
 * @param {integer} options.d100
 * @param {integer} options.total what the 1D10 and the 2D6 roll
 * @param {Array} options.others the card's further rows
 * @param {object} options.user the user pressing
 * @returns {object} what awardCard returns, with skill, the Library Use item, and result(), the skill's result as it stands in chat
 */
function masteringCard (t, { value = 85, d100 = 95, total = 7, others = [], user = { isGM: true } } = {}) {
  game.modules = { get: () => ({ active: true }) }
  settings.dieImprovement = 'toxic'
  settings.displayResultType = false
  settings.displayCheckSuccessLevel = true
  t.mock.method(CoC7DicePool, 'rollNewPool', async () => ({ total: d100, newRolls: [{ formula: 'd100', options: {}, dice: [{ options: {} }] }], diceGroups: [], thresholdString: String(value), difficulty: 1, toObject: () => ({ kept: true }) }))
  t.mock.method(CoC7DicePool, 'fromObject', () => ({ diceGroups: [], thresholdString: String(value), difficulty: 1 }))
  const skill = { id: 'library', name: 'Library Use', type: 'skill', system: { value, flags: { developement: true }, adjustments: { experience: 0 } } }
  documents['Actor.investigator.Item.library'] = skill
  const card = awardCard(t, { total, user, others, row: { key: 'skill.library', kind: 'skill', name: 'Library Use', value, uuid: 'Actor.investigator.Item.library' } })
  card.actor.updateEmbeddedDocuments = async (type, changes) => {
    for (const change of changes) {
      // A skill's value is its other points and its experience
      if ('system.adjustments.experience' in change) {
        skill.system.value += change['system.adjustments.experience'] - skill.system.adjustments.experience
        skill.system.adjustments.experience = change['system.adjustments.experience']
      }
      if ('system.flags.developement' in change) {
        skill.system.flags.developement = change['system.flags.developement']
      }
    }
  }
  return { ...card, skill, result: () => card.chat.find(message => message.rolls?.[0].formula === 'd100') }
}

/**
 * The buttons a message's content shows, each [key, label]
 * @param {object} message
 * @returns {Array}
 */
function buttonsOf (message) {
  return [...message.content.matchAll(/<button [^>]*data-development-row="([^"]+)"[^>]*>([^<]*)<\/button>/g)].map(match => [match[1], match[2]])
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
test('a skill\'s Roll on the card throws its d100 alone in the roller\'s colour, clears the tick and raises nothing, its public result offering the improvement\'s button', async (t) => {
  keyedStrings(t)
  const { press, created, skill, result } = masteringCard(t)
  await press('skill.library')
  assert.deepEqual(created.map(posted), [{ whisper: [], rolls: [['d100', null]] }])
  assert.deepEqual([skill.system.value, skill.system.flags.developement], [85, false])
  assert.match(result().content, /^<div class="coc7-upgrade-success">CoC7.DevSuccessImproves Library Use<\/div>/)
  assert.deepEqual(buttonsOf(result()), [['improvement', 'CoC7.RollDevImprovement']])
})

test('a skill\'s Roll that fails clears the tick and its result offers no button', async (t) => {
  keyedStrings(t)
  const { press, skill, result } = masteringCard(t, { d100: 50 })
  await press('skill.library')
  assert.deepEqual([skill.system.value, skill.system.flags.developement], [85, false])
  assert.equal(result().content, '<div class="coc7-upgrade-failed">CoC7.DevFailureDetails Library Use</div>')
})

// The operator's words: "the dice would roll for the check and then we'd have another button that rolls for the improvement" (diary decision 2026-12-11: the improvement rolled by its own button and the card kept last)
test('the improvement\'s button raises the skill as it stands by 1D10 in the improvement colour, once, and updates the same result, its button gone', async (t) => {
  keyedStrings(t)
  const { press, created, skill, result } = masteringCard(t, { value: 40, d100: 65, total: 4 })
  await press('skill.library')
  // 5 points of experience given since the check: 40 to 45
  skill.system.value = 45
  skill.system.adjustments.experience = 5
  await Promise.all([press('improvement', result()), press('improvement', result())])
  await press('improvement', result())
  // 45 + 4, of them 5 + 4 experience
  assert.deepEqual([skill.system.value, skill.system.adjustments.experience], [49, 9])
  assert.equal(created.length, 1)
  assert.deepEqual(posted(result()), { whisper: [], rolls: [['d100', null], ['1D10', 'toxic']] })
  assert.equal(result().content, '<div class="coc7-upgrade-success">CoC7.DevSuccessDetails Library Use 4</div><roll>1D10</roll>')
})

test('a first mastery\'s 2D6 is offered on the same result and shown there, raising Sanity once, in the improvement colour', async (t) => {
  keyedStrings(t)
  const { press, created, cards, sanSets, result } = masteringCard(t)
  await press('skill.library')
  await press('improvement', result())
  assert.deepEqual(buttonsOf(result()), [['mastery', 'CoC7.DevelopmentRoll CoC7.DevelopmentRollMastery Library Use']])
  assert.deepEqual(cards(), [])
  await press('mastery', result())
  await press('mastery', result())
  // 40 + 7, an adjustment
  assert.deepEqual(sanSets, [[47, { adjust: true }]])
  assert.equal(created.length, 1)
  assert.deepEqual(posted(result()), { whisper: [], rolls: [['d100', null], ['1D10', 'toxic'], ['2D6', 'toxic']] })
  assert.equal(result().content, '<div class="coc7-upgrade-success">CoC7.DevSuccessDetails Library Use 7</div><roll>1D10</roll><div class="coc7-upgrade-success">CoC7.SanGained 3 + 4 7 Library Use 92</div><roll>2D6</roll>')
})

// Keeper Rulebook p. 167: a skill increased to 90% or more, here from what it is when the improvement is rolled
for (const { name, value, since, improved, offered } of [
  { name: 'a skill of 80 at its check and 85 since is mastered by a 7', value: 80, since: 85, improved: 92, offered: ['mastery'] },
  { name: 'a skill of 85 at its check and 91 since, mastered already, is not mastered again by a 7', value: 85, since: 91, improved: 98, offered: [] }
]) {
  test(name + ', decided from the skill as it stands when the improvement is rolled', async (t) => {
    const { press, skill, result } = masteringCard(t, { value })
    await press('skill.library')
    skill.system.value = since
    skill.system.adjustments.experience = since - value
    await press('improvement', result())
    assert.equal(skill.system.value, improved)
    assert.deepEqual(buttonsOf(result()).map(([key]) => key), offered)
  })
}

test('a mastery\'s 2D6 and an award pressed at once each raise Sanity from what the other left', async (t) => {
  const { press, cards, sanSets, result } = masteringCard(t, { others: [{ key: 'award.0', kind: 'award', name: 'Saved the town', formula: '1D6' }] })
  await press('skill.library')
  await press('improvement', result())
  await Promise.all([press('mastery', result()), press('award.0', cards()[0])])
  // 40 + 7 + 7
  assert.deepEqual(sanSets.map(([value]) => value), [47, 54])
})

test('a player\'s press on a result is sent to the Keeper\'s client, and with no Keeper connected rolls nothing and tells the player', async (t) => {
  const player = { isGM: false, active: true }
  const { press, skill, result, errors, emitted } = masteringCard(t, { user: player })
  // The result as the Keeper's client posted it
  await ChatMessage.create({ rolls: [{ formula: 'd100' }], flags: { CoC7: { load: { as: 'CoC7DevelopmentResult', actorUuid: 'Actor.investigator', uuid: 'Actor.investigator.Item.library', due: 'improvement' } } } })
  await press('improvement', result())
  assert.deepEqual(errors, ['CoC7.ErrorMissingKeeperUser'])
  game.users = [{ id: 'keeper', isGM: true, active: true }, player]
  await press('improvement', result())
  assert.deepEqual(emitted, [{ type: 'developmentRoll', messageId: 'posted1', actorUuid: 'Actor.investigator', key: 'improvement', listener: 'keeper' }])
  assert.equal(skill.system.value, 85)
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
