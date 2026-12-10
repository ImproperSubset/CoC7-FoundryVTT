// Live tests of Hanging On, CLAUDE.md's paragraph on it: Avoid Unconsciousness's spend sets Hanging On, a card at each of the hero's turn starts asks the doubled cost, paid on the card or by the sheet's button, a card left unpaid when the turn passes, or one the hero has not the Luck for, lets the hero fall unconscious, and losing Hanging On, by that fall, the Keeper's hand or the combat's end, resets the cost (diary decision 2026-12-09: Hanging On to consciousness) (diary decision 2026-12-09: a combat's end removes Hanging On) (diary decision 2026-12-09: the sheet's Avoid Unconsciousness button starts no Hanging On)
// Source: Pulp Cthulhu v1.7, p. 61, Avoiding Unconsciousness: "spend 1 Luck point to remain conscious until the end of the current round. For each successive round thereafter ... the cost doubles—2, 4, 8, 16 ... and should be spent at the start of each round"; "As soon as their Luck points run out or if they no longer wish to spend Luck, they immediately fall unconscious"; Jake spends 1, 2 and 4, then "doesn't spend Luck points, and automatically falls unconscious". The fork asks at the start of the hero's own turn. Pulp Cthulhu p. 66, Ignore Major Wounds, for the knockout: 8 on 8 to zero, dying and unconscious
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, Luck 50; the hero, an investigator spawned from it with CON 75 and SIZ 75, 15 hit points, as Harvey of Keeper Rulebook p. 120
// The Keeper moves the combat on by the combat tracker's Next Turn and ends it by its End Combat, real clicks on the Keeper's page
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const SCENARIOS = {
  jake: 'Jake of Pulp Cthulhu p. 61: 1 Luck on the damage card, 2 and 4 on his turns\' cards, then the next left unpaid, and he falls unconscious when his turn passes, the cost back at 1',
  sheetPays: 'the player\'s Avoid Unconsciousness button on the hero\'s sheet pays the turn\'s card left unpaid',
  noLuck: 'a hero without the Luck for the cost falls unconscious at his turn\'s start, the card showing the lapse with no button',
  keeperRemoves: 'the Keeper removing Hanging On by hand resets the cost to 1',
  combatEnds: 'the combat\'s end removes Hanging On, resetting the cost, and sets no Unconscious'
}

const results = await runScenarios([
  [SCENARIOS.jake, async t => {
    const hero = await t.hangingOnCombat('Jake')
    const afterDamageCard = { hangingOn: hero.hangingOn(), cost: hero.cost(), luck: hero.luck() }
    const paid = []
    for (const round of [1, 2]) {
      // The attacker's turn ends, Jake's starts
      await t.nextTurn(hero.combat)
      const card = await hero.card(round)
      const offered = await t.offeredSpends('Test Player 1', card.id)
      const maker = await t.luckSpend(card.id, 'avoidUnconsciousness')
      // Jake's turn ends, the attacker's of the next round starts
      await t.nextTurn(hero.combat)
      paid.push({ round, cost: card.flags.CoC7.load.cost, offered, maker, luck: hero.luck(), next: hero.cost(), hangingOn: hero.hangingOn(), ...t.conditionsOf(hero.target) })
    }
    await t.nextTurn(hero.combat)
    const unpaid = await hero.card(3)
    const offered = await t.offeredSpends('Test Player 1', unpaid.id)
    // Jake's turn passes with the card unpaid
    await t.nextTurn(hero.combat)
    await t.waitConditions(hero.target, ['dying', 'unconscious'])
    await t.waitFor(() => hero.cost() === 1)
    return {
      afterDamageCard,
      paid,
      unpaid: { cost: unpaid.flags.CoC7.load.cost, offered, result: game.messages.get(unpaid.id).flags.CoC7.load.result, after: await t.offeredSpends('Test Player 1', unpaid.id) },
      luck: hero.luck(),
      cost: hero.cost(),
      hangingOn: hero.hangingOn(),
      ...t.conditionsOf(hero.target),
      turnCards: t.newMessages(m => m.flags.CoC7?.load?.as === 'CoC7HangingOn').length
    }
  }],
  [SCENARIOS.sheetPays, async t => {
    const hero = await t.hangingOnCombat('Jake Pays')
    await t.nextTurn(hero.combat)
    const card = await hero.card(1)
    const actor = game.actors.get(hero.target.id)
    await t.clickSheet('Test Player 1', actor, 'a[data-group="primary"][data-tab="possessions"]')
    await t.clickSheet('Test Player 1', actor, 'button[data-action="useLuckAvoidUnconsciousness"]')
    await t.waitFor(() => game.messages.get(card.id).flags.CoC7.load.result === 'paid')
    // His turn passes with the card paid
    await t.nextTurn(hero.combat)
    return { luck: hero.luck(), cost: hero.cost(), hangingOn: hero.hangingOn(), ...t.conditionsOf(hero.target), after: await t.offeredSpends('Test Player 1', card.id) }
  }],
  [SCENARIOS.noLuck, async t => {
    const hero = await t.hangingOnCombat('Jake Spent')
    // 1 Luck left after the damage card's 1, against a cost of 2
    await game.actors.get(hero.target.id).update({ 'system.attribs.lck.value': 1 })
    await t.nextTurn(hero.combat)
    const card = await hero.card(1)
    await t.waitConditions(hero.target, ['dying', 'unconscious'])
    await t.waitFor(() => hero.cost() === 1)
    return { result: game.messages.get(card.id).flags.CoC7.load.result, offered: await t.offeredSpends('Test Player 1', card.id), luck: hero.luck(), cost: hero.cost(), hangingOn: hero.hangingOn(), ...t.conditionsOf(hero.target) }
  }],
  [SCENARIOS.keeperRemoves, async t => {
    const hero = await t.hangingOnCombat('Jake Released')
    const before = hero.cost()
    const actor = game.actors.get(hero.target.id)
    const effect = actor.effects.find(e => e.statuses.has('hangingOn'))
    // The delete control of the effect on the sheet's Effects tab
    await t.clickSheet('Keeper', actor, 'a[data-group="primary"][data-tab="activeEffects"]')
    await t.clickSheet('Keeper', actor, 'li.item[data-effect-uuid="' + effect.uuid + '"] a.effect-control[data-action="delete"]')
    await t.waitFor(() => !hero.hangingOn() && hero.cost() === 1)
    return { before, cost: hero.cost(), hangingOn: hero.hangingOn(), ...t.conditionsOf(hero.target) }
  }],
  [SCENARIOS.combatEnds, async t => {
    const hero = await t.hangingOnCombat('Jake Safe')
    await t.nextTurn(hero.combat)
    const card = await hero.card(1)
    await t.endCombat(hero.combat)
    await t.waitFor(() => !hero.hangingOn() && hero.cost() === 1)
    return { cost: hero.cost(), luck: hero.luck(), hangingOn: hero.hangingOn(), ...t.conditionsOf(hero.target), offered: await t.offeredSpends('Test Player 1', card.id) }
  }]
], { players: ['Test Player 1'] })

test(SCENARIOS.jake, () => {
  const v = scenarioValue(results[SCENARIOS.jake])
  // 50 - 1, the next cost doubled
  assert.deepEqual(v.afterDamageCard, { hangingOn: true, cost: 2, luck: 49 })
  // The Keeper's page made each turn's card, so the player's payment is made there
  assert.deepEqual(v.paid, [
    { round: 1, cost: 2, offered: ['avoidUnconsciousness'], maker: 'Keeper', luck: 47, next: 4, hangingOn: true, statuses: ['dying', 'hangingOn'], conditions: ['dying'] },
    { round: 2, cost: 4, offered: ['avoidUnconsciousness'], maker: 'Keeper', luck: 43, next: 8, hangingOn: true, statuses: ['dying', 'hangingOn'], conditions: ['dying'] }
  ])
  assert.deepEqual(v.unpaid, { cost: 8, offered: ['avoidUnconsciousness'], result: 'lapsed', after: [] })
  // 50 - 1 - 2 - 4, nothing spent on the card left unpaid
  assert.equal(v.luck, 43)
  assert.equal(v.cost, 1)
  assert.equal(v.hangingOn, false)
  assert.deepEqual(v.statuses, ['dying', 'unconscious'])
  assert.deepEqual(v.conditions, ['dying', 'unconscious'])
  // No card offers Avoid Unconsciousness on the fall
  assert.equal(v.turnCards, 3)
})

test(SCENARIOS.sheetPays, () => {
  const v = scenarioValue(results[SCENARIOS.sheetPays])
  // 50 - 1 - 2, the next cost doubled
  assert.equal(v.luck, 47)
  assert.equal(v.cost, 4)
  assert.equal(v.hangingOn, true)
  assert.deepEqual(v.statuses, ['dying', 'hangingOn'])
  assert.deepEqual(v.after, [])
})

test(SCENARIOS.noLuck, () => {
  const v = scenarioValue(results[SCENARIOS.noLuck])
  assert.equal(v.result, 'lapsed')
  assert.deepEqual(v.offered, [])
  // Nothing spent on a cost he could not pay
  assert.equal(v.luck, 1)
  assert.equal(v.cost, 1)
  assert.equal(v.hangingOn, false)
  assert.deepEqual(v.statuses, ['dying', 'unconscious'])
})

test(SCENARIOS.keeperRemoves, () => {
  const v = scenarioValue(results[SCENARIOS.keeperRemoves])
  assert.equal(v.before, 2)
  assert.equal(v.cost, 1)
  assert.equal(v.hangingOn, false)
  assert.deepEqual(v.statuses, ['dying'])
})

test(SCENARIOS.combatEnds, () => {
  const v = scenarioValue(results[SCENARIOS.combatEnds])
  assert.equal(v.cost, 1)
  assert.equal(v.luck, 49)
  assert.equal(v.hangingOn, false)
  assert.deepEqual(v.statuses, ['dying'])
  assert.deepEqual(v.conditions, ['dying'])
  assert.deepEqual(v.offered, [])
})
