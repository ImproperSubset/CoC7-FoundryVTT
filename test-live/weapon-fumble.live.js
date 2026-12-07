// Live tests of a weapon's fumble, CLAUDE.md's sentences on it: an attack roll that fumbles runs the "When called by external methods" script of each of the weapon's enabled effects once per attack card, once the card is saved, on the client that rolled it or added the die that made it a fumble, with event 'fumble', attacker and weapon, then calls weaponFumbleCoC7; the melee attacker's roll, or any of a ranged card's shots; a defender's roll is not an attack, a malfunction alone is not a fumble, and a roll that is both is one
// Each scenario's weapon carries a recorder script, and every page listens for the weapon hooks, so what each client ran is read from each page. A rule that a page runs nothing is read once the page that does run it has, or, where none does, after a pause of a second, more than the scripts take on the same client
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, Firearms (Handgun) 60, Fighting (Brawl) 50; Live Target, an NPC, Dodge 30. A skill of 50 or more fumbles on 100 only, one under 50 on 96 to 100
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0, then any penalty die's tens
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const results = await runScenarios([
  ['a ranged fumble runs the scripts and the hook once, on the client that rolled it, the card saved first', async t => {
    const { shooter, target } = await t.range()
    const gun = await t.handgun(shooter)
    // 100, a fumble
    const card = await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target], attackDice: [[10, 10], [10, 10]] })
    await t.waitEvents('Test Player 1', 1, { event: 'fumble' })
    await new Promise(resolve => setTimeout(resolve, 1000))
    return { seen: await t.seen(), cardId: card.id, gunId: gun.id }
  }],
  ['a melee attacker roll that fumbles runs the scripts and the hook', async t => {
    const { attacker, target, club } = await t.ring()
    // 100 against Fighting (Brawl) 50
    const { card } = await t.melee({ page: 'Test Player 1', attacker, weapon: club, target, attackDice: [[10, 10], [10, 10]] })
    await t.waitEvents('Test Player 1', 1, { event: 'fumble' })
    await new Promise(resolve => setTimeout(resolve, 1000))
    return { seen: await t.seen(), cardId: card.id, clubId: club.id }
  }],
  ['any shot of a ranged card that fumbles announces the card fumble once', async t => {
    const { shooter, target } = await t.range()
    const gun = await t.handgun(shooter)
    // Three shots, each with a penalty die for firing more than one: 35 (tens 3, units 5, penalty tens 2, the higher kept), then 100 and 100
    const card = await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target], shots: 3, attackDice: [[10, 3], [10, 5], [10, 2], [10, 10], [10, 10], [10, 10], [10, 10], [10, 10], [10, 10]] })
    await t.waitEvents('Test Player 1', 1, { event: 'fumble' })
    await new Promise(resolve => setTimeout(resolve, 1000))
    return { seen: await t.seen(), cardId: card.id, shots: game.messages.get(card.id).flags.CoC7.load.shots.length }
  }],
  ['a penalty die added after the roll that makes it a fumble announces it on the client that added it, once', async t => {
    const { attacker, target, club } = await t.ring()
    // The player's roll: 30, a success
    const { card } = await t.melee({ page: 'Test Player 1', attacker, weapon: club, target, attackDice: [[10, 3], [10, 10]] })
    await new Promise(resolve => setTimeout(resolve, 1000))
    const beforeDie = await t.seen()
    // The Keeper adds a penalty die of tens 00: 00 and 0 make 100, a fumble
    await t.addDie('Keeper', card.id, -1, 10)
    await t.waitEvents('Keeper', 1, { event: 'fumble' })
    // A second penalty die of 00 leaves it 100, the fumble already announced
    await t.addDie('Keeper', card.id, -1, 10)
    await t.waitFor(() => game.messages.get(card.id).flags.CoC7.load.dicePool.penaltyCount === 2)
    await new Promise(resolve => setTimeout(resolve, 1000))
    return { beforeDie, seen: await t.seen(), cardId: card.id, clubId: club.id }
  }],
  ['a defender roll that fumbles is not an attack', async t => {
    const { attacker, target, club } = await t.ring()
    // The player's attack 30, a success; the Keeper's NPC dodges, 100 against Dodge 30, a fumble
    const { targetCard } = await t.melee({ page: 'Test Player 1', attacker, weapon: club, target, attackDice: [[10, 3], [10, 10]], response: 'dodge', responseDice: [[10, 10], [10, 10]] })
    await new Promise(resolve => setTimeout(resolve, 1000))
    const pool = targetCard.flags.CoC7.load.dicePool.rolledDice[0]
    return { seen: await t.seen(), defender: { baseDie: pool.baseDie, unitDie: pool.unitDie, threshold: targetCard.flags.CoC7.load.dicePool.threshold } }
  }],
  ['a malfunction alone is not a fumble, and a roll that is both is one', async t => {
    const { shooter, target } = await t.range()
    const gun = await t.handgun(shooter, { malfunction: 96 })
    // 96: a malfunction, and not a fumble against 60
    const malfunction = await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target], attackDice: [[10, 9], [10, 6]] })
    // 100: a malfunction and a fumble
    const both = await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target], attackDice: [[10, 10], [10, 10]] })
    await t.waitEvents('Test Player 1', 1, { event: 'fumble' })
    await new Promise(resolve => setTimeout(resolve, 1000))
    const shot = id => game.messages.get(id).flags.CoC7.load.shots[0].dicePool.rolledDice[0]
    return { seen: await t.seen(), malfunctionId: malfunction.id, bothId: both.id, rolls: [shot(malfunction.id), shot(both.id)].map(d => [d.baseDie, d.unitDie]) }
  }]
], { players: ['Test Player 1'] })

/**
 * The record the recorder script makes of a fumble, and the hook's record of it
 * @param {object} options
 * @param {string} options.attacker
 * @param {string} options.weapon
 * @param {object} options.card
 * @returns {object} { event, hook }
 */
function fumble ({ attacker, weapon, card }) {
  return {
    event: { effect: 'Live test event recorder', event: 'fumble', attacker, target: null, weapon, damage: null, isCritical: null, actor: null, callbackContext: null, check: null, isSuccess: null, successLevel: null, messageId: null, card },
    // The mark the script set on its this: the hook was given the same object
    hook: { hook: 'weaponFumbleCoC7', event: 'fumble', attacker, target: null, weapon, damage: null, isCritical: null, mark: 'marked' }
  }
}

const NOTHING = { events: [], hooks: [] }

test('a ranged fumble runs the scripts and the hook once, on the client that rolled it, the card saved first', () => {
  const v = scenarioValue(results['a ranged fumble runs the scripts and the hook once, on the client that rolled it, the card saved first'])
  // The card as saved: rolled, its damage not dealt
  const { event, hook } = fumble({ attacker: 'Shooter', weapon: v.gunId, card: { id: v.cardId, as: 'CoC7ChatCombatRanged', damageDealt: false, isDamageInflicted: null, weaponRolled: true, fumbleAnnounced: null } })
  assert.deepEqual(v.seen['Test Player 1'], { events: [event], hooks: [hook] })
  assert.deepEqual(v.seen.Keeper, NOTHING)
})

test('a melee attacker roll that fumbles runs the scripts and the hook', () => {
  const v = scenarioValue(results['a melee attacker roll that fumbles runs the scripts and the hook'])
  // The card as saved, its fumble marked as announced
  const { event, hook } = fumble({ attacker: 'Brawler', weapon: v.clubId, card: { id: v.cardId, as: 'CoC7ChatCombatMelee', damageDealt: null, isDamageInflicted: null, weaponRolled: null, fumbleAnnounced: true } })
  assert.deepEqual(v.seen['Test Player 1'], { events: [event], hooks: [hook] })
  assert.deepEqual(v.seen.Keeper, NOTHING)
})

test('any shot of a ranged card that fumbles announces the card fumble once', () => {
  const v = scenarioValue(results['any shot of a ranged card that fumbles announces the card fumble once'])
  assert.equal(v.shots, 3)
  assert.equal(v.seen['Test Player 1'].events.length, 1)
  assert.equal(v.seen['Test Player 1'].events[0].card.id, v.cardId)
  assert.equal(v.seen['Test Player 1'].hooks.length, 1)
  assert.deepEqual(v.seen.Keeper, NOTHING)
})

test('a penalty die added after the roll that makes it a fumble announces it on the client that added it, once', () => {
  const v = scenarioValue(results['a penalty die added after the roll that makes it a fumble announces it on the client that added it, once'])
  assert.deepEqual(v.beforeDie, { Keeper: NOTHING, 'Test Player 1': NOTHING })
  const { event, hook } = fumble({ attacker: 'Brawler', weapon: v.clubId, card: { id: v.cardId, as: 'CoC7ChatCombatMelee', damageDealt: null, isDamageInflicted: null, weaponRolled: null, fumbleAnnounced: true } })
  assert.deepEqual(v.seen.Keeper, { events: [event], hooks: [hook] })
  assert.deepEqual(v.seen['Test Player 1'], NOTHING)
})

test('a defender roll that fumbles is not an attack', () => {
  const v = scenarioValue(results['a defender roll that fumbles is not an attack'])
  assert.deepEqual(v.defender, { baseDie: 10, unitDie: 10, threshold: 30 })
  assert.deepEqual(v.seen, { Keeper: NOTHING, 'Test Player 1': NOTHING })
})

test('a malfunction alone is not a fumble, and a roll that is both is one', () => {
  const v = scenarioValue(results['a malfunction alone is not a fumble, and a roll that is both is one'])
  assert.deepEqual(v.rolls, [[9, 6], [10, 10]])
  assert.deepEqual(v.seen['Test Player 1'].events.map(e => e.card.id), [v.bothId])
  assert.equal(v.seen['Test Player 1'].hooks.length, 1)
  assert.deepEqual(v.seen.Keeper, NOTHING)
})
