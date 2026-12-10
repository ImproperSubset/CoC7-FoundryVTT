import { documents, settings } from './foundry-stubs.js'
import { mock, test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7SanCheckCard from '../coc7/apps/san-check-card.js'
import CoC7SystemSocket from '../coc7/apps/system-socket.js'

settings.defaultCheckDifficulty = 'regular'
settings.rollMode = 'publicroll' // cspell:disable-line

/**
 * Create an actor with only what CoC7SanCheckCard.create reads
 * @param {number} san
 * @returns {object}
 */
function actor (san) {
  return {
    hasIndefInsane: false,
    system: {
      attribs: {
        san: {
          value: san
        }
      }
    }
  }
}

/**
 * Call game.CoC7.sanCheck the way hh-coc7-group-check does and return the card it posts
 * @param {object} sanData
 * @returns {CoC7SanCheckCard}
 */
async function sanCheck (sanData) {
  documents['Actor.investigator'] = actor(55)
  documents['Actor.creature'] = { name: 'Creature' }
  let card
  mock.method(CoC7SanCheckCard.prototype, 'toMessage', function () {
    card = this
  })
  await CoC7SanCheckCard.create('Actor.investigator', sanData)
  return card
}

// getTemplateData reads the whole actor for the chat card's text, which the saved flags do not need
mock.method(CoC7SanCheckCard.prototype, 'getTemplateData', async () => ({ actorUuid: 'Actor.investigator', sourceUuid: 'Actor.creature' }))

test('sanCheck posts a card with the loss, reason, source, difficulty and dice the group check asks for', async () => {
  const card = await sanCheck({ sanMin: '1', sanMax: '1D6', sanReason: 'Creature', sourceUuid: 'Actor.creature', difficulty: 2, poolModifier: -1 })
  assert.equal(await card.actor, documents['Actor.investigator'])
  assert.equal(await card.source, documents['Actor.creature'])
  const load = (await card.getChatData()).flags.CoC7.load
  assert.equal(load.as, 'CoC7SanCheckCard')
  assert.equal(load.sanMin, '1')
  assert.equal(load.sanMax, '1D6')
  assert.equal(load.sanReason, 'Creature')
  assert.equal(load.diceSanPool.difficulty, 2)
  assert.equal(load.diceSanPool.currentPoolModifier, -1)
})

test('sanCheck without a difficulty keeps the card at Regular', async () => {
  const card = await sanCheck({ sanMin: '0', sanMax: '1', sanReason: '', sourceUuid: '', difficulty: false, poolModifier: 0 })
  const load = (await card.getChatData()).flags.CoC7.load
  assert.equal(load.diceSanPool.difficulty, 1)
  assert.equal(load.diceSanPool.currentPoolModifier, 0)
})

/**
 * Load a Sanity check card that rolled the given loss, for an actor whose loseSan takes some of it from a talent's budget for the round and reports the insanity given, as the actor's loseSanity finds it
 * @param {int} loss the loss the card rolled
 * @param {int} budget how much of it the talent's budget takes
 * @param {object} insanity what loseSanity reports the loss brings
 * @returns {CoC7SanCheckCard}
 */
async function cardLosing (loss, budget, insanity = {}) {
  const card = await sanCheck({ sanMin: '1', sanMax: '1D10', sanReason: 'Ghoul', sourceUuid: '', difficulty: false, poolModifier: 0 })
  const load = (await card.getChatData()).flags.CoC7.load
  documents['Actor.investigator'] = {
    hasIndefInsane: false,
    system: { attribs: { san: { value: 50, dailyLoss: 0, dailyLimit: 10 } } },
    cardCalls: [],
    async loseSan (reason, sanLoss, { report = {}, card = false } = {}) {
      this.cardCalls.push(card)
      report.budget = (budget ? [{ name: 'Steady', loss: budget }] : [])
      report.taken = sanLoss - budget
      report.insanity = { taken: report.taken, ...insanity }
      this.system.attribs.san.value -= report.taken
      this.system.attribs.san.dailyLoss += report.taken
      return sanLoss
    }
  }
  return CoC7SanCheckCard.loadFromMessage({ id: 'message', flags: { CoC7: { load: { ...load, sanLossFinal: loss, sanLossRolled: true } } } })
}

// The card follows what the actor's loss function found, and runs the INT roll and the bout itself (diary decision 2026-12-10: one Sanity loss function)
test('a loss that brings no insanity closes the card, which says what a talent\'s round budget took, and asks the actor to post no card of its own', async () => {
  const card = await cardLosing(6, 2)
  await card.applySanLoss()
  const load = (await card.getChatData()).flags.CoC7.load
  assert.equal(load.actorLostSan, true)
  assert.equal(load.intRolled, true)
  assert.equal(load.cardOpen, false)
  assert.deepEqual(load.roundBudgetLines, ['CoC7.Talent.RoundBudgetUsed'])
  assert.deepEqual(documents['Actor.investigator'].cardCalls, [true])
})

test('a loss that asks the INT roll leaves the card at the INT roll', async () => {
  const card = await cardLosing(6, 0, { intRoll: true })
  await card.applySanLoss()
  const load = (await card.getChatData()).flags.CoC7.load
  assert.equal(load.intRolled, false)
  assert.deepEqual(load.roundBudgetLines, [])
})

test('indefinite insanity leaves the card open at the bout, marked indefinite', async () => {
  const card = await cardLosing(3, 0, { indefinite: true, bout: true })
  await card.applySanLoss()
  const load = (await card.getChatData()).flags.CoC7.load
  assert.equal(load.hasInsanity, true)
  assert.equal(load.indefinitelyInsane, true)
  assert.equal(load.intRolled, true)
  assert.equal(load.cardOpen, true)
})

test('a loss the round\'s budget takes whole costs the actor no Sanity', async () => {
  const card = await cardLosing(2, 2)
  await card.applySanLoss()
  const load = (await card.getChatData()).flags.CoC7.load
  assert.equal(load.actorLostSan, false)
})

const KEEPER = { id: 'keeper', isGM: true, active: true }
const PLAYER = { id: 'player', isGM: false, active: true }

/**
 * A d10 that always rolls 6, saved and restored as Foundry's Roll is
 */
class D10 {
  /**
   * Roll it
   * @returns {Promise<D10>} the roll, its total 6
   */
  async roll () {
    this.total = 6
    return this
  }

  /**
   * The roll's data, as sent through the socket
   * @returns {object}
   */
  toJSON () {
    return { total: this.total }
  }

  /**
   * A roll rebuilt from its data
   * @param {object} data
   * @returns {D10}
   */
  static fromData (data) {
    return Object.assign(new D10(), data)
  }
}

/**
 * Run a step of an insane investigator's card as the given user, with the d10 rolling 6, and return the card as saved, the actor, the rolls on the message, the Keeper actions asked and the errors shown
 * @param {Function} step given the card's message, runs the step
 * @param {object} options
 * @param {boolean} options.hasPlayerOwner whether a player owns the actor
 * @param {object} options.user the user running the step
 * @param {Array} options.users the users connected
 * @param {object} options.load the card's saved fields over an insane investigator's
 * @returns {Promise<object>} { load, actor, rolls, requested, errors }
 */
async function onCard (step, { hasPlayerOwner = true, user = KEEPER, users = [KEEPER], load = {} } = {}) {
  const card = await sanCheck({ sanMin: '1', sanMax: '1D10', sanReason: 'Ghoul', sourceUuid: '', difficulty: false, poolModifier: 0 })
  const base = (await card.getChatData()).flags.CoC7.load
  const actor = { hasPlayerOwner, hasIndefInsane: true, enterBoutOfMadness: mock.fn(async () => ({})) }
  documents['Actor.investigator'] = actor
  const message = { id: 'message', rolls: [], flags: { CoC7: { load: { ...base, hasInsanity: true, temporaryInsane: true, intRolled: true, ...load } } } }
  // The click saves the card without waiting for it, so the card is kept and read once the click is done
  let saved = null
  const update = mock.method(CoC7SanCheckCard.prototype, 'updateMessage', function () {
    saved = this
  })
  const requested = mock.method(CoC7SystemSocket, 'requestKeeperAction', () => true)
  const errors = []
  globalThis.ui = { notifications: { error: key => errors.push(key), warn: () => {} } }
  game.user = user
  game.users = users
  const roll = globalThis.Roll
  globalThis.Roll = D10
  try {
    await step(message)
  } finally {
    globalThis.Roll = roll
    update.mock.restore()
    requested.mock.restore()
  }
  return { load: saved && (await saved.getChatData()).flags.CoC7.load, actor, rolls: message.rolls, requested: requested.mock.calls.map(call => call.arguments[0]), errors }
}

/**
 * Click the card's button of the given action
 * @param {string} action
 * @returns {Function} the step
 */
function click (action) {
  return message => CoC7SanCheckCard._onClickEvent({ currentTarget: { dataset: { action } } }, message)
}

// The bout's length decides the investigator's fate, so its player rolls it; an NPC's is the Keeper's die (diary decision 2026-12-10: players roll their own investigator's dice)
test('the Keeper\'s choice of a real-time bout for a player\'s investigator rolls nothing and leaves the length to the player', async () => {
  const { load, actor, rolls } = await onCard(click('enterBoutOfMadnessRealTime'))
  assert.equal(load.boutRealTime, true)
  assert.equal(load.boutOfMadnessResolved, false)
  assert.equal(load.boutDuration, 0)
  assert.equal(actor.enterBoutOfMadness.mock.callCount(), 0)
  assert.equal(rolls.length, 0)
})

test('the Keeper\'s choice of a real-time bout for an NPC rolls its length at once, on the card', async () => {
  const { load, actor, rolls } = await onCard(click('enterBoutOfMadnessRealTime'), { hasPlayerOwner: false })
  assert.equal(load.boutOfMadnessResolved, true)
  assert.equal(load.boutDuration, 6)
  assert.deepEqual(actor.enterBoutOfMadness.mock.calls[0].arguments, [true, 6])
  assert.equal(rolls.length, 1)
})

// The bout table is a world document a player may not see, so the player's roll enters the bout on the Keeper's client (diary decision 2026-12-10: the bout table rolled on the Keeper's client)
test('the player\'s roll of the bout\'s length is sent to the Keeper, who enters the bout; the player\'s client rolls no table', async () => {
  const { load, actor, requested, errors } = await onCard(click('roll-bout-duration'), { user: PLAYER, users: [KEEPER, PLAYER], load: { boutRealTime: true } })
  assert.equal(load, null)
  assert.equal(actor.enterBoutOfMadness.mock.callCount(), 0)
  assert.deepEqual(requested, [{ type: 'sanCheckBoutDuration', messageId: 'message', roll: { total: 6 } }])
  assert.deepEqual(errors, [])
})

test('with no Keeper connected the player\'s roll of the bout\'s length rolls nothing and tells the player', async () => {
  const { actor, requested, errors } = await onCard(click('roll-bout-duration'), { user: PLAYER, users: [PLAYER], load: { boutRealTime: true } })
  assert.equal(actor.enterBoutOfMadness.mock.callCount(), 0)
  assert.deepEqual(requested, [])
  assert.deepEqual(errors, ['CoC7.ErrorMissingKeeperUser'])
})

test('the Keeper\'s client enters the bout the player rolled, once, with the roll on the card', async () => {
  const sent = message => CoC7SanCheckCard.keeperEntersBout(message, { total: 6 }).then(() => CoC7SanCheckCard.keeperEntersBout({ ...message, flags: { CoC7: { load: { ...message.flags.CoC7.load, boutOfMadnessResolved: true } } } }, { total: 4 }))
  const { load, actor, rolls } = await onCard(sent, { load: { boutRealTime: true } })
  assert.equal(load.boutOfMadnessResolved, true)
  assert.equal(load.boutDuration, 6)
  assert.deepEqual(actor.enterBoutOfMadness.mock.calls.map(call => call.arguments), [[true, 6]])
  assert.equal(rolls.length, 1)
})
