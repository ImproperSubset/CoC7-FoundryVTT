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
  }],
  // Source: no rulebook's: a weapon's own cost is the fork's, diary decision 2026-12-05 "weapon costs set by weapon effects": each attack roll spends it once, so a burst and a full-auto volley, one d100 each, pay once. Keeper Rulebook v1.9, p. 114, a burst of 2 or 3 bullets, and a volley of the skill divided by 10, never fewer than 3
  ['a burst and a full-auto volley each spend the weapon cost once', async t => {
    const { shooter, target } = await t.range({ shooterChanges: { system: { attribs: { mp: { value: 10 } } } } })
    const gun = await t.handgun(shooter, { usesPerRound: { burst: '3' }, properties: { brst: true, auto: true } })
    await gun.createEmbeddedDocuments('ActiveEffect', [{ name: 'Hungry gun', transfer: false, disabled: false, changes: [{ key: 'system.attackCost.mp', mode: CONST.ACTIVE_EFFECT_MODES.OVERRIDE, value: '1' }] }])
    const mp = () => game.actors.get(shooter.id).system.attribs.mp.value
    // A burst of 3: 35
    const burst = await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target], burst: true, attackDice: [[10, 3], [10, 5]] })
    const afterBurst = mp()
    // A full-auto volley, which the player switches on and fires: 35
    const card = await t.openAttack({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target] })
    await t.clickCard('Test Player 1', card.id, '[data-action="toggleValue"][data-set="fullAuto"]')
    await t.waitFor(() => game.messages.get(card.id).flags.CoC7.load.fullAuto)
    await t.clickCard('Test Player 1', card.id, '[data-action="range-initiator-shoot"]')
    await t.waitFor(() => game.messages.get(card.id).flags.CoC7.load.shots.length === 1)
    await t.dice('Test Player 1', [[10, 3], [10, 5]])
    await t.clickCard('Test Player 1', card.id, '[data-action="range-initiator-roll"]')
    await t.waitFor(() => game.messages.get(card.id).flags.CoC7.load.weaponRolled)
    await t.rolled('Test Player 1')
    const bullets = message => game.messages.get(message.id).flags.CoC7.load.shots.map(s => s.bulletsShot)
    return { burst: bullets(burst), afterBurst, volley: bullets(card), afterVolley: mp() }
  }],
  // Source: as above, and Keeper Rulebook v1.9, p. 176: Magic points short come from hit points. A second click while the offer is open is a player's slip, which the fork's shared spending ignores, diary decision 2026-12-05 "weapon costs set by weapon effects"
  ['a second click on the roll while the hit points offer is open spends and rolls once', async t => {
    const { shooter, target } = await t.range({ shooterChanges: { system: { attribs: { mp: { value: 0 } } } } })
    const gun = await t.handgun(shooter)
    await gun.createEmbeddedDocuments('ActiveEffect', [{ name: 'Hungry gun', transfer: false, disabled: false, changes: [{ key: 'system.attackCost.mp', mode: CONST.ACTIVE_EFFECT_MODES.OVERRIDE, value: '2' }] }])
    const card = await t.openAttack({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target] })
    // 35, for one roll only: a second roll draws a die beyond these and throws
    await t.dice('Test Player 1', [[10, 3], [10, 5]])
    await t.clickCard('Test Player 1', card.id, '[data-action="range-initiator-roll"]')
    await t.inPage('Test Player 1', () => globalThis.liveTest.waitFor(() => document.querySelector('.application.dialog button[data-action="proceed"]')))
    // The player clicks Roll again, then proceeds
    await t.clickCard('Test Player 1', card.id, '[data-action="range-initiator-roll"]')
    await t.click('Test Player 1', '.application.dialog button[data-action="proceed"]')
    await t.waitFor(() => game.messages.get(card.id).flags.CoC7.load.weaponRolled)
    await t.inPage('Test Player 1', () => globalThis.liveTest.waitFor(() => !document.querySelector('.application.dialog')))
    await t.rolled('Test Player 1')
    const actor = game.actors.get(shooter.id)
    return { mp: actor.system.attribs.mp.value, hp: actor.system.attribs.hp.value, ammo: actor.items.get(gun.id).system.ammo, shots: game.messages.get(card.id).flags.CoC7.load.shots.length }
  }],
  // Source: as above: the offer cancelled, the roll is not made, so no round is fired
  ['cancelling the hit points offer on a shot spends no round and leaves the card to roll', async t => {
    const { shooter, target } = await t.range({ shooterChanges: { system: { attribs: { mp: { value: 0 } } } } })
    const gun = await t.handgun(shooter)
    await gun.createEmbeddedDocuments('ActiveEffect', [{ name: 'Hungry gun', transfer: false, disabled: false, changes: [{ key: 'system.attackCost.mp', mode: CONST.ACTIVE_EFFECT_MODES.OVERRIDE, value: '2' }] }])
    const card = await t.openAttack({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target] })
    // The dice a roll would draw are given, 35, so a roll made all the same draws them
    await t.dice('Test Player 1', [[10, 3], [10, 5]])
    await t.clickCard('Test Player 1', card.id, '[data-action="range-initiator-roll"]')
    await t.click('Test Player 1', '.application.dialog button[data-action="cancel"]')
    await t.inPage('Test Player 1', () => globalThis.liveTest.waitFor(() => !document.querySelector('.application.dialog')))
    // Time for a roll made all the same to be saved; the dice are put back here, not by t.rolled, which holds every face given to be drawn: here none is to be
    await new Promise(resolve => setTimeout(resolve, 1000))
    const drawn = (await t.inPage('Test Player 1', () => globalThis.liveTest.releaseDice())).drawn.length
    const actor = game.actors.get(shooter.id)
    const load = game.messages.get(card.id).flags.CoC7.load
    return { drawn, hp: actor.system.attribs.hp.value, ammo: actor.items.get(gun.id).system.ammo, rolled: load.weaponRolled ?? false, canRoll: !!document.querySelector('#chat .chat-message[data-message-id="' + card.id + '"] [data-action="range-initiator-roll"]') }
  }]
], { players: ['Test Player 1'] })

test('a melee attack spends its weapon cost on the attacker roll, and the defender roll none', () => {
  const v = scenarioValue(results['a melee attack spends its weapon cost on the attacker roll, and the defender roll none'])
  assert.deepEqual(v, { attacker: 8, target: 10, attackerSpent: 1, targetSpent: 0, foughtBackWith: true })
})

test('a burst and a full-auto volley each spend the weapon cost once', () => {
  const v = scenarioValue(results['a burst and a full-auto volley each spend the weapon cost once'])
  // The burst fires 3 of the 6 loaded; Firearms (Handgun) 60 makes a volley of 6, which fires the 3 left, as a weapon fires until its ammunition runs out (p. 114); 10 - 1, then 9 - 1
  assert.deepEqual(v, { burst: [3], afterBurst: 9, volley: [3], afterVolley: 8 })
})

test('a second click on the roll while the hit points offer is open spends and rolls once', () => {
  const v = scenarioValue(results['a second click on the roll while the hit points offer is open spends and rolls once'])
  // 2 magic points short: 12 - 2 hit points; one round of 6
  assert.deepEqual(v, { mp: 0, hp: 10, ammo: 5, shots: 1 })
})

test('cancelling the hit points offer on a shot spends no round and leaves the card to roll', () => {
  const v = scenarioValue(results['cancelling the hit points offer on a shot spends no round and leaves the card to roll'])
  assert.deepEqual(v, { drawn: 0, hp: 12, ammo: 6, rolled: false, canRoll: true })
})
