import { documents, settings } from './foundry-stubs.js'
import { mock, test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7SanCheckCard from '../coc7/apps/san-check-card.js'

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

/**
 * The Keeper chooses a real-time bout on an insane investigator's card, as its button does, and returns the card's saved data and the actor
 * @param {boolean} hasPlayerOwner whether a player owns the actor
 * @returns {Promise<object>} { load, actor, rolls }
 */
async function keeperChoosesBout (hasPlayerOwner) {
  const card = await sanCheck({ sanMin: '1', sanMax: '1D10', sanReason: 'Ghoul', sourceUuid: '', difficulty: false, poolModifier: 0 })
  const load = (await card.getChatData()).flags.CoC7.load
  const actor = { hasPlayerOwner, hasIndefInsane: true, enterBoutOfMadness: mock.fn(async () => ({})) }
  documents['Actor.investigator'] = actor
  const message = { id: 'message', rolls: [], flags: { CoC7: { load: { ...load, hasInsanity: true, temporaryInsane: true, intRolled: true } } } }
  // The click saves the card without waiting for it, so the card is kept and read once the click is done
  let saved
  const update = mock.method(CoC7SanCheckCard.prototype, 'updateMessage', function () {
    saved = this
  })
  const roll = globalThis.Roll
  globalThis.Roll = class {
    /**
     * A d10 that always rolls 6
     * @returns {Promise<object>} the roll, its total 6
     */
    async roll () {
      return { total: 6 }
    }
  }
  try {
    await CoC7SanCheckCard._onClickEvent({ currentTarget: { dataset: { action: 'enterBoutOfMadnessRealTime' } } }, message)
  } finally {
    globalThis.Roll = roll
    update.mock.restore()
  }
  return { load: (await saved.getChatData()).flags.CoC7.load, actor, rolls: message.rolls }
}

// The bout's length decides the investigator's fate, so its player rolls it; an NPC's is the Keeper's die (diary decision 2026-12-10: players roll their own investigator's dice)
test('the Keeper\'s choice of a real-time bout for a player\'s investigator rolls nothing and leaves the length to the player', async () => {
  const { load, actor, rolls } = await keeperChoosesBout(true)
  assert.equal(load.boutRealTime, true)
  assert.equal(load.boutOfMadnessResolved, false)
  assert.equal(load.boutDuration, 0)
  assert.equal(actor.enterBoutOfMadness.mock.callCount(), 0)
  assert.equal(rolls.length, 0)
})

test('the Keeper\'s choice of a real-time bout for an NPC rolls its length at once, on the card', async () => {
  const { load, actor, rolls } = await keeperChoosesBout(false)
  assert.equal(load.boutOfMadnessResolved, true)
  assert.equal(load.boutDuration, 6)
  assert.deepEqual(actor.enterBoutOfMadness.mock.calls[0].arguments, [true, 6])
  assert.equal(rolls.length, 1)
})
