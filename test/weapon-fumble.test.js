import { settings } from './foundry-stubs.js'
// The spell cost picker a prepared weapon reads, set up before the combat cards set up their chat messages
import { setRolls } from './actor-costs.js'
import { attacker, clickRoll, costlyWeapon, countRolls, rollRanged, savedShot } from './attack-rolls.js'
import { savedMeleeMessage } from './combat-cards.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7ChatCombatMelee from '../coc7/apps/chat-combat-melee.js'
import CoC7DicePool from '../coc7/apps/dice-pool.js'

settings.messageMode = 'publicroll' // cspell:disable-line
settings.pulpRuleProne = false
settings.xpEnabled = false
game.user = { id: 'user', isGM: false }
game.modules = { get: () => undefined }

/**
 * Calls made to Effect Macro's callMacro and to Hooks.callAll, in order, each noting when the card was saved
 */
const calls = []

Hooks.callAll = (...args) => {
  calls.push(args)
}

globalThis.effectmacro = {
  id: 'effectmacro',
  utils: {
    callMacro: async (effect, type, context) => {
      calls.push({ effect: effect.name, type, context })
    },
    hasMacro: (effect, type) => !!effect.flags?.effectmacro?.[type]?.script
  }
}

/**
 * A weapon with no attack cost carrying an enabled effect whose script Effect Macro calls from outside, and an attacker for it
 * @param {boolean} rngd
 * @returns {object} { actor, weapon }
 */
function armed (rngd) {
  setRolls({})
  calls.length = 0
  const actor = attacker()
  attacker({}, 'Actor.target')
  const weapon = costlyWeapon({ rngd, costs: {} })
  weapon.effects.push({ name: 'Explodes', active: true, flags: { effectmacro: { never: { script: 'explode()' } } } })
  return { actor, weapon }
}

/**
 * Make every d100 rolled fumble, malfunction, both or neither, without rolling dice
 * @param {object} t test context
 * @param {object} options
 * @param {boolean} options.isFumble
 * @param {boolean} options.isMalfunction
 */
function rollsAre (t, { isFumble, isMalfunction = false }) {
  t.mock.getter(CoC7DicePool.prototype, 'isFumble', () => isFumble)
  t.mock.getter(CoC7DicePool.prototype, 'isMalfunction', () => isMalfunction)
}

/**
 * Note in calls that the card was saved
 */
function noteSave () {
  calls.push('card saved')
}

/**
 * The calls a fumble with the weapon makes: its script, then the hook
 * @param {object} actor
 * @param {object} weapon
 * @returns {Array}
 */
function fumbleCalls (actor, weapon) {
  const context = { event: 'fumble', attacker: actor, weapon }
  return [
    'card saved',
    { effect: 'Explodes', type: 'never', context },
    ['weaponFumbleCoC7', context]
  ]
}

/**
 * Click a melee card's attacker roll with the weapon
 * @param {object} t test context
 * @returns {Promise<object|undefined>}
 */
async function rollMelee (t) {
  return await clickRoll(t, CoC7ChatCombatMelee, savedMeleeMessage({ finalPoolModifier: 0, itemUuid: 'Item.weapon' }), { action: 'attackerRoll', skill: 'skill' }, 1, noteSave)
}

test('a melee attack that fumbles runs the weapon\'s fumble script once the card is saved, then announces the fumble', async (t) => {
  const { actor, weapon } = armed(false)
  countRolls(t, weapon)
  rollsAre(t, { isFumble: true })
  await rollMelee(t)
  assert.deepEqual(calls, fumbleCalls(actor, weapon))
})

test('a melee attack that does not fumble announces nothing', async (t) => {
  const { weapon } = armed(false)
  countRolls(t, weapon)
  rollsAre(t, { isFumble: false })
  await rollMelee(t)
  assert.deepEqual(calls, ['card saved'])
})

test('a defender\'s roll that fumbles is no attack and announces nothing', async (t) => {
  const { weapon } = armed(false)
  countRolls(t, weapon)
  rollsAre(t, { isFumble: true })
  await clickRoll(t, CoC7ChatCombatMelee, savedMeleeMessage({ finalPoolModifier: 0, itemUuid: 'Item.weapon', participant: 1 }), { action: 'targetRoll', skillId: 'skill' }, 1, noteSave)
  assert.deepEqual(calls, ['card saved'])
})

test('a single shot that fumbles runs the fumble script and announces the fumble', async (t) => {
  const { actor, weapon } = armed(true)
  countRolls(t, weapon)
  rollsAre(t, { isFumble: true })
  await rollRanged(t, {}, 1, noteSave)
  assert.deepEqual(calls, fumbleCalls(actor, weapon))
})

test('three shots that all fumble announce one fumble for the card', async (t) => {
  const { actor, weapon } = armed(true)
  countRolls(t, weapon)
  rollsAre(t, { isFumble: true })
  await rollRanged(t, { multipleShots: true, singleShot: false, shots: [savedShot(), savedShot(), savedShot()], totalBulletsFired: 3 }, 1, noteSave)
  assert.deepEqual(calls, fumbleCalls(actor, weapon))
})

test('a malfunction that is not a fumble announces nothing', async (t) => {
  const { weapon } = armed(true)
  countRolls(t, weapon)
  rollsAre(t, { isFumble: false, isMalfunction: true })
  await rollRanged(t, {}, 1, noteSave)
  assert.deepEqual(calls, ['card saved'])
})

test('a roll that is both a fumble and a malfunction announces the fumble', async (t) => {
  const { actor, weapon } = armed(true)
  countRolls(t, weapon)
  rollsAre(t, { isFumble: true, isMalfunction: true })
  await rollRanged(t, {}, 1, noteSave)
  assert.deepEqual(calls, fumbleCalls(actor, weapon))
})

test('a shot that hits announces no fumble', async (t) => {
  const { weapon } = armed(true)
  countRolls(t, weapon)
  rollsAre(t, { isFumble: false })
  await rollRanged(t, {}, 1, noteSave)
  assert.deepEqual(calls, ['card saved'])
})
