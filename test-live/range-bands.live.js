// Live tests of the range bands, read from the pistol and shotgun cases of test/chat-combat-ranged.test.js: the ranged card measures the range from the tokens; a firearm other than a shotgun is Regular at normal range, Hard at long range (up to twice its range) and Extreme at extreme range (up to four times), its damage the same; a shotgun is Regular at every band, up to the long and extreme ranges it states, and deals each band's own damage
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, DEX 50, so point blank is 50/15 = 3.3 yards, Firearms (Handgun) 60: Hard 30, Extreme 12; the scene's squares are 1 yard
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

// What a shot's card measured, the d100 it rolled, and the damage it rolled, a damage roll showing the shot hit, from the card's saved data
const shot = load => {
  const target = load.targets[0]
  return {
    band: ['baseRange', 'longRange', 'extremeRange', 'outOfRange'].find(key => target[key]),
    difficulty: load.shots[0].dicePool.difficulty,
    roll: load.shots[0].dicePool.rolledDice[0].baseDie * 10 + load.shots[0].dicePool.rolledDice[0].unitDie,
    damage: load.damage.map(row => ({ isCritical: row.isCritical, formula: row.parts[0].formula, total: row.parts[0].total }))
  }
}

const results = await runScenarios([
  // Source: Keeper Rulebook v1.9, p. 112, "Range and Firearms Difficulty Levels": within the base range Regular, long range (up to twice) Hard, very long range (up to four times) Extreme, the system's extreme range; at very long range an impale only on a critical (01)
  ['a pistol is Regular at normal range, Hard at long range and Extreme at extreme range, its damage the same', async t => {
    const shooter = await t.spawn('Live Shooter', { name: 'Shooter', at: { x: 1, y: 2 } })
    // A pistol of range 4: long up to 8 yards, extreme up to 16; targets 4, 7 and 13 yards off
    const gun = await t.handgun(shooter, { range: { normal: { value: 4 } } })
    const near = await t.spawn('Live Target', { name: 'Near', at: { x: 5, y: 2 } })
    const far = await t.spawn('Live Target', { name: 'Far', at: { x: 8, y: 2 } })
    const distant = await t.spawn('Live Target', { name: 'Distant', at: { x: 14, y: 2 } })
    // 25 and 25, Hard successes, and 11, an Extreme success, each dealing 1D10, 7
    const shots = {}
    for (const [name, target, roll] of [['near', near, [[10, 2], [10, 5]]], ['far', far, [[10, 2], [10, 5]]], ['distant', distant, [[10, 1], [10, 1]]]]) {
      shots[name] = (await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target], attackDice: roll, damageDice: [[10, 7]] })).flags.CoC7.load
    }
    return shots
  }],
  // Source: Keeper Rulebook v1.9, p. 65, "Rifle/Shotgun": a shotgun's chance to hit does not decrease with range, but its damage does; p. 403, the Weapons Table: the 12-gauge shotgun deals 4D6/2D6/1D6 at its three ranges (10/20/50 yards there; this shotgun's ranges are shorter, to fit the test scene)
  ['a shotgun is Regular at every band and deals the damage of the band it hits at', async t => {
    const shooter = await t.spawn('Live Shooter', { name: 'Shooter', at: { x: 1, y: 2 } })
    // A shotgun of 4D6 to 5 yards, 2D6 to 10 and 1D6 to 15; targets 4, 9 and 14 yards off
    const shotgun = await t.handgun(shooter, { range: { normal: { value: 5, damage: '4D6' }, long: { value: 10, damage: '2D6' }, extreme: { value: 15, damage: '1D6' } }, properties: { shotgun: true } })
    const near = await t.spawn('Live Target', { name: 'Near', at: { x: 5, y: 2 } })
    const far = await t.spawn('Live Target', { name: 'Far', at: { x: 10, y: 2 } })
    const distant = await t.spawn('Live Target', { name: 'Distant', at: { x: 15, y: 2 } })
    // 25 each, a Hard success; damage 1+2+3+4 = 10, 5+6 = 11 and 6
    const shots = {}
    for (const [name, target, damage] of [['near', near, [[6, 1], [6, 2], [6, 3], [6, 4]]], ['far', far, [[6, 5], [6, 6]]], ['distant', distant, [[6, 6]]]]) {
      shots[name] = (await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: shotgun, targets: [target], attackDice: [[10, 2], [10, 5]], damageDice: damage })).flags.CoC7.load
    }
    return shots
  }]
], { players: ['Test Player 1'] })

test('a pistol is Regular at normal range, Hard at long range and Extreme at extreme range, its damage the same', () => {
  const v = scenarioValue(results['a pistol is Regular at normal range, Hard at long range and Extreme at extreme range, its damage the same'])
  // Difficulty: 1 Regular, 2 Hard, 3 Extreme; 25 a hit against Regular 60 and Hard 30
  assert.deepEqual(shot(v.near), { band: 'baseRange', difficulty: 1, roll: 25, damage: [{ isCritical: false, formula: '1D10', total: 7 }] })
  assert.deepEqual(shot(v.far), { band: 'longRange', difficulty: 2, roll: 25, damage: [{ isCritical: false, formula: '1D10', total: 7 }] })
  // 11, a hit against Extreme 12, which at extreme range does not impale
  assert.deepEqual(shot(v.distant), { band: 'extremeRange', difficulty: 3, roll: 11, damage: [{ isCritical: false, formula: '1D10', total: 7 }] })
})

test('a shotgun is Regular at every band and deals the damage of the band it hits at', () => {
  const v = scenarioValue(results['a shotgun is Regular at every band and deals the damage of the band it hits at'])
  assert.deepEqual(shot(v.near), { band: 'baseRange', difficulty: 1, roll: 25, damage: [{ isCritical: false, formula: '4D6', total: 10 }] })
  assert.deepEqual(shot(v.far), { band: 'longRange', difficulty: 1, roll: 25, damage: [{ isCritical: false, formula: '2D6', total: 11 }] })
  assert.deepEqual(shot(v.distant), { band: 'extremeRange', difficulty: 1, roll: 25, damage: [{ isCritical: false, formula: '1D6', total: 6 }] })
})
