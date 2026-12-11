// Live tests of development, ticks and tomes against the Keeper Rulebook, upstream's rules the operator asked to have tested (diary decision 2026-12-09: upstream's rules the operator asks for tested live) brought to the book (diary decision 2026-12-11: development, ticks and tomes brought to the Keeper Rulebook): a development roll improves a skill only where it is higher than the skill or over 95, a successful roll with a penalty die earns a tick where one with a bonus die does not, and a tome is a Mythos reference only once a full study of it is completed
// Source: Keeper Rulebook v1.9, p. 94, Development Phase, and p. 175, Mythos Rating—Books as References. The printed page is the PDF's page less one
// Base numbers, from test-live/fixtures: each investigator is the scenario's own, from Live Shooter, owned by Test Player 1
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0, then any penalty or bonus die's tens
// Entered below the control: each skill and its tick, and the tome scenario's Language (Latin) skill and its tome, are made on the investigator in code, as the sheet's edits, earlier play and a Keeper's handout would leave them, the rule under test being the development roll, the tick or the reference and not how the skill or tome came to the investigator
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const SCENARIOS = {
  ninetyFive: 'a development roll of 95 does not improve a skill of 95',
  overNinetyFive: 'a development roll of 96, over 95, improves a skill of 97 though not higher than it',
  ticks: 'a successful roll with a penalty die earns a tick, and one with a bonus die does not',
  reference: 'a tome is offered as a Mythos reference only once a full study of it is completed'
}

const results = await runScenarios([
  // p. 94: if the player rolls higher than the current skill number, or the result is over 95, the investigator improves in that skill; 95 is neither for a skill of 95
  [SCENARIOS.ninetyFive, async t => {
    const expert = await t.investigator({ name: 'Expert Ninety-Five' })
    const skill = await t.skill(expert, { name: 'Library Use', value: 95, developement: true })
    await t.developmentPhase(expert, [[10, 9], [10, 5]])
    return { skill: game.actors.get(expert.id).items.get(skill.id).system.value }
  }],
  // p. 94: a roll over 95 improves the skill by 1D10, even where it is not higher than the skill, and skills may rise above 100% by this method: 96 for a skill of 97, then 4
  [SCENARIOS.overNinetyFive, async t => {
    const expert = await t.investigator({ name: 'Expert Ninety-Seven' })
    const skill = await t.skill(expert, { name: 'Library Use', value: 97, developement: true })
    await t.developmentPhase(expert, [[10, 9], [10, 6], [10, 4]])
    return { skill: game.actors.get(expert.id).items.get(skill.id).system.value }
  }],
  // p. 94: when an investigator successfully uses a skill the player checks the box beside it, and no tick is earned if the roll used a bonus die; a penalty die is not named, so it stops no tick. Test Player 1 rolls Library Use 60 from the sheet, with the roll dialog's slider moved one step: to a penalty die, 25 and 35 take 35, a success; to a bonus die, 65 and 35 take 35, a success
  [SCENARIOS.ticks, async t => {
    // Test Player 1 rolls the investigator's Library Use 60, the slider moved with the key given, then Roll Dice; once the roll's updates have arrived, which a flag the player's page then sets on the actor arrives after, the card's pool modifier and whether the skill is ticked
    const tickedRoll = async (name, key, dice) => {
      const reader = await t.investigator({ name })
      const skill = await t.skill(reader, { name: 'Library Use', value: 60 })
      const card = await t.rollCheck('Test Player 1', dice, async () => {
        await t.clickSheet('Test Player 1', reader, '.item[data-item-uuid="' + skill.uuid + '"] .skill-name.rollable')
        await t.press('Test Player 1', '.application.dialog input[name="poolModifier"]', key)
        await t.click('Test Player 1', '.application.dialog button[data-action="ok"]')
      })
      const barrier = foundry.utils.randomID()
      await t.inPage('Test Player 1', ([id, value]) => game.actors.get(id).setFlag('CoC7', 'liveTestBarrier', value), [reader.id, barrier])
      await t.waitFor(() => game.actors.get(reader.id).getFlag('CoC7', 'liveTestBarrier') === barrier)
      await t.inPage('Test Player 1', () => globalThis.liveTest.closeSheets())
      return { poolModifier: game.messages.get(card.id).flags.CoC7.load.dicePool.currentPoolModifier, ticked: game.actors.get(reader.id).items.get(skill.id).system.flags.developement }
    }
    return {
      penalty: await tickedRoll('Penalized Reader', 'ArrowLeft', [[10, 2], [10, 5], [10, 3]]),
      bonus: await tickedRoll('Helped Reader', 'ArrowRight', [[10, 6], [10, 5], [10, 3]])
    }
  }],
  // p. 175: once a full study of a tome has been completed, its Cthulhu Mythos Rating quantifies its usefulness as a Mythos reference. The player reads the tome with Language (Latin) 60, rolling 20; the Keeper then completes its study of 1 week with the tome sheet's progress control; the reference rolls 3 hours of 1D4 and 15 against the rating, 20
  [SCENARIOS.reference, async t => {
    const reader = await t.investigator({ name: 'Studious Reader' })
    await t.skill(reader, { name: 'Language (Latin)', value: 60, system: { skillName: 'Latin', specialization: 'Language', properties: { special: true } } })
    const [tome] = await game.actors.get(reader.id).createEmbeddedDocuments('Item', [{ name: 'Liber Ivonis', type: 'book', system: { language: 'Language (Latin)', sanityLoss: '1D4', mythosRating: 20, study: { necessary: 1, units: 'CoC7.weeks' }, type: { mythos: true } } }])
    const book = () => game.actors.get(reader.id).system.getBook(tome)
    const offered = () => t.inPage('Test Player 1', async uuid => !!document.querySelector(await globalThis.liveTest.showSheet(uuid) + ' [data-action="attemptReference"]'), tome.uuid)
    await t.readTome(reader, tome, [[10, 2], [10, 10]])
    await t.waitFor(() => book()?.initialReading === true)
    const afterReading = { fullStudies: book().fullStudies, offered: await offered() }
    await t.clickSheet('Keeper', tome, '[data-action="increase-progress"]')
    await globalThis.liveTest.closeSheets()
    await t.waitFor(() => book().fullStudies === 1)
    const afterStudy = { fullStudies: book().fullStudies, offered: await offered() }
    const card = await t.rollCheck('Test Player 1', [[4, 3], [10, 1], [10, 5]], async () => {
      await t.clickSheet('Test Player 1', tome, '[data-action="attemptReference"]')
      await t.click('Test Player 1', '.application.dialog button[data-action="ok"]')
    })
    await t.inPage('Test Player 1', () => globalThis.liveTest.closeSheets())
    const pool = game.messages.get(card.id).flags.CoC7.load.dicePool
    return { afterReading, afterStudy, reference: { threshold: pool.threshold } }
  }]
], { players: ['Test Player 1'] })

test(SCENARIOS.ninetyFive, () => {
  const v = scenarioValue(results[SCENARIOS.ninetyFive])
  // 95 is not higher than 95, nor over 95: the skill stays 95, its tick cleared by the phase
  assert.deepEqual(v, { skill: 95 })
})

test(SCENARIOS.overNinetyFive, () => {
  const v = scenarioValue(results[SCENARIOS.overNinetyFive])
  // 96 is over 95: 97 + 4 = 101
  assert.deepEqual(v, { skill: 101 })
})

test(SCENARIOS.ticks, () => {
  const v = scenarioValue(results[SCENARIOS.ticks])
  // One penalty die: 25 and 35 keep the higher, 35, a success against 60, ticked
  assert.deepEqual(v.penalty, { poolModifier: -1, ticked: true })
  // One bonus die: 65 and 35 keep the lower, 35, a success against 60, not ticked
  assert.deepEqual(v.bonus, { poolModifier: 1, ticked: false })
})

test(SCENARIOS.reference, () => {
  const v = scenarioValue(results[SCENARIOS.reference])
  // Read but not yet studied: no full study, no Reference
  assert.deepEqual(v.afterReading, { fullStudies: 0, offered: false })
  // The study of 1 week completed: one full study, Reference offered
  assert.deepEqual(v.afterStudy, { fullStudies: 1, offered: true })
  // The reference is a roll against the tome's Cthulhu Mythos Rating, 20
  assert.equal(v.reference.threshold, 20)
})
