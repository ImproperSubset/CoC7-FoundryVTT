// Live tests of a weapon's own attack cost, CLAUDE.md's paragraph on a skill's cost: a weapon's own effects set its attack costs, an Override change of system.attackCost.<key>, spent on the attacker's roll; in melee, the defender's roll spends none. A ranged weapon's cost, a shot's magic point, is in flame-pistol.live.js
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, Fighting (Brawl) 50, MP 10; Live Target, an NPC
// Dice: [faces, face]; a cost's die is rolled before the d100; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const results = await runScenarios([
  ['a melee attack spends its weapon cost on the attacker roll, and the defender roll none', async t => {
    const { attacker, target, club } = await t.ring()
    // Each club's own effect costs 1D3 magic points an attack
    const cost = { name: 'Hungry club', transfer: false, disabled: false, changes: [{ key: 'system.attackCost.mp', mode: CONST.ACTIVE_EFFECT_MODES.OVERRIDE, value: '1D3' }] }
    await club.createEmbeddedDocuments('ActiveEffect', [cost])
    // The NPC, given 10 magic points and Fighting (Brawl) 25, fights back with a cudgel of the same cost
    const npc = game.actors.get(target.id)
    await npc.update({ 'system.attribs.mp.value': 10 })
    const [brawl] = await npc.createEmbeddedDocuments('Item', [{ name: 'Fighting (Brawl)', type: 'skill', system: { base: '25', skillName: 'Brawl', specialization: 'Fighting', properties: { special: true, fighting: true, combat: true } } }])
    const [targetClub] = await npc.createEmbeddedDocuments('Item', [{ name: 'Cudgel', type: 'weapon', system: { skill: { main: { id: brawl.id, name: brawl.name } }, range: { normal: { damage: '1D6' } }, properties: { rngd: false } } }])
    await targetClub.createEmbeddedDocuments('ActiveEffect', [cost])
    const mp = actor => game.actors.get(actor.id).system.attribs.mp.value
    // The player's attack: 1D3 2, 10 - 2 = 8, then 30; the Keeper fights back with the cudgel: 77, no die for its cost
    const { card, targetCard } = await t.melee({ page: 'Test Player 1', attacker, weapon: club, target, attackDice: [[3, 2], [10, 3], [10, 10]], response: 'fightBack', responseWeapon: targetClub, responseDice: [[10, 7], [10, 7]] })
    return {
      attacker: mp(attacker),
      target: mp(target),
      attackerSpent: card.flags.CoC7.load.costsSpent?.length ?? 0,
      targetSpent: targetCard.flags.CoC7.load.costsSpent?.length ?? 0,
      foughtBackWith: targetCard.flags.CoC7.load.itemUuid === targetClub.uuid
    }
  }]
], { players: ['Test Player 1'] })

test('a melee attack spends its weapon cost on the attacker roll, and the defender roll none', () => {
  const v = scenarioValue(results['a melee attack spends its weapon cost on the attacker roll, and the defender roll none'])
  assert.deepEqual(v, { attacker: 8, target: 10, attackerSpent: 1, targetSpent: 0, foughtBackWith: true })
})
