// Live test of the Keeper's hold with no Keeper connected, the diary's decision of 2026-12-07 "a held combat card with no Keeper connected": with the hold setting on, a held card stays held and the players' rolls stay disabled, since only the Keeper releases it. Set up in a Keeper's call, played in a call with Test Player 1 and no Keeper, and read in a Keeper's call
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, Fighting (Brawl) 50; Live Target, an NPC
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runNoKeeperScenarios, scenarioValue } from './lib/scenarios.js'

const results = await runNoKeeperScenarios([
  // Source: the fork's own rule: diary decision 2026-12-07 "a held combat card with no Keeper connected"
  ['with no Keeper connected a held card stays held and the player roll stays disabled', {
    setup: async t => {
      await t.setting('holdCombatCards', true)
      const { attacker, target, club } = await t.ring({ names: { attacker: 'Held Brawler', target: 'Held Victim' } })
      return { attacker: { id: attacker.id, uuid: attacker.uuid }, target: { id: target.id }, club: { id: club.id, uuid: club.uuid } }
    },
    // The player opens the attack, and finds its roll disabled and no Release to press
    play: async (t, { attacker, target, club }) => {
      const card = await t.openAttack({ page: 'Test Player 1', attacker, weapon: club, targets: [target] })
      const controls = await t.controls('Test Player 1', card.id, { roll: 'button[data-action="attackerRoll"]', release: '[data-action="releaseHold"]' })
      return { cardId: card.id, isHeld: card.flags.CoC7.load.isHeld, controls }
    },
    // The card as it was left: still held, its roll not made
    check: async (t, { club }) => {
      const load = game.messages.find(m => m.flags.CoC7?.load?.as === 'CoC7ChatCombatMelee' && m.flags.CoC7.load.itemUuid === club.uuid).flags.CoC7.load
      return { isHeld: load.isHeld, rolled: load.dicePool.rolledDice[0]?.rolled ?? false }
    }
  }]
], { players: ['Test Player 1'] })

test('with no Keeper connected a held card stays held and the player roll stays disabled', () => {
  const v = scenarioValue(results['with no Keeper connected a held card stays held and the player roll stays disabled'])
  assert.equal(v.activeGM, null)
  assert.equal(v.play.isHeld, true)
  assert.deepEqual(v.play.controls, { roll: 'disabled', release: 'none' })
  assert.deepEqual(v.check, { isHeld: true, rolled: false })
})
