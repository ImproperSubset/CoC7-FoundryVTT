// Live tests of dice shown behind the numbers they make, the plan task "Dice players roll and everyone can see": a roll whose dice Dice So Nice did not show is carried on its message's rolls, and a number dice made on a card opens to its dice with a click, as core's inline result does (diary decision 2026-12-10: dice behind every result as core's inline result)
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1; Live Target, an NPC, HP 12
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const results = await runScenarios([
  // Keeper Rulebook v1.9, p. 175, Increase of Other Skills: a tome may give +1D6 to +1D10 skill points in other skills, here History's 1D6 (diary decision 2026-12-10: a tome's rolled gains carried on its message)
  ['a tome initial reading carries its rolled gain, which opens to its dice', async t => {
    const reader = await t.investigator({ name: 'Reader' })
    await t.skill(reader, { name: 'Language (Latin)', value: 60, system: { skillName: 'Latin', specialization: 'Language', properties: { special: true } } })
    const history = await t.skill(reader, { name: 'History', value: 20 })
    const [tome] = await game.actors.get(reader.id).createEmbeddedDocuments('Item', [{ name: 'Annals of Rome', type: 'book', system: { language: 'Language (Latin)', sanityLoss: '0', type: { other: true }, gains: { others: [{ name: 'History', value: '1D6' }] } } }])
    const before = new Set(game.messages.map(m => m.id))
    await t.clickSheet('Test Player 1', tome, '[data-action="attemptInitialReading"]')
    // The Latin roll: 20 against 60, a success; then the gain's 1D6: 5
    await t.dice('Test Player 1', [[10, 2], [10, 10], [6, 5]])
    await t.click('Test Player 1', '.application.dialog button[data-action="ok"]')
    const gains = await t.waitFor(() => game.messages.find(m => !before.has(m.id) && m.flavor === game.i18n.format('CoC7.GainsForReading', { book: 'Annals of Rome' })))
    await t.rolled('Test Player 1')
    await t.waitFor(() => game.actors.get(reader.id).items.get(history.id).system.value !== 20)
    await t.inPage('Test Player 1', () => globalThis.liveTest.closeSheets())
    return { history: game.actors.get(reader.id).items.get(history.id).system.value, rolls: t.rollsOf(gains.id), gain: await t.anchorDice('Test Player 1', gains.id, 0) }
  }],
  // Keeper Rulebook v1.9, p. 175, Mythos Rating—Books as References, and p. 419's summary, using a tome as a reference book: once a full study of it is completed, 1D4 hours, rolled 3, and a roll at or under the book's Mythos Rating, 30, rolled 25 (diary decision 2026-12-10: dice behind every result as core's inline result) (diary decision 2026-12-11: development, ticks and tomes brought to the Keeper Rulebook)
  ['a tome used as a reference shows its hours as their roll', async t => {
    const reader = await t.investigator({ name: 'Researcher' })
    const [tome] = await game.actors.get(reader.id).createEmbeddedDocuments('Item', [{ name: 'Liber Ivonis', type: 'book', system: { sanityLoss: '0', mythosRating: 30, study: { necessary: 1, units: 'CoC7.weeks' }, type: { mythos: true } } }])
    // Read and fully studied before, as earlier sessions' initial reading and full study leave it
    await game.actors.get(reader.id).system.updateBook(tome, { initialReading: true, fullStudies: 1 })
    const before = new Set(game.messages.map(m => m.id))
    // The hours' 1D4 is rolled first, then the d100
    await t.dice('Test Player 1', [[4, 3], [10, 2], [10, 5]])
    await t.clickSheet('Test Player 1', tome, '[data-action="attemptReference"]')
    await t.click('Test Player 1', '.application.dialog button[data-action="ok"]')
    const card = await t.waitFor(() => game.messages.find(m => !before.has(m.id) && m.flags.CoC7?.load?.as === 'CoC7Check'))
    await t.rolled('Test Player 1')
    await t.inPage('Test Player 1', () => globalThis.liveTest.closeSheets())
    return { rolls: t.rollsOf(card.id), hours: await t.anchorDice('Test Player 1', card.id, 0) }
  }],
  // An experience package's Mythos gain, rolled by the Keeper in its dialog, posted as a characteristic roll is, so Dice So Nice shows it (diary decision 2026-12-10: the experience package's rolls posted)
  ['an experience package posts its rolled Mythos gain', async t => {
    const veteran = await t.investigator({ name: 'Veteran' })
    const before = new Set(game.messages.map(m => m.id))
    // The Keeper's package in the world, its data whole as a drop carries it
    const pack = new Item.implementation({ name: 'War Veteran', type: 'experiencePackage', system: { properties: { cthulhuGain: true, sanitySame: true }, cthulhuGain: '1D6', backgroundQty: 0 } })
    // Entered below the control: the package reaches the actor by a drag from the sidebar onto the sheet, whose drop handler passes its data to this; the dialog that follows is clicked as the Keeper clicks it
    const added = game.actors.get(veteran.id).createEmbeddedDocuments('Item', [pack.toObject()])
    await t.dice('Keeper', [[6, 3]])
    await t.click('Keeper', '.application button[data-action="roll"]')
    const posted = await t.waitFor(() => game.messages.find(m => !before.has(m.id) && m.rolls.length))
    await t.rolled('Keeper')
    await t.click('Keeper', '.application:has(button[data-action="roll"], .coc7-no-button) button[data-action="validate"]')
    await added
    return { flavor: posted.flavor, rolls: t.rollsOf(posted.id), author: posted.author.name }
  }],
  // Keeper Rulebook v1.9, p. 108, Armor: the armour points are deducted from the damage, a 1D6 of 5 less 2, leaving 3; armour given as dice, here 1D3 rolled 2, the damage card rolls as upstream built it (diary decision 2026-12-10: an armour roll carried on the card's message)
  ['a damage card rolls armour given as dice onto its message, and shows it as its roll', async t => {
    const brawler = await t.spawn('Live Shooter', { name: 'Brawler', at: { x: 2, y: 2 } })
    const target = await t.spawn('Live Target', { name: 'Armoured', at: { x: 3, y: 2 }, changes: { system: { attribs: { armor: { value: '1D3' } } } } })
    const club = await t.fist(brawler, { name: 'Club', damage: '1D6' })
    // 30, a success against 50; the target does not respond; the damage card's own roll left to the scenario
    const { damageCard } = await t.melee({ page: 'Test Player 1', attacker: brawler, weapon: club, target, attackDice: [[10, 3], [10, 10]], response: 'none', damageDice: [], rollDamage: false })
    // The player rolls damage, which rolls the armour first: the armour's 1D3 is the Keeper's, rolled on the player's click, then the 1D6
    await t.dice('Test Player 1', [[3, 2], [6, 5]])
    await t.clickCard('Test Player 1', damageCard.id, 'button[data-action="rollDamage"]')
    await t.waitFor(() => game.messages.get(damageCard.id).rolls.length === 2)
    await t.rolled('Test Player 1')
    await t.clickCard('Keeper', damageCard.id, 'button[data-action="dealDamage"]')
    await t.waitFor(() => game.messages.get(damageCard.id).flags.CoC7.load.isDamageInflicted)
    return { rolls: t.rollsOf(damageCard.id), hp: game.actors.get(target.id).system.attribs.hp.value, armour: await t.anchorDice('Keeper', damageCard.id, 0) }
  }]
], { players: ['Test Player 1'] })

test('a tome initial reading carries its rolled gain, which opens to its dice', () => {
  const v = scenarioValue(results['a tome initial reading carries its rolled gain, which opens to its dice'])
  // 20 + 5
  assert.equal(v.history, 25)
  assert.deepEqual(v.rolls, ['1d6=5'])
  assert.deepEqual(v.gain, { shown: '5', formula: ['1d6'], faces: ['5'] })
})

test('a tome used as a reference shows its hours as their roll', () => {
  const v = scenarioValue(results['a tome used as a reference shows its hours as their roll'])
  // The 1D4 the card carried already, then the d100 of tens 20 and units 5
  assert.deepEqual(v.rolls, ['1d4=3', '1dt+1d10=25'])
  assert.deepEqual(v.hours, { shown: '3', formula: ['1d4'], faces: ['3'] })
})

test('an experience package posts its rolled Mythos gain', () => {
  const v = scenarioValue(results['an experience package posts its rolled Mythos gain'])
  assert.deepEqual(v, { flavor: 'Mythos gain', rolls: ['1d6=3'], author: 'claude' })
})

test('a damage card rolls armour given as dice onto its message, and shows it as its roll', () => {
  const v = scenarioValue(results['a damage card rolls armour given as dice onto its message, and shows it as its roll'])
  // The armour's 2, then the damage's 5
  assert.deepEqual(v.rolls, ['1d3=2', '1d6=5'])
  // 12 less 5 less 2
  assert.equal(v.hp, 9)
  assert.deepEqual(v.armour, { shown: '2', formula: ['1d3'], faces: ['2'] })
})
