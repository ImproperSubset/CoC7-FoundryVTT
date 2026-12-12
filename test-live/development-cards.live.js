// Live tests of the development phase rolled on chat cards, the fork's own (CLAUDE.md, diary decision 2026-12-11: the development phase rolled on chat cards): the Keeper's dialog lists each player's assigned character and its ticked skills and takes Sanity awards; confirming posts a public message naming the awards, reduces each investigator's records of Sanity lost to each kind of monster, and whispers each one card; each row's Roll is rolled once, its result public with its rolls; and with chat cards a sheet offers none of upstream's development controls
// Source: Keeper Rulebook v1.9, p. 94, Development Phase, p. 167, a skill increased to 90%, and p. 169, Getting Used to the Awfulness. The printed page is the PDF's page less one
// Base numbers, from test-live/fixtures: each investigator is the scenario's own, from Live Shooter, owned by Test Player 1, Sanity 45
// Dice: [faces, face]; a development roll's d100, the dice pool's 1dt+1d10, is a tens die, face n for n0 and 10 for 00, then a d10 for the units counted as its face, 10 as 10, so 3 and 10 make 40. A player's Roll is made on the Keeper's client, which saves the Keeper's card, so the Keeper's page holds the dice
// Entered below the control: each skill and its tick, each record of Sanity lost to a kind of monster and the talent are made on the investigator in code, as the sheet's edits and earlier play would leave them; each player's assigned character is set in code (t.assignCharacters says why)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const SCENARIOS = {
  begin: 'the dialog lists the assigned character and its ticks, and confirming posts the awards publicly, reduces the monster records and whispers one card',
  skills: 'a skill\'s Roll improves it on a success and clears its tick either way, its result public with its rolls, shown as a check card shows one',
  mastery: 'a skill first reaching 90% adds a 2D6 row whose Roll raises Sanity',
  once: 'a Roll pressed twice in haste rolls once',
  awards: 'an award raises or lowers Sanity as an adjustment: no day\'s loss, no INT roll and no talent dialog',
  sheet: 'with chat cards a sheet shows what it shows with the switch off, though the switch was left on: no development tab, its tick shown on the skills tab'
}

const results = await runScenarios([
  // The fork's own (diary decision 2026-12-11: the development phase rolled on chat cards); p. 169: with each development phase the limit of Sanity lost to a kind of monster is reduced by 1, a Ghoul's 3 to 2 and a Deep One's 1 to nothing; an immunity, the most the monster can take, stays
  [SCENARIOS.begin, async t => {
    const harvey = await t.investigator({ name: 'Harvey Listed', system: { sanityLossEvents: [{ type: 'Ghoul', totalLoss: 3, immunity: false }, { type: 'Deep One', totalLoss: 1, immunity: false }, { type: 'Byakhee', totalLoss: 5, immunity: true }] } })
    await t.skill(harvey, { name: 'Spot Hidden', value: 70, developement: true })
    await t.skill(harvey, { name: 'Library Use', value: 40, developement: true })
    await t.skill(harvey, { name: 'Climb', value: 30 })
    await t.assignCharacters({ 'Test Player 1': harvey })
    const { listed, begun, cards } = await t.beginDevelopment({ awards: [{ reason: 'Saved the town', formula: '1D6' }, { reason: 'Lost a friend', formula: '-1D4' }] })
    await t.drawn('Keeper', begun.id)
    const lines = [...document.querySelectorAll('#chat .chat-message[data-message-id="' + begun.id + '"] .development-award-line')].map(line => line.textContent.trim())
    const card = cards[0]
    const buttons = { first: 'button[data-development-row]' }
    const labels = await t.inPage('Test Player 1', id => [...document.querySelectorAll('#chat .chat-message[data-message-id="' + id + '"] button[data-development-row]')].map(button => button.textContent.trim()), card.id)
    return {
      listed,
      begun: { whisper: begun.whisper.length, lines },
      cards: cards.map(c => ({ actor: c.speaker.actor === harvey.id, to: c.whisper.map(id => ({ name: game.users.get(id).name, isGM: game.users.get(id).isGM })), rows: c.flags.CoC7.load.rows.map(row => [row.kind, row.name]) })),
      shown: { player: await t.controls('Test Player 1', card.id, buttons), keeper: await t.controls('Keeper', card.id, buttons) },
      labels,
      events: t.sanity(harvey).events
    }
  }],
  // p. 94: a development roll higher than the skill improves it by 1D10, and the tick is cleared whatever the roll; Library Use 40 rolls 65, a success, and gains 4; Spot Hidden 70 rolls 35, a failure. The result is public, carrying its rolls (diary decision 2026-12-11: the development phase rolled on chat cards), and the player's page shows it as a check card shows one, the d100's block coloured by its plain result against the skill, 65 over 40 a failure and 35 at half of 70 a hard success, then the line, then the 1D10's block (diary decision 2026-12-11: the development card's results shown as the standard cards show theirs)
  [SCENARIOS.skills, async t => {
    const harvey = await t.investigator({ name: 'Harvey Rolled' })
    const library = await t.skill(harvey, { name: 'Library Use', value: 40, developement: true })
    const spot = await t.skill(harvey, { name: 'Spot Hidden', value: 70, developement: true })
    await t.assignCharacters({ 'Test Player 1': harvey })
    const { cards: [card] } = await t.beginDevelopment()
    const item = skill => game.actors.get(harvey.id).items.get(skill.id).system
    const posted = messages => messages.filter(m => m.id !== card.id).map(m => ({ whisper: m.whisper.length, rolls: t.rollsOf(m.id) }))
    const shown = messages => t.resultShown('Test Player 1', messages.find(m => m.id !== card.id).id)
    const improved = await t.rollDevelopment('Test Player 1', card, 'skill.' + library.id, [[10, 6], [10, 5], [10, 4]])
    const success = posted(improved)
    const successShown = await shown(improved)
    const unimproved = await t.rollDevelopment('Test Player 1', card, 'skill.' + spot.id, [[10, 3], [10, 5]])
    const failure = posted(unimproved)
    const failureShown = await shown(unimproved)
    return {
      success,
      successShown,
      failure,
      failureShown,
      library: { value: item(library).value, ticked: item(library).flags.developement },
      spot: { value: item(spot).value, ticked: item(spot).flags.developement },
      buttons: await t.controls('Test Player 1', card.id, { any: 'button[data-development-row]' })
    }
  }],
  // p. 94: Library Use 85 rolls 95, a success, and gains 7 to 92; p. 167: award 2D6 Sanity points when a character increases a skill to 90%, 3 and 4 on 45. The 2D6 is a row of its own (diary decision 2026-12-11: the development phase rolled on chat cards)
  [SCENARIOS.mastery, async t => {
    const harvey = await t.investigator({ name: 'Harvey Master' })
    const library = await t.skill(harvey, { name: 'Library Use', value: 85, developement: true })
    await t.assignCharacters({ 'Test Player 1': harvey })
    const { cards: [card] } = await t.beginDevelopment()
    await t.rollDevelopment('Test Player 1', card, 'skill.' + library.id, [[10, 9], [10, 5], [10, 7]])
    const rows = game.messages.get(card.id).flags.CoC7.load.rows.map(row => [row.kind, row.rolled])
    const sanBefore = t.sanity(harvey).san
    const posted = await t.rollDevelopment('Test Player 1', card, 'mastery.skill.' + library.id, [[6, 3], [6, 4]])
    await t.waitFor(() => t.sanity(harvey).san !== sanBefore)
    return {
      value: game.actors.get(harvey.id).items.get(library.id).system.value,
      rows,
      sanBefore,
      sanAfter: t.sanity(harvey).san,
      rolls: posted.filter(m => m.id !== card.id).map(m => ({ whisper: m.whisper.length, rolls: t.rollsOf(m.id) })),
      shown: await t.resultShown('Test Player 1', posted.find(m => m.id !== card.id).id)
    }
  }],
  // The fork's own: each row is rolled once (diary decision 2026-12-11: the development phase rolled on chat cards); a double click on Library Use 40's Roll, 65 and 4, rolls one development
  [SCENARIOS.once, async t => {
    const harvey = await t.investigator({ name: 'Harvey Hasty' })
    const library = await t.skill(harvey, { name: 'Library Use', value: 40, developement: true })
    await t.assignCharacters({ 'Test Player 1': harvey })
    const { cards: [card] } = await t.beginDevelopment()
    await t.rollDevelopment('Test Player 1', card, 'skill.' + library.id, [[10, 6], [10, 5], [10, 4]], { double: true })
    // Any second roll's message would follow the first's
    await new Promise(resolve => setTimeout(resolve, 1000))
    return {
      results: t.newMessages(m => m.speaker.actor === harvey.id && m.id !== card.id).length,
      value: game.actors.get(harvey.id).items.get(library.id).system.value
    }
  }],
  // The fork's own: a Sanity award is a plain adjustment of Sanity by the formula's total, counted in no day's loss and offering no talent or Luck (CLAUDE.md's Sanity paragraph, diary decision 2026-12-11: the development phase rolled on chat cards); 1D6's 4 raises 45 to 49, -1D6's 5 lowers it to 44, a loss of 5 that loseSanity would ask the INT roll on, and a talent of taking Sanity loss that it would offer
  [SCENARIOS.awards, async t => {
    const harvey = await t.investigator({ name: 'Harvey Awarded' })
    await game.actors.get(harvey.id).createEmbeddedDocuments('Item', [{ name: 'Iron Nerve', type: 'talent', system: { adjustments: [{ type: 'takingSanityLoss', config: { type: 'fixed', luckValue: '10', reductionValue: '5' } }] } }])
    await t.assignCharacters({ 'Test Player 1': harvey })
    const { cards: [card] } = await t.beginDevelopment({ awards: [{ reason: 'Saved the town', formula: '1D6' }, { reason: 'Saw the horror', formula: '-1D6' }] })
    await t.rollDevelopment('Test Player 1', card, 'award.0', [[6, 4]])
    await t.waitFor(() => t.sanity(harvey).san === 49)
    const raised = t.sanity(harvey)
    const lowered = await t.rollDevelopment('Test Player 1', card, 'award.1', [[6, 5]])
    await t.waitFor(() => t.sanity(harvey).san === 44)
    // Any card or dialog the loss would bring follows its message
    await new Promise(resolve => setTimeout(resolve, 1000))
    const dialog = page => t.inPage(page, () => !!document.querySelector('.talent-order'))
    return {
      raised: { san: raised.san, dailyLoss: raised.dailyLoss },
      shown: await t.resultShown('Test Player 1', lowered.find(m => m.id !== card.id).id),
      lowered: { ...t.sanity(harvey), rolls: lowered.filter(m => m.id !== card.id).map(m => ({ whisper: m.whisper.length, rolls: t.rollsOf(m.id) })) },
      sanCards: t.newMessages(m => m.flags.CoC7?.load?.as === 'CoC7SanCheckCard').length,
      talentDialog: { keeper: await dialog('Keeper'), player: await dialog('Test Player 1') }
    }
  }],
  // The fork's own: with chat cards the sheets show what they show with upstream's switch off, whatever it holds (diary decision 2026-12-11: the development phase rolled on chat cards); entered below the control: the switch left on by a world that used it before the setting, which no control sets with chat cards
  [SCENARIOS.sheet, async t => {
    await t.setting('developmentPhase', 'cards')
    await t.setting('developmentEnabled', true)
    const harvey = await t.investigator({ name: 'Harvey Sheet' })
    const library = await t.skill(harvey, { name: 'Library Use', value: 40, developement: true })
    await t.clickSheet('Test Player 1', harvey, 'a[data-group="primary"][data-tab="skills"]')
    const shown = await t.inPage('Test Player 1', async ([uuid, skill]) => {
      const sheet = await globalThis.liveTest.showSheet(uuid)
      return {
        developmentTab: !!document.querySelector(sheet + ' a[data-tab="development"]'),
        phase: !!document.querySelector(sheet + ' .skill-development'),
        luck: !!document.querySelector(sheet + ' .luck-development'),
        clickable: !!document.querySelector(sheet + ' .skill-name.rollable.flagged4dev'),
        tick: !!document.querySelector(sheet + ' .item[data-item-uuid="' + skill + '"] [data-action="development-flag"].active')
      }
    }, [harvey.uuid, library.uuid])
    await t.inPage('Test Player 1', () => globalThis.liveTest.closeSheets())
    return shown
  }]
], { players: ['Test Player 1'] })

test(SCENARIOS.begin, () => {
  const v = scenarioValue(results[SCENARIOS.begin])
  assert.deepEqual(v.listed, [{ name: 'Harvey Listed', skills: ['Library Use (40%)', 'Spot Hidden (70%)'] }])
  assert.equal(v.begun.whisper, 0)
  assert.deepEqual(v.begun.lines, ['Sanity award, 1D6: Saved the town', 'Sanity award, -1D4: Lost a friend'])
  assert.equal(v.cards.length, 1)
  assert.equal(v.cards[0].actor, true)
  // To its owner and the Keeper alone
  assert.ok(v.cards[0].to.some(user => user.name === 'Test Player 1'))
  assert.ok(v.cards[0].to.every(user => user.isGM || user.name === 'Test Player 1'))
  assert.deepEqual(v.cards[0].rows, [['skill', 'Library Use'], ['skill', 'Spot Hidden'], ['award', 'Saved the town'], ['award', 'Lost a friend']])
  assert.deepEqual(v.shown, { player: { first: 'open' }, keeper: { first: 'open' } })
  // The system's own "Roll {name} ({value}%)", and Roll before an award
  assert.deepEqual(v.labels, ['Roll Library Use (40%)', 'Roll Spot Hidden (70%)', 'Roll 1D6 Sanity: Saved the town', 'Roll -1D4 Sanity: Lost a friend'])
  assert.deepEqual(v.events, [{ type: 'Ghoul', totalLoss: 2 }, { type: 'Byakhee', totalLoss: 5 }])
})

test(SCENARIOS.skills, () => {
  const v = scenarioValue(results[SCENARIOS.skills])
  assert.deepEqual(v.success, [{ whisper: 0, rolls: ['1dt+1d10=65', '1d10=4'] }])
  assert.deepEqual(v.failure, [{ whisper: 0, rolls: ['1dt+1d10=35'] }])
  assert.deepEqual(v.successShown, {
    title: 'Library Use check (40%) - regular difficulty',
    lines: ['Library Use upgraded by 4%'],
    blocks: [{ shown: '65', kind: 'failure', formula: ['1 tens die', '1 unit die'], faces: ['60', '5'] }, { shown: '4', kind: '', formula: ['1d10'], faces: ['4'] }]
  })
  assert.deepEqual(v.failureShown, {
    title: 'Spot Hidden check (70%) - regular difficulty',
    lines: ['Spot Hidden NOT upgraded'],
    blocks: [{ shown: '35', kind: 'success-hard', formula: ['1 tens die', '1 unit die'], faces: ['30', '5'] }]
  })
  // 40 + 4
  assert.deepEqual(v.library, { value: 44, ticked: false })
  assert.deepEqual(v.spot, { value: 70, ticked: false })
  assert.deepEqual(v.buttons, { any: 'none' })
})

test(SCENARIOS.mastery, () => {
  const v = scenarioValue(results[SCENARIOS.mastery])
  // 85 + 7
  assert.equal(v.value, 92)
  assert.deepEqual(v.rows, [['skill', true], ['mastery', false]])
  assert.equal(v.sanBefore, 45)
  // 45 + 3 + 4
  assert.equal(v.sanAfter, 52)
  assert.deepEqual(v.rolls, [{ whisper: 0, rolls: ['2d6=7'] }])
  assert.deepEqual(v.shown.lines, ['Gained 2d6 (3 + 4 = 7) Sanity after mastering Library Use with a 92%'])
  assert.deepEqual(v.shown.blocks, [{ shown: '7', kind: '', formula: ['2d6'], faces: ['3', '4'] }])
})

test(SCENARIOS.once, () => {
  const v = scenarioValue(results[SCENARIOS.once])
  assert.equal(v.results, 1)
  assert.equal(v.value, 44)
})

test(SCENARIOS.awards, () => {
  const v = scenarioValue(results[SCENARIOS.awards])
  assert.deepEqual(v.raised, { san: 49, dailyLoss: 0 })
  assert.equal(v.lowered.san, 44)
  assert.equal(v.lowered.dailyLoss, 0)
  assert.deepEqual(v.lowered.statuses, [])
  assert.deepEqual(v.lowered.rolls, [{ whisper: 0, rolls: ['(1d6*-1)=-5'] }])
  assert.deepEqual(v.shown.lines, ['Harvey Awarded loses 5 Sanity: Saw the horror'])
  assert.deepEqual(v.shown.blocks.map(block => block.faces), [['5']])
  assert.equal(v.sanCards, 0)
  assert.deepEqual(v.talentDialog, { keeper: false, player: false })
})

test(SCENARIOS.sheet, () => {
  const v = scenarioValue(results[SCENARIOS.sheet])
  assert.deepEqual(v, { developmentTab: false, phase: false, luck: false, clickable: false, tick: true })
})
