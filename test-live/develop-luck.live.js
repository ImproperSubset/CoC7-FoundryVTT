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
    const card = await t.rollFromSheet('Test Player 1', lucky, '.attr-luck .attribute-name.rollable', [[10, 8], [10, 2]])
    // 82 is over 50, so the gain is 1D10: 4
    const first = await t.developLuck('Test Player 1', card.id, [[10, 4]])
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
    const card = await t.rollFromSheet('Test Player 1', lucky, '.attr-luck .attribute-name.rollable', [[10, 9], [10, 5]])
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
    const card = await t.rollFromSheet('Test Player 1', lucky, '.item[data-item-uuid="' + skill.uuid + '"] .skill-name.rollable:not(.combat)', [[10, 8], [10, 2]])
    // No die to draw: any die drawn throws
    const returned = await t.developLuck('Test Player 1', card.id, [])
    return { key: card.flags.CoC7.load.key === 'lck', returned, luck: game.actors.get(lucky.id).system.attribs.lck.value }
  }],
  // Source: Pulp Cthulhu v1.7, p. 62, "Luck Recovery": a d100 above current Luck adds 2D10+10, one not above adds 1D10+5, and Luck may never exceed 99
  ['under the Pulp rule a Luck recovery above Luck adds 2D10+10, one not above 1D10+5, and Luck stops at 99', async t => {
    await t.setting('developmentEnabled', true)
    await t.gameRule('developmentRollForLuck', true)
    await t.gameRule('pulpRuleDevelopmentRollLuck', true)
    const lucky = await t.spawn('Live Shooter', { name: 'Lucky', at: { x: 2, y: 2 } })
    const recover = async dice => {
      const before = game.actors.get(lucky.id).system.attribs.lck.value
      await t.clickSheet('Test Player 1', lucky, 'a[data-group="primary"][data-tab="development"]')
      await t.dice('Test Player 1', dice)
      await t.clickSheet('Test Player 1', lucky, 'label.luck-development')
      await t.waitFor(() => game.actors.get(lucky.id).system.attribs.lck.value !== before)
      await t.rolled('Test Player 1')
      return game.actors.get(lucky.id).system.attribs.lck.value
    }
    // 82 above 50: 2D10 3 and 5, +10, 18; 35 not above 68: 1D10 4, +5, 9; 90 above 77: 2D10 9 and 8, +10, 27, which would make 104
    return [await recover([[10, 8], [10, 2], [10, 3], [10, 5]]), await recover([[10, 3], [10, 5], [10, 4]]), await recover([[10, 9], [10, 10], [10, 9], [10, 8]])]
  }],
  // Source: Keeper Rulebook v1.9, p. 99, the optional Luck recovery: a d100 above current Luck adds 1D10; Pulp Cthulhu v1.7, p. 26, the Lucky talent: an additional +1D10 when Luck Recovery rolls are made, which an effect on the investigator gives as the Luck recovery bonus
  ['the investigator Luck recovery bonus is added to the gain', async t => {
    await t.setting('developmentEnabled', true)
    await t.gameRule('developmentRollForLuck', true)
    const lucky = await t.spawn('Live Shooter', { name: 'Lucky', at: { x: 2, y: 2 } })
    await game.actors.get(lucky.id).createEmbeddedDocuments('ActiveEffect', [{ name: 'Lucky', transfer: true, disabled: false, changes: [{ key: 'system.config.luckRecovery', mode: 5, type: 'override', value: '1D10' }] }])
    await t.clickSheet('Test Player 1', lucky, 'a[data-group="primary"][data-tab="development"]')
    // 82 above 50: 1D10 4, and the bonus's 1D10 6
    await t.dice('Test Player 1', [[10, 8], [10, 2], [10, 4], [10, 6]])
    await t.clickSheet('Test Player 1', lucky, 'label.luck-development')
    await t.waitFor(() => game.actors.get(lucky.id).system.attribs.lck.value !== 50)
    await t.rolled('Test Player 1')
    return game.actors.get(lucky.id).system.attribs.lck.value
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

test('under the Pulp rule a Luck recovery above Luck adds 2D10+10, one not above 1D10+5, and Luck stops at 99', () => {
  const v = scenarioValue(results['under the Pulp rule a Luck recovery above Luck adds 2D10+10, one not above 1D10+5, and Luck stops at 99'])
  // 50 + 18; 68 + 9; 77 + 27 held at 99
  assert.deepEqual(v, [68, 77, 99])
})

test('the investigator Luck recovery bonus is added to the gain', () => {
  const v = scenarioValue(results['the investigator Luck recovery bonus is added to the gain'])
  // 50 + 4 + 6
  assert.equal(v, 60)
})
