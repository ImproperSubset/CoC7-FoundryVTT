import { settings } from './foundry-stubs.js'
// The spell cost picker a prepared weapon reads, set up before the combat cards set up their chat messages
import { setRolls } from './actor-costs.js'
import { attacker, costlyWeapon, countRolls, rollRanged, savedShot } from './attack-rolls.js'
import { savedRangedMessage } from './combat-cards.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7ChatCombatRanged from '../coc7/apps/chat-combat-ranged.js'
import CoC7DicePool from '../coc7/apps/dice-pool.js'

settings.messageMode = 'publicroll' // cspell:disable-line
settings.pulpRuleProne = false
settings.xpEnabled = false
game.user = { id: 'user', isGM: false }
game.modules = { get: () => undefined }

/**
 * A ranged weapon with no attack cost, its burst 3 rounds, holding the rounds given
 * @param {object} options
 * @param {boolean} options.noAmmo the weapon's No ammunition property
 * @param {integer} options.ammo rounds loaded
 * @returns {Document}
 */
function gun ({ noAmmo = true, ammo = 0 } = {}) {
  return costlyWeapon({ costs: {}, system: { ammo, properties: { auto: true, rngd: true, noAmmo } } })
}

/**
 * Count the rolls, and make every d100 a regular success that is not rolled for development
 * @param {object} t
 * @param {Document} item
 * @returns {object} countRolls of the test
 */
function succeed (t, item) {
  attacker()
  t.mock.getter(CoC7DicePool.prototype, 'isSuccess', () => true)
  t.mock.getter(CoC7DicePool.prototype, 'successLevel', () => CoC7DicePool.successLevel.regular)
  t.mock.getter(CoC7DicePool.prototype, 'isRolledSuccess', () => false)
  return countRolls(t, item)
}

/**
 * The shots a card saves, each its rounds fired and transit rounds
 * @param {object} card
 * @returns {Promise<Array>}
 */
async function savedShots (card) {
  return (await card.getChatData()).flags.CoC7.load.shots.map(shot => [shot.bulletsShot, shot.transitBullets])
}

/**
 * Roll the damage of a rolled card, returning the total of each target's damage
 * @param {object} card
 * @returns {Promise<Array>}
 */
async function rolledDamage (card) {
  card.message.rolls = []
  await card.rollDamage()
  return (await card.getChatData()).flags.CoC7.load.damage.map(damage => damage.parts.reduce((c, part) => c + part.total, 0))
}

test('a single shot with no rounds is a hit with 1 round counted, deals its damage and spends no round', async (t) => {
  setRolls({ '1D10': 7 })
  const rolls = succeed(t, gun())
  const card = await rollRanged(t)
  assert.deepEqual(await savedShots(card), [[1, 0]])
  assert.equal(rolls.ammunition.mock.callCount(), 0)
  // One hit for one round, its 1D10 rolled as 7
  assert.deepEqual(await rolledDamage(card), [7])
})

test('a burst of 3 with no rounds counts 3 rounds and spends none', async (t) => {
  setRolls({ '1D10': 7 })
  const rolls = succeed(t, gun())
  const card = await rollRanged(t, { burst: true })
  assert.deepEqual(await savedShots(card), [[3, 0]])
  assert.equal(rolls.ammunition.mock.callCount(), 0)
  // A burst of 3 hits with floor(3 / 2) = 1 roll of the damage
  assert.deepEqual(await rolledDamage(card), [7])
})

test('a full-auto volley of 5 with no rounds is not cut short', async (t) => {
  attacker()
  gun()
  t.mock.method(CoC7ChatCombatRanged.prototype, 'getTemplateData', async () => ({
    targets: [{ active: true, damage: '1D10', difficulty: 1, extremeRange: false, finalPoolModifier: 0, name: 'Target', uuid: 'Actor.target' }]
  }))
  const card = await CoC7ChatCombatRanged.loadFromMessage(savedRangedMessage({ fullAuto: true, singleShot: false, volleySize: 5, volleyMax: 10 }))
  await card.addShotAtCurrentTarget()
  assert.deepEqual(await savedShots(card), [[5, 0]])
})

test('a full-auto volley of a weapon holding 6 rounds spends none', async (t) => {
  const rolls = succeed(t, gun({ ammo: 6 }))
  await rollRanged(t, { fullAuto: true, singleShot: false, shots: [savedShot(5)], totalBulletsFired: 5 })
  assert.equal(rolls.ammunition.mock.callCount(), 0)
})

test('a single shot of a weapon holding 6 rounds spends none', async (t) => {
  const rolls = succeed(t, gun({ ammo: 6 }))
  await rollRanged(t)
  assert.equal(rolls.ammunition.mock.callCount(), 0)
})

test('without the property a single shot with no rounds counts no round and is no hit', async (t) => {
  setRolls({ '1D10': 7 })
  const rolls = succeed(t, gun({ noAmmo: false }))
  const card = await rollRanged(t)
  assert.deepEqual(await savedShots(card), [[0, 0]])
  assert.deepEqual(rolls.ammunition.mock.calls.map(call => call.arguments[0]), [0])
  assert.deepEqual(await rolledDamage(card), [])
})

test('without the property a single shot of a weapon holding 6 rounds spends 1', async (t) => {
  const rolls = succeed(t, gun({ noAmmo: false, ammo: 6 }))
  await rollRanged(t)
  assert.deepEqual(rolls.ammunition.mock.calls.map(call => call.arguments[0]), [1])
})
