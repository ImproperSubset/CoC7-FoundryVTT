// Live tests of a world without Effect Macro, CLAUDE.md's "Without Effect Macro no script runs and the hooks still fire": the module is switched off, the scenarios run in a call whose pages load without it, and it is switched on again whatever failed. Run last, as it changes the world's modules
// Base numbers, from test-live/fixtures: Live Shooter, Firearms (Handgun) 60, Luck 50, MP 10, HP 12; Live Target, an NPC, HP 12, Luck 40
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0, then any penalty die's tens
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fvttJs } from './lib/fvtt.js'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

/**
 * Set the world's modules, which a page loads at its next login
 * @param {object} modules
 * @returns {Promise<object>}
 */
function setModules (modules) {
  return fvttJs('await game.settings.set(\'core\', \'moduleConfiguration\', ' + JSON.stringify(modules) + '); return game.settings.get(\'core\', \'moduleConfiguration\')')
}

let results
let restored
try {
  await setModules({})
  results = await runScenarios([
    ['a fumble runs no script and the fumble hook still fires', async t => {
      const { shooter, target, pistol } = await t.range()
      const loaded = await Promise.all(['Keeper', ...t.players].map(page => t.inPage(page, () => game.modules.get('effectmacro')?.active ?? false)))
      await t.inPage('Test Player 1', () => {
        globalThis.liveHooks = []
        globalThis.liveHookId = Hooks.on('weaponFumbleCoC7', context => globalThis.liveHooks.push({ event: context.event, attacker: context.attacker?.name, weapon: context.weapon?.name }))
      })
      try {
        // The attack 100 (tens 00, units 0, penalty tens 00), a fumble, rolled in the player's page; no explosion draws a die
        await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: pistol, targets: [target], attackDice: [[10, 10], [10, 10], [10, 10]], holdDice: true })
        const hooks = await t.inPage('Test Player 1', () => globalThis.liveTest.waitFor(() => (globalThis.liveHooks.length ? globalThis.liveHooks : null)))
        await t.rolled('Test Player 1')
        return {
          loaded,
          hooks,
          hp: game.actors.get(shooter.id).system.attribs.hp.value,
          explosions: t.newMessages(m => m.flavor === 'Flame Pistol explodes').length,
          luckCards: t.luckCards().length
        }
      } finally {
        await t.inPage('Test Player 1', () => Hooks.off('weaponFumbleCoC7', globalThis.liveHookId))
      }
    }],
    ['a hit runs no script, the hit hook still fires and Burn still rolls', async t => {
      const { shooter, target, pistol } = await t.range()
      globalThis.liveHooks = []
      const hookId = Hooks.on('weaponHitCoC7', context => globalThis.liveHooks.push({ event: context.event, attacker: context.attacker?.name, target: context.target?.name, damage: context.damage, isCritical: context.isCritical }))
      try {
        // 35, a hit; damage 4; the NPC's Luck 82 against 40, a failure, rolled by the Keeper's client, which deals the hit
        await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: pistol, targets: [target], attackDice: [[10, 3], [10, 5], [10, 2]], damageDice: [[10, 4]], keeperDice: [[10, 8], [10, 2]] })
        const fires = await t.waitFor(() => (t.fires(target).length ? t.fires(target) : null))
        await t.rolled('Keeper')
        return { hooks: globalThis.liveHooks, seen: globalThis.liveTestSeen ?? null, fires: fires.map(f => f.burn.amount), hp: game.actors.get(target.id).system.attribs.hp.value }
      } finally {
        Hooks.off('weaponHitCoC7', hookId)
      }
    }]
  ], { players: ['Test Player 1'] })
} finally {
  await setModules({ effectmacro: true })
  restored = await fvttJs('return game.modules.get(\'effectmacro\')?.active ?? false')
}

test('Effect Macro is on again when the file ends', () => {
  assert.equal(restored, true)
})

test('a fumble runs no script and the fumble hook still fires', () => {
  const v = scenarioValue(results['a fumble runs no script and the fumble hook still fires'])
  assert.deepEqual(v.loaded, [false, false])
  assert.deepEqual(v.hooks, [{ event: 'fumble', attacker: 'Shooter', weapon: 'Flame Pistol' }])
  assert.equal(v.hp, 12)
  assert.equal(v.explosions, 0)
  assert.equal(v.luckCards, 0)
})

test('a hit runs no script, the hit hook still fires and Burn still rolls', () => {
  const v = scenarioValue(results['a hit runs no script, the hit hook still fires and Burn still rolls'])
  assert.deepEqual(v.hooks, [{ event: 'hit', attacker: 'Shooter', target: 'Target', damage: 4, isCritical: false }])
  // The range's recorder script on the pistol never ran
  assert.equal(v.seen, null)
  assert.deepEqual(v.fires, [1])
  assert.equal(v.hp, 8)
})
