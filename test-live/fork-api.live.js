// Live tests of the helpers the fork exposes on game.CoC7 for the operator's modules, CLAUDE.md's first paragraph, read from test/san-check-card.test.js, test/fork-api.test.js and test/actor-importer.test.js: sanCheck posts a Sanity check card with the loss, source and difficulty it is asked for, which the investigator's player then rolls; actorImporterType registers an import type that the Actor Importer dialog offers, with its summary and file picker, and importing calls its importer with the file's JSON and the item source, then opens the actor
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, SAN 50: Hard 25
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0
// Entered below the control: sanCheck and actorImporterType have no control of their own; the operator's modules call them, so each scenario calls them in the Keeper's page as a module's script would. In the Actor Importer dialog, the import type is a native select, whose options the browser draws outside the page, and the file a native file chooser, which the system draws; fvtt js clicks only what the page draws, so each is set as the choice ends, its value or file set and its change event sent
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const results = await runScenarios([
  // Source: Keeper Rulebook v1.9, p. 154, "Sanity Rolls": the number left of the slash is lost on a success, the roll right of it on a failure, and a failure brings an involuntary action, and bonus and penalty dice are not applied to Sanity rolls, so none is asked; p. 89, a Hard success needs half the value. The card made by a module's call: the fork's helper, CLAUDE.md
  ['sanCheck posts a card with the loss and difficulty asked for and no bonus or penalty die, and a failure loses the roll right of the slash', async t => {
    const witness = await t.spawn('Live Shooter', { name: 'Witness', at: { x: 2, y: 2 } })
    const horror = await t.spawn('Live Target', { name: 'Horror', at: { x: 4, y: 2 } })
    const san = () => game.actors.get(witness.id).system.attribs.san.value
    // As the group-check module asks: SAN 1/1D6, Hard
    const before = new Set(game.messages.map(m => m.id))
    await game.CoC7.sanCheck(witness.uuid, { sanMin: '1', sanMax: '1D6', sanReason: 'Horror', sourceUuid: horror.uuid, difficulty: 2 })
    const card = await t.waitFor(() => game.messages.find(m => !before.has(m.id) && m.flags.CoC7?.load?.as === 'CoC7SanCheckCard'))
    const asked = card.flags.CoC7.load
    // The player rolls the Sanity check: 31 against Hard 25, a failure
    await t.dice('Test Player 1', [[10, 3], [10, 1]])
    await t.clickCard('Test Player 1', card.id, 'button[data-action="rollSanCheck"]')
    await t.waitFor(() => game.messages.get(card.id).flags.CoC7.load.sanRolled)
    await t.rolled('Test Player 1')
    // The failure makes the investigator act involuntarily, which the Keeper marks done; the loss is then rolled
    await t.clickCard('Keeper', card.id, 'button[data-action="involuntaryActionPerformed"]')
    await t.waitFor(() => document.querySelector('#chat .chat-message[data-message-id="' + card.id + '"] button[data-action="roll-san-loss"]'))
    const lossButton = document.querySelector('#chat .chat-message[data-message-id="' + card.id + '"] button[data-action="roll-san-loss"]').textContent.trim()
    // The player rolls the loss: 1D6, 4; the Keeper applies it
    await t.dice('Test Player 1', [[6, 4]])
    await t.clickCard('Test Player 1', card.id, 'button[data-action="roll-san-loss"]')
    await t.waitFor(() => document.querySelector('#chat .chat-message[data-message-id="' + card.id + '"] button[data-action="sanLossApplied"]'))
    await t.rolled('Test Player 1')
    await t.clickCard('Keeper', card.id, 'button[data-action="sanLossApplied"]')
    await t.waitFor(() => san() !== 50)
    const rolled = game.messages.get(card.id).flags.CoC7.load.diceSanPool
    return { sourceUuid: asked.sourceUuid === horror.uuid, sanMin: asked.sanMin, sanMax: asked.sanMax, sanReason: asked.sanReason, difficulty: rolled.difficulty, bonusCount: rolled.bonusCount, penaltyCount: rolled.penaltyCount, rolledDice: rolled.rolledDice[0], lossButton, san: san() }
  }],
  // Source: no rulebook's; the importer type and its dialog are the fork's, named in CLAUDE.md's first paragraph
  ['a registered import type is offered in the Actor Importer, and importing calls its importer and opens the actor', async t => {
    // As the importer module does at its start: a type of its own; its importer records what it was given and makes the actor, which the scenario removes
    globalThis.liveImporterCalls = []
    game.CoC7.actorImporterType('liveTestImport', 'Live test import', async (json, options) => {
      globalThis.liveImporterCalls.push({ json, options })
      return Actor.implementation.create({ name: json.name, type: 'npc' })
    }, 'A summary of the live test import', 'Pick a live test file')
    const made = () => game.actors.filter(a => a.name === 'Imported Ivy')
    try {
      // The Keeper opens the Actor Importer from the Actors tab
      await t.click('Keeper', '#sidebar button[data-action="tab"][data-tab="actors"]')
      await t.click('Keeper', '#actors button[data-action="actorImporter"]')
      const dialog = await t.waitFor(() => document.querySelector('#actor-importer-dialog'))
      const offered = [...dialog.querySelectorAll('select[name="coc-entity-type"] option')].map(option => option.textContent.trim())
      // Picks the type
      const select = dialog.querySelector('select[name="coc-entity-type"]')
      select.value = 'liveTestImport'
      select.dispatchEvent(new Event('change', { bubbles: true }))
      const picker = await t.waitFor(() => document.querySelector('#actor-importer-dialog input[name="actor-importer-json-file-picker"]'))
      const shown = { summary: document.querySelector('#actor-importer-dialog').textContent.includes('A summary of the live test import'), pick: document.querySelector('#actor-importer-dialog label[for="actor-importer-json-file-picker"]').textContent.trim() }
      // Chooses a file
      const files = new DataTransfer()
      files.items.add(new File([JSON.stringify({ name: 'Imported Ivy' })], 'ivy.json', { type: 'application/json' }))
      picker.files = files.files
      picker.dispatchEvent(new Event('change', { bubbles: true }))
      await t.waitFor(() => foundry.applications.instances.get('actor-importer-dialog')?.coc7Config.characterJSON?.name === 'Imported Ivy')
      const source = document.querySelector('#actor-importer-dialog select[name="source"]').value
      // And clicks Import
      await t.click('Keeper', '#actor-importer-dialog button[data-action="import"]')
      const [actor] = await t.waitFor(() => (made().length ? made() : null))
      await t.waitFor(() => actor.sheet.rendered && !document.querySelector('#actor-importer-dialog'))
      return { offered: offered.includes('Live test import'), shown, calls: globalThis.liveImporterCalls, source, opened: actor.sheet.rendered }
    } finally {
      for (const actor of made()) {
        await actor.sheet.close()
        await actor.delete()
      }
    }
  }]
], { players: ['Test Player 1'] })

test('sanCheck posts a card with the loss and difficulty asked for and no bonus or penalty die, and a failure loses the roll right of the slash', () => {
  const v = scenarioValue(results['sanCheck posts a card with the loss and difficulty asked for and no bonus or penalty die, and a failure loses the roll right of the slash'])
  assert.deepEqual([v.sourceUuid, v.sanMin, v.sanMax, v.sanReason], [true, '1', '1D6', 'Horror'])
  assert.equal(v.difficulty, 2)
  assert.deepEqual([v.bonusCount, v.penaltyCount], [0, 0])
  assert.deepEqual([v.rolledDice.baseDie, v.rolledDice.unitDie, v.rolledDice.bonusDice, v.rolledDice.penaltyDice], [3, 1, [], []])
  assert.equal(v.lossButton, 'Roll Sanity Loss: 1D6')
  // 50 - 4
  assert.equal(v.san, 46)
})

test('a registered import type is offered in the Actor Importer, and importing calls its importer and opens the actor', () => {
  const v = scenarioValue(results['a registered import type is offered in the Actor Importer, and importing calls its importer and opens the actor'])
  assert.equal(v.offered, true)
  assert.deepEqual(v.shown, { summary: true, pick: 'Pick a live test file' })
  assert.deepEqual(v.calls, [{ json: { name: 'Imported Ivy' }, options: { source: v.source } }])
  assert.equal(v.opened, true)
})
