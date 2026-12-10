// Live tests of Hanging On, CLAUDE.md's paragraph on it: Avoid Unconsciousness's spend sets Hanging On, a card at each of the hero's turn starts asks the doubled cost, a card left unpaid when the turn passes lets the hero fall unconscious, and losing Hanging On, by that fall, the Keeper's hand or the combat's end, resets the cost (diary decision 2026-12-09: Hanging On to consciousness) (diary decision 2026-12-09: a combat's end removes Hanging On)
// Source: Pulp Cthulhu v1.7, p. 61, Avoiding Unconsciousness: "spend 1 Luck point to remain conscious until the end of the current round. For each successive round thereafter ... the cost doubles—2, 4, 8, 16 ... and should be spent at the start of each round"; "As soon as their Luck points run out or if they no longer wish to spend Luck, they immediately fall unconscious"; Jake spends 1, 2 and 4, then "doesn't spend Luck points, and automatically falls unconscious". The fork asks at the start of the hero's own turn. Pulp Cthulhu p. 66, Ignore Major Wounds, for the knockout: 8 on 8 to zero, dying and unconscious
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, Luck 50; the hero, an investigator spawned from it with CON 75 and SIZ 75, 15 hit points, as Harvey of Keeper Rulebook p. 120
// The Keeper moves the combat on by Combat's own nextTurn, as burn.live.js does
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const SCENARIOS = {
  jake: 'Jake of Pulp Cthulhu p. 61: 1 Luck on the damage card, 2 and 4 on his turns\' cards, then the next left unpaid, and he falls unconscious when his turn passes, the cost back at 1',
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
      await hero.combat.nextTurn()
      const card = await hero.card(round)
      const offered = await t.offeredSpends('Test Player 1', card.id)
      const maker = await t.luckSpend(card.id, 'avoidUnconsciousness')
      // Jake's turn ends, the attacker's of the next round starts
      await hero.combat.nextTurn()
      paid.push({ round, cost: card.flags.CoC7.load.cost, offered, maker, luck: hero.luck(), next: hero.cost(), hangingOn: hero.hangingOn(), ...t.conditionsOf(hero.target) })
    }
    await hero.combat.nextTurn()
    const unpaid = await hero.card(3)
    const offered = await t.offeredSpends('Test Player 1', unpaid.id)
    // Jake's turn passes with the card unpaid
    await hero.combat.nextTurn()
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
  [SCENARIOS.keeperRemoves, async t => {
    const hero = await t.hangingOnCombat('Jake Released')
    const before = hero.cost()
    // Entered below the control: the Keeper removes the status from the token's HUD on the canvas, which the pages do not draw, so the actor's own toggleStatusEffect is called, as the HUD calls it
    await game.actors.get(hero.target.id).toggleStatusEffect('hangingOn', { active: false })
    await t.waitFor(() => !hero.hangingOn() && hero.cost() === 1)
    return { before, cost: hero.cost(), hangingOn: hero.hangingOn(), ...t.conditionsOf(hero.target) }
  }],
  [SCENARIOS.combatEnds, async t => {
    const hero = await t.hangingOnCombat('Jake Safe')
    await hero.combat.nextTurn()
    const card = await hero.card(1)
    // End Combat's own action once the Keeper confirms it
    await hero.combat.delete()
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
