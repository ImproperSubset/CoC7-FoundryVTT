// Live tests of the spell sheet's header, read from test/spell-header.test.js and the diary decisions 2026-12-06 "spell header switch and labels" and "spell header Cost and Casting time on full-width wrapping rows": the Keeper gets Source on a row of its own, then a Cost box and a Casting time box, each holding its text, and what the Keeper types there is saved; a player, even one who owns the spell, reads Cost and Casting time as plain text, with no box and no Source
// Source: no rulebook's; the header is the fork's own, by those diary decisions. The Keeper Rulebook prints a spell's cost and casting time as text (v1.9, p. 244 onward), which the boxes hold as typed
// Entered below the control: the Keeper's typing in the Casting time box is the box's value set and its change event sent, as a keystroke ends in; fvtt js gives a test clicks, not keystrokes
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const results = await runScenarios([
  ['the Keeper edits Source, Cost and Casting time in boxes, and a player who owns the spell reads them as text', async t => {
    const mage = await t.spawn('Live Shooter', { name: 'Mage', at: { x: 2, y: 2 } })
    const [spell] = await game.actors.get(mage.id).createEmbeddedDocuments('Item', [{ name: 'Wither Bloom', type: 'spell', system: { source: 'The Pale Folio', costText: '4 magic points and 1D3 Sanity points', castingTime: '1 round' } }])
    // Each row of the header under the name: its label, the kind of control, and what it holds
    const rows = page => t.inPage(page, async uuid => {
      const sheet = await globalThis.liveTest.showSheet(uuid)
      return [...document.querySelectorAll(sheet + ' .item-header > .flexcol > .flexrow')].slice(1).map(row => {
        const control = row.querySelector('input, textarea, span')
        return { label: row.querySelector('label')?.textContent.trim(), control: control.tagName.toLowerCase(), text: (control.tagName === 'SPAN' ? control.textContent : control.value) }
      })
    }, spell.uuid)
    const keeper = await rows('Keeper')
    // The Keeper types a new casting time
    const sheet = await globalThis.liveTest.showSheet(spell.uuid)
    const box = document.querySelector(sheet + ' textarea[name="system.castingTime"]')
    box.value = '2D6 rounds, at dusk'
    box.dispatchEvent(new Event('change', { bubbles: true }))
    await t.waitFor(() => game.actors.get(mage.id).items.get(spell.id).system.castingTime !== '1 round')
    const saved = game.actors.get(mage.id).items.get(spell.id).system.castingTime
    const player = await rows('Test Player 1')
    return { keeper, saved, player }
  }]
], { players: ['Test Player 1'] })

test('the Keeper edits Source, Cost and Casting time in boxes, and a player who owns the spell reads them as text', () => {
  const v = scenarioValue(results['the Keeper edits Source, Cost and Casting time in boxes, and a player who owns the spell reads them as text'])
  assert.deepEqual(v.keeper, [
    { label: 'Source:', control: 'input', text: 'The Pale Folio' },
    { label: 'Cost:', control: 'textarea', text: '4 magic points and 1D3 Sanity points' },
    { label: 'Casting time:', control: 'textarea', text: '1 round' }
  ])
  assert.equal(v.saved, '2D6 rounds, at dusk')
  assert.deepEqual(v.player, [
    { label: 'Cost:', control: 'span', text: '4 magic points and 1D3 Sanity points' },
    { label: 'Casting time:', control: 'span', text: '2D6 rounds, at dusk' }
  ])
})
