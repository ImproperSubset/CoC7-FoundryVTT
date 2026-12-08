// Live tests of the bonus and penalty dice a weapon's own effects give, read from test/weapon-bonus-dice.test.js: an enabled effect of the weapon, not applied to the actor, that adds -1 to system.bonusDice starts a melee card with a penalty die, and the ranged and melee cards name the effect beside it
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, Fighting (Brawl) 50, Firearms (Handgun) 60
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0, then a tens die for each bonus or penalty die
// Entered below the control: the effects are made in code, as the setup; the rule under test is the dice and the name on the card the player's click opens
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const results = await runScenarios([
  // Source: Keeper Rulebook v1.9, p. 91, "Bonus and Penalty Dice": for a penalty die roll an extra tens die and take the worse result. The die set by the weapon's own effect, and its name on the card: the fork's, diary decisions 2026-11-23 "a weapon's own Active Effects" and "weapon effects named on the combat cards"
  ['a melee card starts with the penalty die of the weapon effect and names it', async t => {
    const bruiser = await t.spawn('Live Shooter', { name: 'Bruiser', at: { x: 2, y: 2 } })
    const target = await t.spawn('Live Target', { name: 'Mark', at: { x: 3, y: 2 } })
    const club = await t.fist(bruiser, { name: 'Club' })
    await t.weaponEffect(club, 'Cracked haft', -1)
    const first = await t.openAttack({ page: 'Test Player 1', attacker: bruiser, weapon: club, targets: [target] })
    const opened = await t.meleeCard(first.id)
    // The player rolls: 35 and the penalty die's 75, the worse kept, 75 against 50, a failure
    await t.dice('Test Player 1', [[10, 3], [10, 5], [10, 7]])
    await t.clickCard('Test Player 1', first.id, 'button[data-action="attackerRoll"]')
    await t.waitFor(() => game.messages.get(first.id).flags.CoC7.load.dicePool.rolledDice[0]?.rolled)
    await t.rolled('Test Player 1')
    const pool = game.messages.get(first.id).flags.CoC7.load.dicePool
    return { opened, rolled: { penaltyCount: pool.penaltyCount, rolledDice: pool.rolledDice[0] } }
  }],
  // Source: as above, on the ranged card
  ['a ranged card takes the penalty die of the weapon effect and names it', async t => {
    const shooter = await t.spawn('Live Shooter', { name: 'Shooter', at: { x: 2, y: 2 } })
    const target = await t.spawn('Live Target', { name: 'Mark', at: { x: 6, y: 2 } })
    const pistol = await t.handgun(shooter)
    await t.weaponEffect(pistol, 'Bent sights', -1)
    // The card as it opens, before the roll, which shows the target's pills
    const card = await t.openAttack({ page: 'Test Player 1', attacker: shooter, weapon: pistol, targets: [target] })
    await t.drawn('Keeper', card.id)
    const tags = [...document.querySelectorAll('#chat .chat-message[data-message-id="' + card.id + '"] .tag')].map(tag => tag.textContent.trim())
    // The player rolls: 35 and the penalty die's 75, the worse kept, 75 against 60, a miss
    await t.dice('Test Player 1', [[10, 3], [10, 5], [10, 7]])
    await t.clickCard('Test Player 1', card.id, '[data-action="range-initiator-roll"]')
    await t.waitFor(() => game.messages.get(card.id).flags.CoC7.load.weaponRolled)
    await t.rolled('Test Player 1')
    const shot = game.messages.get(card.id).flags.CoC7.load.shots[0].dicePool
    return { penaltyCount: shot.penaltyCount, rolledDice: shot.rolledDice[0], tags }
  }]
], { players: ['Test Player 1'] })

test('a melee card starts with the penalty die of the weapon effect and names it', () => {
  const v = scenarioValue(results['a melee card starts with the penalty die of the weapon effect and names it'])
  assert.equal(v.opened.finalPoolModifier, -1)
  assert.equal(v.opened.tags.filter(tag => tag === 'Cracked haft').length, 1)
  assert.equal(v.rolled.penaltyCount, 1)
  assert.deepEqual([v.rolled.rolledDice.baseDie, v.rolled.rolledDice.unitDie, v.rolled.rolledDice.penaltyDice], [3, 5, [7]])
})

test('a ranged card takes the penalty die of the weapon effect and names it', () => {
  const v = scenarioValue(results['a ranged card takes the penalty die of the weapon effect and names it'])
  assert.equal(v.penaltyCount, 1)
  assert.deepEqual([v.rolledDice.baseDie, v.rolledDice.unitDie, v.rolledDice.penaltyDice], [3, 5, [7]])
  assert.ok(v.tags.includes('Bent sights'))
  assert.ok(v.tags.includes('Penalty Dice: 1'))
})
