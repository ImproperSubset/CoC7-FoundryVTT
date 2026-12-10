// Live tests of the Burn rules for no Keeper connected, in .hh/docs/flame-pistol.md's section "The Burn rule": in "A hit rolls the target's Luck", with no Keeper connected there is no roll; in "When it burns", with no Gamemaster connected nothing burns; and "No Keeper, no fire". Each scenario is set up in a Keeper's call, played in a call with Test Player 1 and no Keeper, and read in a Keeper's call
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, Luck 50, HP 12; Live Target, an NPC, HP 12, Luck 40. The hh-items Flame Pistol: 1D10, Burn
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0. A Luck roll of 82 is [10, 8], [10, 2]
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runNoKeeperScenarios, scenarioValue } from './lib/scenarios.js'

// The notification requestKeeperAction shows where no Keeper is connected, by its key, as the system passes it to ui.notifications
const NO_KEEPER = 'Test Player 1: CoC7.ErrorMissingKeeperUser'

const results = await runNoKeeperScenarios([
  ['with no Keeper connected a hit on a target the player does not own rolls no Luck', {
    setup: async t => {
      const { shooter, target, pistol } = await t.range({ names: { shooter: 'Shooter A', target: 'Target A' }, row: 2 })
      return { shooterId: shooter.id, pistolId: pistol.id, targetId: target.id, targetUuid: target.uuid }
    },
    // Entered below the control: with no Keeper connected no player can deal a hit, the ranged card's Inflict pain button being the Keeper's, so the player's page asks for the NPC's Luck for Burn through requestBurnLuck, the call Burn makes for each hit
    play: async (t, { shooterId, pistolId, targetUuid }) => {
      const returned = await t.inPage('Test Player 1', async ({ shooterId, pistolId, targetUuid }) => game.CoC7.requestBurnLuck({ actor: await fromUuid(targetUuid), weapon: game.actors.get(shooterId).items.get(pistolId), amount: 1 }), { shooterId, pistolId, targetUuid })
      return { returned, luckCards: game.messages.filter(m => m.flags.CoC7?.load?.callbackContext === 'burn-1-' + targetUuid).length }
    },
    check: async (t, { targetId, targetUuid }) => ({
      luckCards: game.messages.filter(m => m.flags.CoC7?.load?.callbackContext === 'burn-1-' + targetUuid).length,
      fires: t.fires({ id: targetId }).length
    })
  }],
  ['with no Gamemaster connected nothing burns at a turn start', {
    // Two investigators of Test Player 1, the second burning at 2, in a combat on the first one's turn
    setup: async t => {
      const runner = await t.spawn('Live Shooter', { name: 'Runner', at: { x: 2, y: 6 } })
      const burner = await t.spawn('Live Shooter', { name: 'Burner', at: { x: 7, y: 6 } })
      await game.CoC7.setAlight(game.actors.get(burner.id), 2)
      const combat = await t.combat([runner, burner])
      await combat.activate()
      await combat.startCombat()
      return { combatId: combat.id, burnerId: burner.id, before: { round: combat.round, turn: combat.turn, combatant: combat.combatant?.actor?.name } }
    },
    // The player opens the combat tracker and ends the runner's turn, so the burner's starts
    play: async (t, { combatId }) => {
      await t.click('Test Player 1', '#sidebar button[data-action="tab"][data-tab="combat"]')
      await t.click('Test Player 1', '#combat button.combat-control-lg[data-action="nextTurn"]')
      await t.waitFor(() => game.combats.get(combatId).turn === 1)
      return { round: game.combats.get(combatId).round, combatant: game.combats.get(combatId).combatant?.actor?.name }
    },
    check: async (t, { burnerId }) => ({
      hp: game.actors.get(burnerId).system.attribs.hp.value,
      burns: t.fires({ id: burnerId }).map(f => f.burn)
    })
  }],
  ['no Keeper, no fire where the roller does not own the weapon', {
    // The NPC's own Flame Pistol, which Test Player 1 does not own
    setup: async t => {
      const { shooter, target } = await t.range({ names: { shooter: 'Shooter C', target: 'Target C' }, row: 10 })
      const npcPistol = await t.giveFromPack(game.actors.get(target.id), 'CoC7.hh-items', 'hhFlamePistol001')
      return { shooterId: shooter.id, shooterUuid: shooter.uuid, pistolUuid: npcPistol.uuid }
    },
    // Entered below the control, as a weapon script calls it: the player rolls its own shooter's Luck with the NPC's pistol as the callback, 82 against 50, a failure
    play: async (t, { shooterId, shooterUuid, pistolUuid }) => {
      await t.dice('Test Player 1', [[10, 8], [10, 2]])
      const returned = await t.inPage('Test Player 1', async ({ shooterId, pistolUuid }) => game.CoC7.requestBurnLuck({ actor: game.actors.get(shooterId), weapon: await fromUuid(pistolUuid), amount: 2 }), { shooterId, pistolUuid })
      const card = await t.waitFor(() => game.messages.find(m => m.flags.CoC7?.load?.callbackContext === 'burn-2-' + shooterUuid))
      // The player's own investigator's Luck waits for the player's Roll (diary decision 2026-12-10: Burn's Luck on a player's investigator held for the player's Roll)
      await t.clickCard('Test Player 1', card.id, 'button[data-action="rollCheckCard"]')
      // The callback has run once it has asked for the Keeper and found none
      await t.inPage('Test Player 1', () => globalThis.liveTest.waitFor(() => globalThis.liveTest.notes.some(n => n.message === 'CoC7.ErrorMissingKeeperUser')))
      await t.rolled('Test Player 1')
      return { returned, author: card.author.name }
    },
    check: async (t, { shooterId }) => ({
      fires: t.fires({ id: shooterId }).length,
      burnResults: game.actors.get(shooterId).getFlag('CoC7', 'burnResults') ?? null
    })
  }]
], { players: ['Test Player 1'] })

test('with no Keeper connected a hit on a target the player does not own rolls no Luck', () => {
  const v = scenarioValue(results['with no Keeper connected a hit on a target the player does not own rolls no Luck'], { errors: [NO_KEEPER] })
  assert.equal(v.activeGM, null)
  assert.equal(v.play.returned, false)
  assert.equal(v.play.luckCards, 0)
  assert.equal(v.check.luckCards, 0)
  assert.equal(v.check.fires, 0)
})

test('with no Gamemaster connected nothing burns at a turn start', () => {
  const v = scenarioValue(results['with no Gamemaster connected nothing burns at a turn start'])
  assert.equal(v.activeGM, null)
  assert.deepEqual(v.setup.before, { round: 1, turn: 0, combatant: 'Runner' })
  assert.deepEqual(v.play, { round: 1, combatant: 'Burner' })
  // Still 12: the burner's turn started and the burn of 2 was not dealt
  assert.equal(v.check.hp, 12)
  assert.deepEqual(v.check.burns, [{ amount: 2, burns: 0, messageId: null, combatId: null, round: null }])
})

test('no Keeper, no fire where the roller does not own the weapon', () => {
  const v = scenarioValue(results['no Keeper, no fire where the roller does not own the weapon'], { errors: [NO_KEEPER] })
  assert.equal(v.activeGM, null)
  // The player's own investigator, so the player's page rolls
  assert.deepEqual(v.play, { returned: true, author: 'Test Player 1' })
  assert.equal(v.check.fires, 0)
  assert.equal(v.check.burnResults, null)
})
