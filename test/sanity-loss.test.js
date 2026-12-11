import { settings } from './foundry-stubs.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7SanCheckCard from '../coc7/apps/san-check-card.js'
import { investigator } from './investigators.js'

// Keeper Rulebook v1.9, chapter 8, pp. 155-158: the INT roll at 5 or more lost from a single source, indefinite insanity at a fifth of Sanity lost in one day, and a bout on any loss while in underlying insanity, run by the one Sanity loss function for every loss taken and every Sanity cost (diary decision 2026-12-10: one Sanity loss function)
settings.pulpRuleLuckHalfSanityLoss = false
game.combats = []
game.combat = null

/**
 * Lose Sanity as the given caller does, the card it would post recorded rather than made
 * @param {object} t test context
 * @param {object} actor
 * @param {integer} amount
 * @param {object} options loseSanity's options
 * @returns {Promise<object>} { found, posted } what loseSanity found and the cards it posted
 */
async function lose (t, actor, amount, options = {}) {
  const posted = t.mock.method(CoC7SanCheckCard, 'createAfterLoss', async () => {})
  const found = await actor.loseSanity(amount, options)
  return { found, posted: posted.mock.calls.map(call => call.arguments[1]) }
}

// p. 156: indefinite insanity at a fifth of current Sanity lost in one day; an investigator never rested has a stored limit of 0, raised before the day's first loss to a fifth of the Sanity it starts from (diary decision 2026-12-10: the daily limit set at the first loss)
test('an investigator never rested, Sanity 45, loses 3 with no insanity, its day\'s limit raised to 9', async (t) => {
  const actor = investigator([], { san: { value: 45, dailyLimit: 0 } })
  const { found, posted } = await lose(t, actor, 3)
  assert.equal(actor.system.attribs.san.dailyLimit, 9)
  // 45 - 3
  assert.equal(actor.system.attribs.san.value, 42)
  assert.deepEqual(found, { value: 42, taken: 3, permanent: false, indefinite: false, bout: false, intRoll: false })
  assert.deepEqual(actor.conditions, [])
  assert.deepEqual(posted, [])
})

// p. 156: one-fifth (or more) of current Sanity; a fifth of 47 is 9.4, so a loss of 9 is below it and 10 reaches it (diary decision 2026-12-10: the daily limit a fifth rounded up)
test('an investigator never rested, Sanity 47, loses 9 with no insanity, its day\'s limit raised to 10, and 1 more is indefinite insanity', async (t) => {
  const actor = investigator([], { san: { value: 47, dailyLimit: 0 } })
  const below = await lose(t, actor, 9)
  assert.equal(actor.system.attribs.san.dailyLimit, 10)
  assert.equal(below.found.indefinite, false)
  assert.deepEqual(actor.conditions, [])
  const reaching = await lose(t, actor, 1)
  assert.equal(reaching.found.indefinite, true)
  assert.deepEqual(actor.conditions, ['indefInsane'])
})

test('a rest stores a fifth of Sanity rounded up, 10 for 47', async () => {
  const actor = investigator([], { san: { value: 47, dailyLoss: 4, dailyLimit: 0 } })
  await actor.resetDailySanity()
  assert.equal(actor.system.attribs.san.dailyLimit, 10)
  assert.equal(actor.system.attribs.san.dailyLoss, 0)
})

test('the day\'s limit is not raised once something is lost today', async (t) => {
  const actor = investigator([], { san: { value: 45, dailyLoss: 3, dailyLimit: 0 } })
  const { found } = await lose(t, actor, 1)
  assert.equal(actor.system.attribs.san.dailyLimit, 0)
  // 3 + 1 lost today, over the stored 0
  assert.equal(found.indefinite, true)
})

test('the day\'s loss reaching its limit, 6 and 3 of a limit of 9, is indefinite insanity: the Insanity status and a bout, no INT roll', async (t) => {
  const actor = investigator([], { san: { value: 39, dailyLoss: 6, dailyLimit: 9 } })
  const { found, posted } = await lose(t, actor, 3)
  assert.deepEqual(found, { value: 36, taken: 3, permanent: false, indefinite: true, bout: true, intRoll: false })
  assert.deepEqual(actor.conditions, ['indefInsane'])
  assert.deepEqual(posted, [found])
})

// p. 155: 5 or more from a single source asks the INT roll; the Bout of Madness status waits for a bout to begin
test('a loss of 6 asks the INT roll and sets no status', async (t) => {
  const actor = investigator([], { san: { value: 45, dailyLimit: 9 } })
  const { found, posted } = await lose(t, actor, 6)
  assert.equal(found.intRoll, true)
  assert.equal(found.bout, false)
  assert.deepEqual(actor.conditions, [])
  assert.deepEqual(posted, [found])
})

test('the Sanity check card\'s own loss posts no second card', async (t) => {
  const actor = investigator([], { san: { value: 45, dailyLimit: 9 } })
  const { found, posted } = await lose(t, actor, 6, { card: true })
  assert.equal(found.intRoll, true)
  assert.deepEqual(posted, [])
})

// p. 155: a spell's casting cost is a single source of Sanity loss like any other
test('a Sanity cost of 5, no loss taken, still asks the INT roll', async (t) => {
  const actor = investigator([], { san: { value: 45, dailyLimit: 9 } })
  const { found, posted } = await lose(t, actor, 5, { taken: false })
  assert.equal(found.intRoll, true)
  assert.deepEqual(posted, [found])
})

// p. 158: in underlying insanity any further loss, even a single point, brings another bout
test('an investigator holding Insanity goes into a bout on a loss of 1', async (t) => {
  const actor = investigator([], { san: { value: 36, dailyLimit: 9 }, conditions: ['indefInsane'] })
  const { found, posted } = await lose(t, actor, 1)
  assert.deepEqual(found, { value: 35, taken: 1, permanent: false, indefinite: false, bout: true, intRoll: false })
  assert.deepEqual(posted, [found])
})

// p. 158: the bout follows any further loss whatever an INT roll would show, so a loss of 5 or more asks none (diary decision 2026-12-11: an investigator already insane asked no INT roll)
test('an investigator holding Insanity goes into a bout on a loss of 6, with no INT roll', async (t) => {
  const actor = investigator([], { san: { value: 50, dailyLimit: 10 }, conditions: ['indefInsane'] })
  const { found, posted } = await lose(t, actor, 6)
  assert.deepEqual(found, { value: 44, taken: 6, permanent: false, indefinite: false, bout: true, intRoll: false })
  assert.deepEqual(posted, [found])
})

// p. 156: Sanity reduced to zero is permanent insanity
test('a loss to 0 is permanent insanity', async (t) => {
  const actor = investigator([], { san: { value: 3, dailyLimit: 0 } })
  const { found } = await lose(t, actor, 5)
  assert.equal(found.value, 0)
  assert.equal(found.permanent, true)
})

test('a Sanity value lowered from the sheet is a correction: no insanity, no status, and nothing counted in the day\'s loss', async () => {
  const actor = investigator([], { san: { value: 45, dailyLimit: 9 } })
  await actor.setSan(39)
  assert.equal(actor.system.attribs.san.value, 39)
  assert.equal(actor.system.attribs.san.dailyLoss, 0)
  assert.deepEqual(actor.conditions, [])
})

test('an investigator never rested whose Sanity was corrected from 50 to 45 still has its limit raised at its first loss', async (t) => {
  const actor = investigator([], { san: { value: 50, dailyLimit: 0 } })
  await actor.setSan(45)
  const { found } = await lose(t, actor, 1)
  assert.equal(actor.system.attribs.san.dailyLimit, 9)
  assert.equal(actor.system.attribs.san.dailyLoss, 1)
  assert.equal(found.indefinite, false)
})
