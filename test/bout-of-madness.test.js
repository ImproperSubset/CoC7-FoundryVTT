import './foundry-stubs.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FOLDER_ID } from '../coc7/constants.js'
import CoC7BoutOfMadness from '../coc7/apps/bout-of-madness.js'

// The bout counted down in combat says the rounds left once a combat round, so a turn started again in the same round, by a step back and forward or a change of order, whispers nothing a second time (diary decision 2026-12-10: the bout's rounds told once a combat round)
game.users = [{ id: 'keeper', isGM: true }, { id: 'player', isGM: false }]
const whispers = []
globalThis.ChatMessage = {
  getSpeaker: ({ actor }) => ({ actor: actor.id }),
  create: async data => whispers.push(data.content)
}

/**
 * An investigator in a real-time bout whose effect has the given rounds left at each round, counted from round 1
 * @param {int} rounds the bout's length
 * @returns {object}
 */
function investigatorInBout (rounds) {
  const flags = { realTime: true }
  const effect = {
    statuses: new Set(['tempoInsane']),
    duration: {},
    getFlag: (scope, key) => (scope === FOLDER_ID ? flags[key] : undefined),
    setFlag: async (scope, key, value) => {
      flags[key] = value
    },
    updateDuration (context) {
      this.duration.remaining = rounds - context.round + 1
    }
  }
  return {
    id: 'investigator',
    effects: [effect],
    testUserPermission: user => user.id === 'player',
    conditionsUnset: async () => {}
  }
}

test('a bout\'s rounds left are whispered once a combat round, whatever turns start again in it', async () => {
  whispers.length = 0
  const actor = investigatorInBout(3)
  const combat = { id: 'combat' }
  const combatant = { actor }
  await CoC7BoutOfMadness.startTurn(combat, combatant, { round: 1, turn: 1 })
  // the Keeper steps back and forward, the same turn starting again in round 1
  await CoC7BoutOfMadness.startTurn(combat, combatant, { round: 1, turn: 1 })
  await CoC7BoutOfMadness.startTurn(combat, combatant, { round: 2, turn: 1 })
  // 3 rounds: 3 left in round 1, 2 in round 2
  assert.deepEqual(whispers, ['CoC7.BoutRoundsLeft', 'CoC7.BoutRoundsLeft'])
})
