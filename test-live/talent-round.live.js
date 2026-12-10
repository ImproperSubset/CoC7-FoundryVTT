// Live test of a talent's reduction per combat round, the fork's own option of the talent adjustments "taking damage" and "taking Sanity loss" (CLAUDE.md, diary decision 2026-12-09: Tough Guy's budget once per combat round): offered on each loss until invoked, its Luck paid once, the reduction it does not use on that loss kept for later losses that round with no dialog and a line on the card, not offered again that round, and offered afresh in the next round
// Base numbers, from test-live/fixtures: Live Shooter, an investigator owned by Test Player 1, HP 12, Luck 50; Live Target, an NPC
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const NAME = 'Tough Guy, two hits in one round and one in the next'

const results = await runScenarios([
  // Source: Pulp Cthulhu, p. 24, the talents table, Tough Guy: "may spend 10 Luck points to shrug off up to 5 hit points worth of damage taken in one combat round". Offered on each hit until invoked, and reaching back to no hit before it: the operator's ruling, diary decision 2026-12-09 "Tough Guy's budget once per combat round"
  [NAME, async t => {
    const tough = await t.spawn('Live Shooter', { name: 'Tough', at: { x: 3, y: 2 } })
    await game.actors.get(tough.id).createEmbeddedDocuments('Item', [{ name: 'Tough Guy', type: 'talent', system: { adjustments: [{ type: 'takingDamage', config: { type: 'fixed', luckValue: '10', reductionValue: '5', perRound: true } }] } }])
    const brute = await t.spawn('Live Target', { name: 'Brute', at: { x: 2, y: 2 } })
    const { cudgel } = await t.cudgel(brute)
    // A started combat, the Keeper's tracker showing it
    const combat = await t.combat([brute, tough])
    await combat.activate()
    await combat.startCombat()
    await t.click('Keeper', '#sidebar button[data-action="tab"][data-tab="combat"]')
    const hp = () => game.actors.get(tough.id).system.attribs.hp.value
    const luck = () => game.actors.get(tough.id).system.attribs.lck.value
    const dialog = () => document.querySelector('.talent-order')?.closest('form.application')
    // The Keeper's Brute hits Tough with the cudgel: 15 against Fighting (Brawl) 25, a success, Tough does not respond, the damage rolled as given
    const hit = async face => {
      const { damageCard } = await t.melee({ page: 'Keeper', attacker: brute, weapon: cudgel, target: tough, attackDice: [[10, 1], [10, 5]], response: 'none', damageDice: [[6, face]] })
      await t.clickCard('Keeper', damageCard.id, 'button[data-action="dealDamage"]')
      return damageCard
    }
    // Round 1, a hit of 3: the dialog offers Tough Guy; the Keeper, at the clicking page, enables it and takes the loss left
    await hit(3)
    await t.waitFor(() => dialog())
    const firstOffer = [...dialog().querySelectorAll('.talent-order')].map(row => row.textContent.trim())
    await t.click('Keeper', '.talent-order[data-index="0"] button[data-property="enabled"]')
    await t.waitFor(() => document.querySelector('.talent-order[data-index="0"] button.switched-on'))
    await t.click('Keeper', 'footer.form-footer button[data-action="validate"]')
    await t.waitFor(() => !dialog() && luck() === 40)
    const first = { hp: hp(), luck: luck() }
    // Round 1, a hit of 4: no dialog, the 2 left take 2 of it
    const second = await hit(4)
    await t.waitFor(() => hp() === 10)
    await t.waitFor(() => game.messages.get(second.id).flags.CoC7.load.roundBudgetLines?.length)
    await t.drawn('Keeper', second.id)
    const secondLines = [...document.querySelectorAll('#chat .chat-message[data-message-id="' + second.id + '"] .coc7-chat-gap')].map(line => line.textContent.trim())
    const secondDialog = !!dialog()
    const afterSecond = { hp: hp(), luck: luck() }
    // The Keeper moves the combat to round 2 from the tracker
    await t.click('Keeper', '#combat button[data-action="nextRound"]')
    await t.waitFor(() => game.combats.get(combat.id).round === 2)
    // Round 2, a hit of 4: Tough Guy is offered afresh; the Keeper takes the loss
    await hit(4)
    await t.waitFor(() => dialog())
    const thirdOffer = [...dialog().querySelectorAll('.talent-order')].map(row => row.textContent.trim())
    await t.click('Keeper', 'footer.form-footer button[data-action="close"]')
    await t.waitFor(() => hp() === 6)
    return { firstOffer, first, secondDialog, secondLines, afterSecond, thirdOffer, third: { hp: hp(), luck: luck() } }
  }]
], { players: ['Test Player 1'] })

test(NAME, () => {
  const v = scenarioValue(results[NAME])
  // The first hit offers Tough Guy; invoked, 10 Luck shrugs off all 3: HP 12, Luck 50 - 10 = 40, 5 - 3 = 2 left
  assert.equal(v.firstOffer.length, 1)
  assert.match(v.firstOffer[0], /Tough Guy/)
  assert.deepEqual(v.first, { hp: 12, luck: 40 })
  // The second hit that round, 4: no dialog, the 2 left take 2, 12 - 2 = 10, no more Luck
  assert.equal(v.secondDialog, false)
  assert.deepEqual(v.afterSecond, { hp: 10, luck: 40 })
  // Then the wound line, after the talent's: 2 of 12 maximum is regular damage, Keeper Rulebook p. 119 (diary decision 2026-12-09: the damage card's wound line)
  assert.deepEqual(v.secondLines, ['Damage inflicted: 4', 'Tough Guy reduced this by 2, from its reduction for the round', 'Regular damage'])
  // The next round's hit of 4 offers Tough Guy afresh; taken: 10 - 4 = 6
  assert.equal(v.thirdOffer.length, 1)
  assert.match(v.thirdOffer[0], /Tough Guy/)
  assert.deepEqual(v.third, { hp: 6, luck: 40 })
})
