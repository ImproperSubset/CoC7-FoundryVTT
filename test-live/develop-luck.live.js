// Live tests of game.CoC7.developLuck, CLAUDE.md's sentence on it: it applies actor.developLuck()'s gain to a rolled Luck check card's d100, at most once per card, and returns whether it did; and of the development phase's messages, which carry their rolls and show each number opening to its dice, the sheet's click on one skill in the blocks the development card's result has (diary decision 2026-12-11: the development card's results shown as the standard cards show theirs)
// Entered below the control: developLuck is a helper the operator's modules call, with no control of its own, so each scenario calls it in a page as a module's script would; and the scenarios that click the sheet's development controls choose the phase rolled from the sheets as setup, the rule under test being the sheets' controls and not the Game Rules choice (diary decision 2026-12-11: the development phase rolled on chat cards)
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, Luck 50, Firearms (Handgun) 60
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0 on a check's card; the d100 a development or a Luck recovery rolls itself, the dice pool's 1dt+1d10, counts a units face of 10 as 10, so 9 and 10 make 100. A Luck improvement rolls 1D10 where the d100 is over the Luck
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
    await t.setting('developmentPhase', 'sheets')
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
    // 82 above 50: 2D10 3 and 5, +10, 18; 35 not above 68: 1D10 4, +5, 9; 100 above 77: 2D10 9 and 8, +10, 27, which would make 104
    return [await recover([[10, 8], [10, 2], [10, 3], [10, 5]]), await recover([[10, 3], [10, 5], [10, 4]]), await recover([[10, 9], [10, 10], [10, 9], [10, 8]])]
  }],
  // Source: Keeper Rulebook v1.9, p. 99, the optional Luck recovery: a d100 above current Luck adds 1D10; Pulp Cthulhu v1.7, p. 26, the Lucky talent: an additional +1D10 when Luck Recovery rolls are made, which an effect on the investigator gives as the Luck recovery bonus
  ['the investigator Luck recovery bonus is added to the gain', async t => {
    await t.setting('developmentEnabled', true)
    await t.setting('developmentPhase', 'sheets')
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
  }],
  // Keeper Rulebook v1.9, p. 94, Rewards of Experience: a development roll higher than the skill improves it by 1D10; p. 95, Cecil's example: a skill taken to 90% or more gains 2D6 Sanity points. The message carries every roll so Dice So Nice shows them, and each number opens to its dice (diary decision 2026-12-10: the development phase's rolls carried on its messages) (diary decision 2026-12-10: dice behind every result as core's inline result)
  ['the development phase message carries its rolls, and its gains open to their dice', async t => {
    const developer = await t.spawn('Live Shooter', { name: 'Developer', at: { x: 2, y: 2 } })
    const skill = game.actors.get(developer.id).items.find(i => i.name === 'Firearms (Handgun)')
    // A check of Firearms (Handgun) passed in play marks it
    await skill.update({ 'system.flags.developement': true })
    const before = new Set(game.messages.map(m => m.id))
    // 82 over 60, a success, and the 1D10's 4
    await t.developmentPhase(developer, [[10, 8], [10, 2], [10, 4]])
    const message = game.messages.find(m => !before.has(m.id) && m.speaker.actor === developer.id)
    return {
      value: game.actors.get(developer.id).items.get(skill.id).system.value,
      rolls: t.rollsOf(message.id),
      augment: await t.anchorDice('Test Player 1', message.id, 0)
    }
  }],
  ['a single skill developed to mastery carries its rolls, and shows its d100, gain and Sanity in blocks that open to their dice', async t => {
    await t.setting('developmentEnabled', true)
    await t.setting('developmentPhase', 'sheets')
    const developer = await t.spawn('Live Shooter', { name: 'Master', at: { x: 2, y: 2 } })
    const skill = game.actors.get(developer.id).items.find(i => i.name === 'Firearms (Handgun)')
    // Firearms (Handgun) 60 raised by 25 experience to 85, marked by a check passed in play
    await skill.update({ 'system.adjustments.experience': skill.system.adjustments.experience + 25, 'system.flags.developement': true })
    const value = game.actors.get(developer.id).items.get(skill.id).system.value
    const san = game.actors.get(developer.id).system.attribs.san.value
    const before = new Set(game.messages.map(m => m.id))
    await t.clickSheet('Test Player 1', developer, 'a[data-group="primary"][data-tab="development"]')
    // 95 over 85, a success; the 1D10's 7 takes it to 92; the 2D6's 3 and 4 give 7 Sanity
    await t.dice('Test Player 1', [[10, 9], [10, 5], [10, 7], [6, 3], [6, 4]])
    await t.clickSheet('Test Player 1', developer, '[data-tab="development"] .item[data-item-uuid="' + skill.uuid + '"] .skill-name.flagged4dev')
    const message = await t.waitFor(() => game.messages.find(m => !before.has(m.id) && m.speaker.actor === developer.id))
    await t.rolled('Test Player 1')
    await t.waitFor(() => game.actors.get(developer.id).system.attribs.san.value !== san)
    const shown = await t.resultShown('Test Player 1', message.id)
    return {
      value,
      after: game.actors.get(developer.id).items.get(skill.id).system.value,
      sanGained: game.actors.get(developer.id).system.attribs.san.value - san,
      rolls: t.rollsOf(message.id),
      shown
    }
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

test('the development phase message carries its rolls, and its gains open to their dice', () => {
  const v = scenarioValue(results['the development phase message carries its rolls, and its gains open to their dice'])
  // 60 + 4
  assert.equal(v.value, 64)
  // The d100 of tens 80 and units 2, then the gain's 4
  assert.deepEqual(v.rolls, ['1dt+1d10=82', '1d10=4'])
  assert.deepEqual(v.augment, { shown: '4', formula: ['1d10'], faces: ['4'] })
})

test('a single skill developed to mastery carries its rolls, and shows its d100, gain and Sanity in blocks that open to their dice', () => {
  const v = scenarioValue(results['a single skill developed to mastery carries its rolls, and shows its d100, gain and Sanity in blocks that open to their dice'])
  assert.equal(v.value, 85)
  // 85 + 7
  assert.equal(v.after, 92)
  // 3 + 4
  assert.equal(v.sanGained, 7)
  assert.deepEqual(v.rolls, ['1dt+1d10=95', '1d10=7', '2d6=7'])
  assert.deepEqual(v.shown.lines, ['Firearms (Handgun) upgraded by 7%', 'Gained 2d6 (3 + 4 = 7) Sanity after mastering Firearms (Handgun) with a 92%'])
  assert.deepEqual(v.shown.blocks, [
    { shown: '95', kind: 'failure', formula: ['1 tens die', '1 unit die'], faces: ['90', '5'] },
    { shown: '7', kind: '', formula: ['1d10'], faces: ['7'] },
    { shown: '7', kind: '', formula: ['2d6'], faces: ['3', '4'] }
  ])
})
