// Live test of a talent's reduction per combat round, the fork's own option of the talent adjustments "taking damage" and "taking Sanity loss" (CLAUDE.md, diary decision 2026-12-09: Tough Guy's budget once per combat round): offered on each loss until invoked, its Luck paid once, the reduction it does not use on that loss kept for later losses that round with no dialog and a line on the card, not offered again that round, and offered afresh in the next round; and a Keeper's correction of Sanity typed on the sheet, which is no loss taken, offered the talent as without the option and leaving the round's budget alone (CLAUDE.md's talent paragraph, diary decision 2026-12-09: the per combat round budget's design)
// Entered below the control: each combat is made and started in page code, as Hanging On's live tests make theirs, a person making it from the canvas, which the pages do not draw; each talent is made on the actor in code, as the sheet's edits would leave it; the Keeper targets the investigator's token before calling for its Sanity roll, which a person does on the canvas (liveTest.target says how)
// Base numbers, from test-live/fixtures: Live Shooter, an investigator owned by Test Player 1, HP 12, Luck 50; Live Target, an NPC
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const NAME = 'Tough Guy, two hits in one round and one in the next'
const EDIT = 'a Sanity correction typed on the sheet, after a per-round talent was invoked that round, offers the talent and takes nothing from its budget'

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
  }],
  // The fork's own rule, CLAUDE.md's talent paragraph: only a loss taken counts against a per combat round talent's budget, and an edit of the value on the sheet, which calls setSan alone, keeps the dialog as it was, leaving the budget alone, since a Keeper's correction undercut by a budget would be a mistake the fork made (diary decision 2026-12-09: Tough Guy's budget once per combat round) (diary decision 2026-12-09: the per combat round budget's design). The Keeper types into the sheet and leaves the field with Tab, which saves it (diary decision 2026-12-10: the live tests type, choose and pick files through fvtt js). Steady Nerves is the test's own talent, 10 Luck for up to 5 Sanity loss once a combat round; a ghast's 2 on a successful roll is invoked against, leaving 3 of the round's 5, then the Keeper types Sanity 2 lower, which counted as taken the 3 left would take with no dialog
  [EDIT, async t => {
    // The Keeper turns Pulp's halving of Sanity loss for Luck off in the game rules, so the dialog lists the talents alone
    await t.gameRule('pulpRuleLuckHalfSanityLoss', false)
    const harvey = await t.investigator({ name: 'Harvey Steady' })
    const [talent] = await game.actors.get(harvey.id).createEmbeddedDocuments('Item', [{ name: 'Steady Nerves', type: 'talent', system: { adjustments: [{ type: 'takingSanityLoss', config: { type: 'fixed', luckValue: '10', reductionValue: '5', perRound: true } }] } }])
    const ghast = await t.creature({ name: 'Steady Ghast', type: 'Ghast', passed: '2', failed: '1D10' })
    const combat = await t.combat([ghast, harvey])
    await combat.activate()
    await combat.startCombat()
    const san = () => game.actors.get(harvey.id).system.attribs.san.value
    const luck = () => game.actors.get(harvey.id).system.attribs.lck.value
    const stamp = () => foundry.utils.deepClone(game.actors.get(harvey.id).getFlag('CoC7', 'talentRound.takingSanityLoss.' + talent.id) ?? null)
    const dialog = () => document.querySelector('.talent-order')?.closest('form.application')
    const offer = () => [...dialog().querySelectorAll('.talent-order')].map(row => row.textContent.trim())
    // The ghast's Sanity roll: Test Player 1 rolls 15 against 45, a success, a loss of 2; the Keeper applies it, and the dialog offers Steady Nerves, which the Keeper enables and takes
    const card = await t.sanCard(ghast, harvey)
    await t.sanStep('Test Player 1', card.id, 'rollSanCheck', [[10, 1], [10, 5]])
    await t.drawn('Keeper', card.id)
    const unapplied = game.messages.get(card.id)._stats.modifiedTime
    await t.clickCard('Keeper', card.id, '[data-action="sanLossApplied"]')
    await t.waitFor(() => dialog())
    const firstOffer = offer()
    await t.click('Keeper', '.talent-order[data-index="0"] button[data-property="enabled"]')
    await t.waitFor(() => document.querySelector('.talent-order[data-index="0"] button.switched-on'))
    await t.click('Keeper', 'footer.form-footer button[data-action="validate"]')
    await t.waitFor(() => !dialog() && luck() === 40 && stamp() !== null)
    // The Apply is finished once the card is saved again, after the actor's last update of the loss, which would otherwise redraw the sheet and drop the value typed in it
    await t.waitFor(() => game.messages.get(card.id)._stats.modifiedTime > unapplied)
    await t.drawn('Keeper', card.id)
    const before = { san: san(), luck: luck(), stamp: stamp() }
    // The Keeper types 43 in the sheet's Sanity box and leaves it, which saves it; counted as taken, the budget would take the 2 and the dialog would not open
    const box = await globalThis.liveTest.showSheet(harvey.uuid) + ' input[name="system.attribs.san.value"]'
    await t.fill('Keeper', box, '43')
    await t.press('Keeper', box, 'Tab')
    await t.waitFor(() => dialog() || stamp()?.left !== before.stamp.left)
    const editOffer = dialog() ? offer() : null
    if (dialog()) {
      // The Keeper closes the dialog without invoking the talent
      await t.click('Keeper', 'footer.form-footer button[data-action="close"]')
      await t.waitFor(() => !dialog() && san() !== before.san)
    }
    await globalThis.liveTest.closeSheets()
    return { firstOffer, before, editOffer, after: { san: san(), luck: luck(), stamp: stamp() }, combatId: combat.id }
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

test(EDIT, () => {
  const v = scenarioValue(results[EDIT])
  // The ghast's 2 offers Steady Nerves; invoked, 10 Luck takes all 2: Sanity 45, Luck 50 - 10 = 40, 5 - 2 = 3 left for this combat's round 1
  assert.equal(v.firstOffer.length, 1)
  assert.match(v.firstOffer[0], /Steady Nerves/)
  assert.deepEqual(v.before, { san: 45, luck: 40, stamp: { combatId: v.combatId, round: 1, left: 3 } })
  // The Keeper's edit to 43 offers Steady Nerves again, as without the per-round option
  assert.notEqual(v.editOffer, null, 'the sheet edit opened no Pick Talent dialog')
  assert.equal(v.editOffer.length, 1)
  assert.match(v.editOffer[0], /Steady Nerves/)
  // Closed without invoking it: Sanity is the typed 43, no Luck spent, and the round's budget as it was
  assert.deepEqual(v.after, { san: 43, luck: 40, stamp: { combatId: v.combatId, round: 1, left: 3 } })
})
