// Live tests of the hh-items pack's Flame Pistol, .hh/docs/flame-pistol.md's section "The Flame Pistol": the penalty die, the magic point a shot, no round spent, and the explosion on a fumble with its Luck roll
// Base numbers, from test-live/fixtures: Live Shooter, Firearms (Handgun) 60, Luck 50, MP 10, HP 12; Live Target, an NPC, HP 12, Luck 40
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0, then any penalty die's tens
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const results = await runScenarios([
  ['the Human wielder effect gives one penalty die, and switched off gives none', async t => {
    const { shooter, target, pistol } = await t.range()
    const shotOf = card => {
      const shot = game.messages.get(card.id).flags.CoC7.load.shots[0]
      return { penaltyCount: shot.dicePool.penaltyCount, rolled: shot.dicePool.rolledDice[0] }
    }
    // Tens 3, units 5, penalty tens 7: the worse tens kept, 75 against 60, a miss
    const human = await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: pistol, targets: [target], attackDice: [[10, 3], [10, 5], [10, 7]] })
    // The Keeper switches the effect off, for a serpent person; tens 3, units 5 and no penalty die: 35, a hit
    await pistol.effects.getName('Human wielder').update({ disabled: true })
    const serpent = await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: pistol, targets: [target], attackDice: [[10, 3], [10, 5]] })
    // A hit is what offers the Roll damage button
    return {
      human: shotOf(human),
      serpent: shotOf(serpent),
      humanDidHit: game.messages.get(human.id).content.includes('data-action="roll-range-damage"'),
      serpentDidHit: game.messages.get(serpent.id).content.includes('data-action="roll-range-damage"')
    }
  }],
  ['each shot spends one magic point', async t => {
    const { shooter, target, pistol } = await t.range()
    const mp = () => game.actors.get(shooter.id).system.attribs.mp.value
    // One shot that misses, 95: 10 - 1 = 9
    await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: pistol, targets: [target], attackDice: [[10, 9], [10, 5], [10, 2]] })
    const single = mp()
    // Three shots in one round, each with the pistol's penalty die and one for firing more than one shot, each 95: 9 - 3 = 6
    await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: pistol, targets: [target], shots: 3, attackDice: [[10, 9], [10, 5], [10, 2], [10, 2], [10, 9], [10, 5], [10, 2], [10, 2], [10, 9], [10, 5], [10, 2], [10, 2]] })
    return { single, three: mp() }
  }],
  ['a shot spends no round and its hit deals damage with none loaded', async t => {
    const { shooter, target, pistol } = await t.range()
    const ammo = () => game.actors.get(shooter.id).items.get(pistol.id).system.ammo
    const before = ammo()
    // 35, a hit; damage 4; the NPC's Luck 21 against 40, a success
    const card = await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: pistol, targets: [target], attackDice: [[10, 3], [10, 5], [10, 2]], damageDice: [[10, 4]], keeperDice: [[10, 2], [10, 1]] })
    const luck = await t.newMessage(m => m.flags.CoC7?.load?.key === 'lck')
    await t.burnResult(target, luck.id, 'success')
    return {
      before,
      after: ammo(),
      bulletsShot: game.messages.get(card.id).flags.CoC7.load.shots[0].bulletsShot,
      hp: game.actors.get(target.id).system.attribs.hp.value
    }
  }],
  ['a fumble explodes the pistol and its wielder rolls Luck against catching fire', async t => {
    // Armour 3 on the wielder, which the explosion ignores
    const { shooter, target, pistol } = await t.range({ shooterChanges: { system: { attribs: { armor: { value: '3' } } } } })
    // All in the player's page, which rolled the fumble: the attack 100 (tens 00, units 0, penalty tens 00), the explosion's 2D10, 3 and 4, then the wielder's Luck 99 against 50, a failure
    await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: pistol, targets: [target], attackDice: [[10, 10], [10, 10], [10, 10], [10, 3], [10, 4], [10, 9], [10, 9]], holdDice: true })
    const explosion = await t.newMessage(m => m.flavor === 'Flame Pistol explodes')
    const luck = await t.newMessage(m => m.flags.CoC7?.load?.callbackContext === 'burn-2-' + shooter.uuid)
    // The player's own investigator's Luck waits for the player's Roll (diary decision 2026-12-10: Burn's Luck on a player's investigator held for the player's Roll)
    await t.clickCard('Test Player 1', luck.id, 'button[data-action="rollCheckCard"]')
    const record = await t.burnResult(shooter, luck.id, 'failure', 'Test Player 1')
    await t.rolled('Test Player 1')
    return {
      explosion: { total: explosion.rolls[0].total, author: explosion.author.name },
      hp: game.actors.get(shooter.id).system.attribs.hp.value,
      mp: game.actors.get(shooter.id).system.attribs.mp.value,
      luck: { author: luck.author.name, whisper: luck.whisper.length },
      record,
      fires: t.fires(shooter).map(f => f.burn.amount),
      targetHp: game.actors.get(target.id).system.attribs.hp.value
    }
  }]
], { players: ['Test Player 1'] })

test('the Human wielder effect gives one penalty die, and switched off gives none', () => {
  const v = scenarioValue(results['the Human wielder effect gives one penalty die, and switched off gives none'])
  assert.equal(v.human.penaltyCount, 1)
  assert.deepEqual(v.human.rolled.penaltyDice, [7])
  assert.equal(v.humanDidHit, false)
  assert.equal(v.serpent.penaltyCount, 0)
  assert.deepEqual(v.serpent.rolled.penaltyDice, [])
  assert.equal(v.serpentDidHit, true)
})

test('each shot spends one magic point', () => {
  const v = scenarioValue(results['each shot spends one magic point'])
  assert.equal(v.single, 9)
  assert.equal(v.three, 6)
})

test('a shot spends no round and its hit deals damage with none loaded', () => {
  const v = scenarioValue(results['a shot spends no round and its hit deals damage with none loaded'])
  assert.equal(v.before, 0)
  assert.equal(v.after, 0)
  assert.equal(v.bulletsShot, 1)
  // 12 - 4
  assert.equal(v.hp, 8)
})

test('a fumble explodes the pistol and its wielder rolls Luck against catching fire', () => {
  const v = scenarioValue(results['a fumble explodes the pistol and its wielder rolls Luck against catching fire'])
  // 2D10: 3 + 4
  assert.deepEqual(v.explosion, { total: 7, author: 'Test Player 1' })
  // 12 - 7, armour 3 ignored
  assert.equal(v.hp, 5)
  // The shot's magic point: 10 - 1
  assert.equal(v.mp, 9)
  // The player owns the wielder, so the player's page rolls its Luck, and the card is public; the first burn 2, the least 2D10 rolls
  assert.deepEqual(v.luck, { author: 'Test Player 1', whisper: 0 })
  assert.deepEqual(v.record, { result: 'failure', amount: 2, coveredBy: null })
  assert.deepEqual(v.fires, [2])
  assert.equal(v.targetHp, 12)
})
