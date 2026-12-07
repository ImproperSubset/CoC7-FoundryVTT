// Live tests of game.CoC7.developLuck, CLAUDE.md's sentence on it: it applies actor.developLuck()'s gain to a rolled Luck check card's d100, at most once per card, and returns whether it did
// Entered below the control: developLuck is a helper the operator's modules call, with no control of its own, so each scenario calls it in a page as a module's script would
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, Luck 50, Firearms (Handgun) 60
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0. A Luck improvement rolls 1D10 where the d100 is over the Luck
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const results = await runScenarios([
  ['developLuck applies the gain to a Luck card once', async t => {
    const lucky = await t.spawn('Live Shooter', { name: 'Lucky', at: { x: 2, y: 2 } })
    const luck = () => game.actors.get(lucky.id).system.attribs.lck.value
    // The player rolls Luck from the sheet: 82 against 50, a failure
    await t.dice('Test Player 1', [[10, 8], [10, 2]])
    await t.clickSheet('Test Player 1', lucky, '.attr-luck .attribute-name.rollable', { shiftKey: true })
    const card = await t.newMessage(m => m.flags.CoC7?.load?.as === 'CoC7Check' && m.flags.CoC7.load.key === 'lck')
    await t.rolled('Test Player 1')
    // 82 is over 50, so the gain is 1D10: 4
    await t.dice('Test Player 1', [[10, 4]])
    const first = await t.inPage('Test Player 1', id => game.CoC7.developLuck(id), card.id)
    await t.rolled('Test Player 1')
    await t.waitFor(() => luck() !== 50)
    const afterFirst = luck()
    // Again from the Keeper's page, no die to draw: any die drawn throws
    await t.dice('Keeper', [])
    const second = await game.CoC7.developLuck(game.messages.get(card.id))
    await t.rolled('Keeper')
    return { first, afterFirst, second, afterSecond: luck(), applied: game.messages.get(card.id).flags.CoC7.load.appliedDevelopment }
  }],
  ['two developLuck calls at once on one client apply it once', async t => {
    const lucky = await t.spawn('Live Shooter', { name: 'Lucky', at: { x: 2, y: 2 } })
    const luck = () => game.actors.get(lucky.id).system.attribs.lck.value
    // 95 against 50, a failure
    await t.dice('Test Player 1', [[10, 9], [10, 5]])
    await t.clickSheet('Test Player 1', lucky, '.attr-luck .attribute-name.rollable', { shiftKey: true })
    const card = await t.newMessage(m => m.flags.CoC7?.load?.as === 'CoC7Check' && m.flags.CoC7.load.key === 'lck')
    await t.rolled('Test Player 1')
    // One gain of 1D10: 7
    await t.dice('Test Player 1', [[10, 7]])
    const both = await t.inPage('Test Player 1', id => Promise.all([game.CoC7.developLuck(id), game.CoC7.developLuck(id)]), card.id)
    await t.rolled('Test Player 1')
    await t.waitFor(() => luck() !== 50)
    return { both, luck: luck() }
  }],
  ['developLuck refuses a card that is not a Luck check', async t => {
    const lucky = await t.spawn('Live Shooter', { name: 'Lucky', at: { x: 2, y: 2 } })
    const skill = game.actors.get(lucky.id).items.find(i => i.name === 'Firearms (Handgun)')
    // A Firearms (Handgun) check, 82 against 60, a failure
    await t.dice('Test Player 1', [[10, 8], [10, 2]])
    await t.clickSheet('Test Player 1', lucky, '.item[data-item-uuid="' + skill.uuid + '"] .skill-name.rollable:not(.combat)', { shiftKey: true })
    const card = await t.newMessage(m => m.flags.CoC7?.load?.as === 'CoC7Check')
    await t.rolled('Test Player 1')
    // No die to draw: any die drawn throws
    await t.dice('Test Player 1', [])
    const returned = await t.inPage('Test Player 1', id => game.CoC7.developLuck(id), card.id)
    await t.rolled('Test Player 1')
    return { key: card.flags.CoC7.load.key === 'lck', returned, luck: game.actors.get(lucky.id).system.attribs.lck.value }
  }]
], { players: ['Test Player 1'] })

test('developLuck applies the gain to a Luck card once', () => {
  const v = scenarioValue(results['developLuck applies the gain to a Luck card once'])
  assert.equal(v.first, true)
  // 50 + 4
  assert.equal(v.afterFirst, 54)
  assert.equal(v.second, false)
  assert.equal(v.afterSecond, 54)
  assert.equal(v.applied, true)
})

test('two developLuck calls at once on one client apply it once', () => {
  const v = scenarioValue(results['two developLuck calls at once on one client apply it once'])
  assert.deepEqual([...v.both].sort(), [false, true])
  // 50 + 7, once
  assert.equal(v.luck, 57)
})

test('developLuck refuses a card that is not a Luck check', () => {
  const v = scenarioValue(results['developLuck refuses a card that is not a Luck check'])
  assert.equal(v.key, false)
  assert.equal(v.returned, false)
  assert.equal(v.luck, 50)
})
