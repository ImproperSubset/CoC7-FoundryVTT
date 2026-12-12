// Live tests of the development phase rolled on chat cards, the fork's own (CLAUDE.md, diary decision 2026-12-11: the development phase rolled on chat cards): the Keeper's dialog lists each player's assigned character and its ticked skills and takes Sanity awards; confirming posts a public message naming the awards, reduces each investigator's records of Sanity lost to each kind of monster, and whispers each one card; each row's Roll is rolled once, its result public with its rolls, a skill's improvement and a first mastery's Sanity each rolled by a button of its own on that result, and the card, with the rows left, posted again below it; and with chat cards a sheet offers none of upstream's development controls
// Source: Keeper Rulebook v1.9, p. 94, Development Phase, p. 167, a skill increased to 90%, and p. 169, Getting Used to the Awfulness. The printed page is the PDF's page less one
// Base numbers, from test-live/fixtures: each investigator is the scenario's own, from Live Shooter, owned by Test Player 1, Sanity 45
// Dice: [faces, face]; a development roll's d100, the dice pool's 1dt+1d10, is a tens die, face n for n0 and 10 for 00, then a d10 for the units counted as its face, 10 as 10, so 3 and 10 make 40. A player's Roll is made on the Keeper's client, which saves the Keeper's card, so the Keeper's page holds the dice
// Entered below the control: the presses two rows take at one moment, which two real clicks cannot be timed to; the card and result of an earlier build, made as that build saved them; each skill and its tick, each record of Sanity lost to a kind of monster and the talent are made on the investigator in code, as the sheet's edits and earlier play would leave them; each player's assigned character is set in code (t.assignCharacters says why)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const SCENARIOS = {
  begin: 'the dialog lists the assigned character and its ticks, and confirming posts the awards publicly, reduces the monster records and whispers one card',
  skills: 'a skill\'s Roll throws its check alone and clears its tick, a success\'s result then offering the improvement\'s Roll to the player and the Keeper alone, which raises the skill and updates the same result',
  last: 'after each result the card stands last in the player\'s and the Keeper\'s chat with the rows left, one card at most, and none after the last row',
  mastery: 'a skill first reaching 90% has its result offer 2D6, whose Roll raises Sanity and shows there',
  once: 'a check and an improvement each pressed twice in haste roll once',
  together: 'two rows pressed at once are both rolled',
  earlier: 'a card and a result of the earlier build are drawn, and what is left on the card rolls',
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
  // p. 94: a development roll higher than the skill improves it by 1D10, and the tick is cleared whatever the roll; Library Use 40 rolls 65, a success, and gains 4; Spot Hidden 70 rolls 35, a failure. The check is thrown alone, and its result's button rolls the improvement (diary decision 2026-12-11: the improvement rolled by its own button and the card kept last). The result is public, carrying its rolls (diary decision 2026-12-11: the development phase rolled on chat cards), and the player's page shows it as a check card shows one, the d100's block coloured by its plain result against the skill, 65 over 40 a failure and 35 at half of 70 a hard success, then the line, then the 1D10's block (diary decision 2026-12-11: the development card's results shown as the standard cards show theirs)
  [SCENARIOS.skills, async t => {
    const harvey = await t.investigator({ name: 'Harvey Rolled' })
    const library = await t.skill(harvey, { name: 'Library Use', value: 40, developement: true })
    const spot = await t.skill(harvey, { name: 'Spot Hidden', value: 70, developement: true })
    await t.assignCharacters({ 'Test Player 1': harvey })
    await t.beginDevelopment()
    const item = skill => {
      const { value, flags } = game.actors.get(harvey.id).items.get(skill.id).system
      return { value, ticked: flags.developement }
    }
    const posted = result => ({ whisper: result.whisper.length, rolls: t.rollsOf(result.id) })
    const buttons = async result => {
      const any = { any: 'button' }
      const label = await t.inPage('Test Player 1', id => document.querySelector('#chat .chat-message[data-message-id="' + id + '"] button')?.textContent.trim() ?? null, result.id)
      return { player: await t.controls('Test Player 1', result.id, any), keeper: await t.controls('Keeper', result.id, any), other: await t.controls('Test Player 2', result.id, any), label }
    }
    const state = async (result, skill) => ({ posted: posted(result), shown: await t.resultShown('Test Player 1', result.id), buttons: await buttons(result), skill: item(skill) })
    const success = await t.rollDevelopment('Test Player 1', harvey, 'skill.' + library.id, [[10, 6], [10, 5]])
    const checked = await state(success, library)
    await t.rollDevelopmentResult('Test Player 1', success, 'improvement', [[10, 4]])
    await t.waitFor(() => item(library).value !== 40)
    const improved = await state(success, library)
    const failed = await state(await t.rollDevelopment('Test Player 1', harvey, 'skill.' + spot.id, [[10, 3], [10, 5]]), spot)
    return { checked, improved, failed }
  }],
  // The fork's own, the operator's words: "the remaining checks should be presented at the bottom of chat. Otherwise they get lost." (diary decision 2026-12-11: the improvement rolled by its own button and the card kept last): Library Use 40 rolls 35, Spot Hidden 70 rolls 45, and the award 4; the Keeper's press does as the player's
  [SCENARIOS.last, async t => {
    const harvey = await t.investigator({ name: 'Harvey Last' })
    const library = await t.skill(harvey, { name: 'Library Use', value: 40, developement: true })
    const spot = await t.skill(harvey, { name: 'Spot Hidden', value: 70, developement: true })
    await t.assignCharacters({ 'Test Player 1': harvey })
    const { cards: [first] } = await t.beginDevelopment({ awards: [{ reason: 'Saved the town', formula: '1D6' }] })
    const after = async () => {
      const cards = t.developmentCards(harvey)
      const last = { player: await t.lastInChat('Test Player 1'), keeper: await t.lastInChat('Keeper') }
      return {
        cards: cards.length,
        sameUsers: cards.every(card => JSON.stringify([...card.whisper].sort()) === JSON.stringify([...first.whisper].sort())),
        isCard: { player: last.player.id === cards[0]?.id, keeper: last.keeper.id === cards[0]?.id },
        buttons: { player: last.player.buttons, keeper: last.keeper.buttons }
      }
    }
    await t.rollDevelopment('Test Player 1', harvey, 'skill.' + library.id, [[10, 3], [10, 5]])
    const one = await after()
    await t.rollDevelopment('Keeper', harvey, 'skill.' + spot.id, [[10, 4], [10, 5]])
    const two = await after()
    const award = await t.rollDevelopment('Test Player 1', harvey, 'award.0', [[6, 4]])
    const last = { player: (await t.lastInChat('Test Player 1')).id === award.id, keeper: (await t.lastInChat('Keeper')).id === award.id }
    return { one, two, cards: t.developmentCards(harvey).length, last }
  }],
  // p. 94: Library Use 85 rolls 95, a success, and gains 7 to 92; p. 167: award 2D6 Sanity points when a character increases a skill to 90%, 3 and 4 on 45. The result offers the 2D6 and shows it (diary decision 2026-12-11: the improvement rolled by its own button and the card kept last)
  [SCENARIOS.mastery, async t => {
    const harvey = await t.investigator({ name: 'Harvey Master' })
    const library = await t.skill(harvey, { name: 'Library Use', value: 85, developement: true })
    await t.assignCharacters({ 'Test Player 1': harvey })
    await t.beginDevelopment()
    const result = await t.rollDevelopment('Test Player 1', harvey, 'skill.' + library.id, [[10, 9], [10, 5]])
    await t.rollDevelopmentResult('Test Player 1', result, 'improvement', [[10, 7]])
    await t.drawn('Test Player 1', result.id)
    const offered = await t.inPage('Test Player 1', id => [...document.querySelectorAll('#chat .chat-message[data-message-id="' + id + '"] button')].map(button => button.textContent.trim()), result.id)
    const sanBefore = t.sanity(harvey).san
    await t.rollDevelopmentResult('Test Player 1', result, 'mastery', [[6, 3], [6, 4]])
    return {
      value: game.actors.get(harvey.id).items.get(library.id).system.value,
      offered,
      sanBefore,
      sanAfter: t.sanity(harvey).san,
      whisper: result.whisper.length,
      rolls: t.rollsOf(result.id),
      shown: await t.resultShown('Test Player 1', result.id),
      buttons: await t.controls('Test Player 1', result.id, { any: 'button' }),
      messages: t.newMessages(m => m.speaker.actor === harvey.id).length
    }
  }],
  // The fork's own: each roll is made once (diary decision 2026-12-11: the development phase rolled on chat cards); a double click on Library Use 40's Roll, 65, and one on its improvement, 4, make one check and one improvement
  [SCENARIOS.once, async t => {
    const harvey = await t.investigator({ name: 'Harvey Hasty' })
    const library = await t.skill(harvey, { name: 'Library Use', value: 40, developement: true })
    await t.assignCharacters({ 'Test Player 1': harvey })
    await t.beginDevelopment()
    const result = await t.rollDevelopment('Test Player 1', harvey, 'skill.' + library.id, [[10, 6], [10, 5]], { double: true })
    // Any second roll's message would follow the first's
    await new Promise(resolve => setTimeout(resolve, 1000))
    await t.rollDevelopmentResult('Test Player 1', result, 'improvement', [[10, 4]], { double: true })
    await new Promise(resolve => setTimeout(resolve, 1000))
    return {
      results: t.newMessages(m => m.speaker.actor === harvey.id).length,
      rolls: t.rollsOf(result.id),
      value: game.actors.get(harvey.id).items.get(library.id).system.value
    }
  }],
  // The fork's own: two presses at once on different rows lose neither (diary decision 2026-12-11: the improvement rolled by its own button and the card kept last): Library Use 40 rolls 35 and Spot Hidden 70 rolls 45, both failures, and the award is left
  [SCENARIOS.together, async t => {
    const harvey = await t.investigator({ name: 'Harvey Both' })
    const skills = [await t.skill(harvey, { name: 'Library Use', value: 40, developement: true }), await t.skill(harvey, { name: 'Spot Hidden', value: 70, developement: true })]
    await t.assignCharacters({ 'Test Player 1': harvey })
    const { cards: [card] } = await t.beginDevelopment({ awards: [{ reason: 'Saved the town', formula: '1D6' }] })
    await t.drawn('Test Player 1', card.id)
    await t.dice('Keeper', [[10, 3], [10, 5], [10, 4], [10, 5]])
    // Entered below the control: both buttons pressed in one moment of the player's page
    await t.inPage('Test Player 1', id => document.querySelectorAll('#chat .chat-message[data-message-id="' + id + '"] button[data-development-row^="skill."]').forEach(button => button.click()), card.id)
    await t.waitFor(() => t.newMessages(m => m.speaker.actor === harvey.id && m.rolls.length).length === 2)
    await t.waitFor(() => !skills.some(skill => game.actors.get(harvey.id).items.get(skill.id).system.flags.developement))
    // Any card posted twice would follow
    await new Promise(resolve => setTimeout(resolve, 1000))
    await t.rolled('Keeper')
    return {
      rolls: t.newMessages(m => m.speaker.actor === harvey.id && m.rolls.length).flatMap(m => t.rollsOf(m.id)).sort(),
      rows: t.developmentCards(harvey).map(card => card.flags.CoC7.load.rows.filter(row => !row.rolled).map(row => row.name))
    }
  }],
  // The fork's own: messages of the build before the improvement had its button, as that build saved them: a card with a skill rolled, its mastery's row and an award left, and a skill's result, which had no flags; the mastery's 3 and 4 on Sanity 45 (diary decision 2026-12-11: the improvement rolled by its own button and the card kept last)
  [SCENARIOS.earlier, async t => {
    const harvey = await t.investigator({ name: 'Harvey Earlier' })
    const speaker = { actor: harvey.id, alias: 'Harvey Earlier' }
    const rows = [{ key: 'skill.library', kind: 'skill', uuid: harvey.uuid + '.Item.library', name: 'Library Use', value: 85, rolled: true }, { key: 'award.0', kind: 'award', name: 'Saved the town', formula: '1D6', rolled: false }, { key: 'mastery.skill.library', kind: 'mastery', name: 'Library Use', value: 92, rolled: false }]
    const button = (key, label) => '<button type="button" data-development-row="' + key + '">' + label + '</button>'
    const result = await ChatMessage.create({ speaker, flavor: 'Library Use check (85%) - regular difficulty', content: '<div class="coc7-upgrade-success">Library Use upgraded by 7%</div>' })
    await ChatMessage.create({
      speaker,
      whisper: game.users.filter(user => user.isGM || user.name === 'Test Player 1').map(user => user.id),
      content: '<div class="development-card" data-actor-uuid="' + harvey.uuid + '"><div class="coc7-chat-gap">Development rolls for Harvey Earlier</div><div class="coc7-card-buttons flexrow"><div class="coc7-chat-gap development-rolled" data-development-key="skill.library"><i class="fa-solid fa-check"></i> Library Use (85%)</div>' + button('award.0', 'Roll 1D6 Sanity: Saved the town') + button('mastery.skill.library', 'Roll 2D6 Sanity for mastering Library Use') + '</div></div>',
      flags: { CoC7: { load: { as: 'CoC7DevelopmentCard', actorUuid: harvey.uuid, rows } } }
    })
    const drawn = await t.resultShown('Test Player 1', result.id)
    const sanity = await t.rollDevelopment('Test Player 1', harvey, 'mastery.skill.library', [[6, 3], [6, 4]])
    return {
      drawn: drawn.lines,
      lines: (await t.resultShown('Test Player 1', sanity.id)).lines,
      san: t.sanity(harvey).san,
      last: (await t.lastInChat('Test Player 1')).buttons
    }
  }],
  // The fork's own: a Sanity award is a plain adjustment of Sanity by the formula's total, counted in no day's loss and offering no talent or Luck (CLAUDE.md's Sanity paragraph, diary decision 2026-12-11: the development phase rolled on chat cards); 1D6's 4 raises 45 to 49, -1D6's 5 lowers it to 44, a loss of 5 that loseSanity would ask the INT roll on, and a talent of taking Sanity loss that it would offer
  [SCENARIOS.awards, async t => {
    const harvey = await t.investigator({ name: 'Harvey Awarded' })
    await game.actors.get(harvey.id).createEmbeddedDocuments('Item', [{ name: 'Iron Nerve', type: 'talent', system: { adjustments: [{ type: 'takingSanityLoss', config: { type: 'fixed', luckValue: '10', reductionValue: '5' } }] } }])
    await t.assignCharacters({ 'Test Player 1': harvey })
    await t.beginDevelopment({ awards: [{ reason: 'Saved the town', formula: '1D6' }, { reason: 'Saw the horror', formula: '-1D6' }] })
    await t.rollDevelopment('Test Player 1', harvey, 'award.0', [[6, 4]])
    await t.waitFor(() => t.sanity(harvey).san === 49)
    const raised = t.sanity(harvey)
    const lowered = await t.rollDevelopment('Test Player 1', harvey, 'award.1', [[6, 5]])
    await t.waitFor(() => t.sanity(harvey).san === 44)
    // Any card or dialog the loss would bring follows its message
    await new Promise(resolve => setTimeout(resolve, 1000))
    const dialog = page => t.inPage(page, () => !!document.querySelector('.talent-order'))
    return {
      raised: { san: raised.san, dailyLoss: raised.dailyLoss },
      shown: await t.resultShown('Test Player 1', lowered.id),
      lowered: { ...t.sanity(harvey), whisper: lowered.whisper.length, rolls: t.rollsOf(lowered.id) },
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
], { players: ['Test Player 1', 'Test Player 2'] })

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
  const block = { shown: '65', kind: 'failure', formula: ['1 tens die', '1 unit die'], faces: ['60', '5'] }
  assert.deepEqual(v.checked, {
    posted: { whisper: 0, rolls: ['1dt+1d10=65'] },
    shown: { title: 'Library Use check (40%) - regular difficulty', lines: ['Library Use improves'], blocks: [block] },
    buttons: { player: { any: 'open' }, keeper: { any: 'open' }, other: { any: 'none' }, label: 'Roll the improvement: 1D10' },
    skill: { value: 40, ticked: false }
  })
  const none = { player: { any: 'none' }, keeper: { any: 'none' }, other: { any: 'none' }, label: null }
  assert.deepEqual(v.improved, {
    posted: { whisper: 0, rolls: ['1dt+1d10=65', '1d10=4'] },
    shown: { title: 'Library Use check (40%) - regular difficulty', lines: ['Library Use upgraded by 4%'], blocks: [block, { shown: '4', kind: '', formula: ['1d10'], faces: ['4'] }] },
    buttons: none,
    // 40 + 4
    skill: { value: 44, ticked: false }
  })
  assert.deepEqual(v.failed, {
    posted: { whisper: 0, rolls: ['1dt+1d10=35'] },
    shown: { title: 'Spot Hidden check (70%) - regular difficulty', lines: ['Spot Hidden NOT upgraded'], blocks: [{ shown: '35', kind: 'success-hard', formula: ['1 tens die', '1 unit die'], faces: ['30', '5'] }] },
    buttons: none,
    skill: { value: 70, ticked: false }
  })
})

test(SCENARIOS.last, () => {
  const v = scenarioValue(results[SCENARIOS.last])
  const both = value => ({ player: value, keeper: value })
  const award = 'Roll 1D6 Sanity: Saved the town'
  assert.deepEqual(v.one, { cards: 1, sameUsers: true, isCard: both(true), buttons: both(['Roll Spot Hidden (70%)', award]) })
  assert.deepEqual(v.two, { cards: 1, sameUsers: true, isCard: both(true), buttons: both([award]) })
  assert.equal(v.cards, 0)
  assert.deepEqual(v.last, both(true))
})

test(SCENARIOS.mastery, () => {
  const v = scenarioValue(results[SCENARIOS.mastery])
  // 85 + 7
  assert.equal(v.value, 92)
  assert.deepEqual(v.offered, ['Roll 2D6 Sanity for mastering Library Use'])
  assert.equal(v.sanBefore, 45)
  // 45 + 3 + 4
  assert.equal(v.sanAfter, 52)
  assert.equal(v.whisper, 0)
  assert.deepEqual(v.rolls, ['1dt+1d10=95', '1d10=7', '2d6=7'])
  assert.deepEqual(v.shown.lines, ['Library Use upgraded by 7%', 'Gained 2d6 (3 + 4 = 7) Sanity after mastering Library Use with a 92%'])
  assert.deepEqual(v.shown.blocks.slice(1), [{ shown: '7', kind: '', formula: ['1d10'], faces: ['7'] }, { shown: '7', kind: '', formula: ['2d6'], faces: ['3', '4'] }])
  assert.deepEqual(v.buttons, { any: 'none' })
  // The result alone: no message of the 2D6's own, and no card left
  assert.equal(v.messages, 1)
})

test(SCENARIOS.once, () => {
  const v = scenarioValue(results[SCENARIOS.once])
  assert.equal(v.results, 1)
  assert.deepEqual(v.rolls, ['1dt+1d10=65', '1d10=4'])
  assert.equal(v.value, 44)
})

test(SCENARIOS.together, () => {
  const v = scenarioValue(results[SCENARIOS.together])
  assert.deepEqual(v.rolls, ['1dt+1d10=35', '1dt+1d10=45'])
  assert.deepEqual(v.rows, [['Saved the town']])
})

test(SCENARIOS.earlier, () => {
  const v = scenarioValue(results[SCENARIOS.earlier])
  assert.deepEqual(v.drawn, ['Library Use upgraded by 7%'])
  assert.deepEqual(v.lines, ['Gained 2d6 (3 + 4 = 7) Sanity after mastering Library Use with a 92%'])
  // 45 + 3 + 4
  assert.equal(v.san, 52)
  assert.deepEqual(v.last, ['Roll 1D6 Sanity: Saved the town'])
})

test(SCENARIOS.awards, () => {
  const v = scenarioValue(results[SCENARIOS.awards])
  assert.deepEqual(v.raised, { san: 49, dailyLoss: 0 })
  assert.equal(v.lowered.san, 44)
  assert.equal(v.lowered.dailyLoss, 0)
  assert.deepEqual(v.lowered.statuses, [])
  assert.equal(v.lowered.whisper, 0)
  assert.deepEqual(v.lowered.rolls, ['(1d6*-1)=-5'])
  assert.deepEqual(v.shown.lines, ['Harvey Awarded loses 5 Sanity: Saw the horror'])
  assert.deepEqual(v.shown.blocks.map(block => block.faces), [['5']])
  assert.equal(v.sanCards, 0)
  assert.deepEqual(v.talentDialog, { keeper: false, player: false })
})

test(SCENARIOS.sheet, () => {
  const v = scenarioValue(results[SCENARIOS.sheet])
  assert.deepEqual(v, { developmentTab: false, phase: false, luck: false, clickable: false, tick: true })
})
