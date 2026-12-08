// Live tests of no Push on a failed Luck check, read from test/luck-push.test.js and the diary decision 2026-11-16 "where a Luck check's Push is withheld": a failed Luck check's card offers no Push, where a failed characteristic check's does
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, STR 70, Luck 50
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const results = await runScenarios([
  // Source: Keeper Rulebook v1.9, p. 85, "Pushing the Roll": only skill and characteristic rolls can be pushed, not Luck, Sanity or combat rolls
  ['a failed Luck check offers no Push, and a failed STR check offers it', async t => {
    const lucky = await t.spawn('Live Shooter', { name: 'Lucky', at: { x: 2, y: 2 } })
    // The player rolls Luck from the sheet, 82 against 50, and STR, 82 against 70: both fail
    const luck = await t.rollFromSheet('Test Player 1', lucky, '.attr-luck .attribute-name.rollable', [[10, 8], [10, 2]])
    const str = await t.rollFromSheet('Test Player 1', lucky, '.attribute[data-characteristic="str"] .characteristic-name.rollable', [[10, 8], [10, 2]])
    const push = {}
    for (const [name, card] of [['luck', luck], ['str', str]]) {
      await t.expandRoll('Test Player 1', card.id)
      push[name] = (await t.controls('Test Player 1', card.id, { push: 'button[data-action="push"]' })).push
    }
    return { push, keys: [luck.flags.CoC7.load.key, str.flags.CoC7.load.key] }
  }]
], { players: ['Test Player 1'] })

test('a failed Luck check offers no Push, and a failed STR check offers it', () => {
  const v = scenarioValue(results['a failed Luck check offers no Push, and a failed STR check offers it'])
  assert.deepEqual(v.keys, ['lck', 'str'])
  assert.deepEqual(v.push, { luck: 'none', str: 'open' })
})
