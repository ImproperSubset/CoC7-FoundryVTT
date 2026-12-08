// Live tests of the Pulp Prone rule, read from test/prone.test.js, test/rule-settings.test.js and the pistol's prone cases in test/chat-combat-ranged.test.js: with the rule on, a firearms attack on a prone target beyond point blank range takes a penalty die, a prone shooter gains a bonus die, a Fighting attack on a prone target gains a bonus die, as does a Fight Back or Maneuver against a prone attacker; with the rule off no card offers them
// The Prone reasons are read as the Keeper sees them, the buttons the Keeper ticks; the rolls are made by the attacker's player, or the Keeper for an NPC and for a response
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, DEX 50, so point blank is 50/15 = 3.3 yards, Firearms (Handgun) 60, Fighting (Brawl) 50; Live Target, an NPC, STR 60 and SIZ 60, Build 0; the scene's squares are 1 yard; the Test Pistol's normal range is 15 yards
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0, then a tens die for each bonus or penalty die
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

// The Prone reasons a card's pool offers
const prone = pool => pool.offered.filter(key => key.startsWith('prone')).sort()

const results = await runScenarios([
  // Source: Pulp Cthulhu v1.7, p. 65, "Prone", an optional Pulp rule, which the Keeper chooses in the Game Rules dialog
  ['with the Prone rule off no card offers a Prone reason, and the Keeper switches it on in the Game Rules dialog', async t => {
    await t.setting('pulpRuleProne', false)
    // A prone shooter and a prone target, 5 yards apart
    const shooter = await t.spawn('Live Shooter', { name: 'Shooter', at: { x: 1, y: 2 } })
    const target = await t.spawn('Live Target', { name: 'Target', at: { x: 6, y: 2 } })
    await t.prone(shooter)
    await t.prone(target)
    const gun = await t.handgun(shooter)
    const ranged = await t.openAttack({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target] })
    // A Fighting attack on a prone target
    const ring = await t.ring({ row: 5 })
    await t.prone(ring.target)
    const melee = await t.openAttack({ page: 'Test Player 1', attacker: ring.attacker, weapon: ring.club, targets: [ring.target] })
    // A prone NPC's attack, 42, and the investigator fights back
    const fight = await t.ring({ row: 7, names: { attacker: 'Defender', target: 'Attacker' } })
    const { cudgel } = await t.cudgel(fight.target)
    await t.prone(fight.target)
    const { targetCard } = await t.melee({ page: 'Keeper', attacker: fight.target, weapon: cudgel, target: fight.attacker, attackDice: [[10, 4], [10, 2]], response: 'fightBack', responseWeapon: fight.club, rollResponse: false })
    const off = { ranged: await t.pool(ranged.id), melee: await t.pool(melee.id), response: await t.pool(targetCard.id) }
    // The Keeper switches the rule on, and the shooter's next card offers both
    await t.gameRule('pulpRuleProne', true)
    const on = await t.openAttack({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target] })
    return { off, rule: game.settings.get('CoC7', 'pulpRuleProne'), on: await t.pool(on.id) }
  }],
  // Source: Pulp Cthulhu v1.7, p. 65, "Prone": a firearm at a prone target gets one penalty die, ignored at point-blank range, and a prone shooter one bonus die on Firearms; Keeper Rulebook v1.9, p. 113, "Point-Blank Range": within a fifth of the shooter's DEX in feet, a bonus die; p. 91: a bonus die and a penalty die cancel; p. 119, the firearms summary: Small target (Build -2) and partial concealment each a penalty die; p. 116 and the example on p. 118: past two penalty dice, two are rolled and the difficulty rises one step
  ['a ranged card ticks the prone target penalty beyond point blank, the prone shooter bonus on every target, and nets them with the other dice', async t => {
    await t.setting('pulpRuleProne', true)
    const shooter = await t.spawn('Live Shooter', { name: 'Shooter', at: { x: 1, y: 2 } })
    // Far, prone, 5 yards off; Standing, 5 yards off; Near, prone, 1 yard off, at point blank; Small, prone, with STR 30 and SIZ 30, Build -2
    const far = await t.spawn('Live Target', { name: 'Far', at: { x: 6, y: 2 } })
    const standing = await t.spawn('Live Target', { name: 'Standing', at: { x: 6, y: 4 } })
    const near = await t.spawn('Live Target', { name: 'Near', at: { x: 2, y: 2 } })
    const small = await t.spawn('Live Target', { name: 'Small', at: { x: 6, y: 6 }, changes: { system: { characteristics: { str: { value: 30 }, siz: { value: 30 } } } } })
    for (const actor of [far, near, small]) {
      await t.prone(actor)
    }
    const gun = await t.handgun(shooter)
    const load = card => game.messages.get(card.id).flags.CoC7.load
    const card = await t.openAttack({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [far, standing, near, small] })
    const opened = await t.pool(card.id)
    // The Keeper turns point blank on for Far, the prone penalty dropped
    const steps = {}
    await t.togglePool(card.id, 'pointBlankRange', 'Far')
    steps.farPointBlank = (await t.pool(card.id)).Far.on
    // The Keeper ticks cover for Small, a third penalty die, and the player shoots it: tens 2, units 5, penalty tens 4 and 1
    await t.togglePool(card.id, 'cover', 'Small')
    steps.smallCover = (await t.pool(card.id)).Small.on
    await t.dice('Test Player 1', [[10, 2], [10, 5], [10, 4], [10, 1]])
    await t.clickCard('Test Player 1', card.id, '[data-action="range-initiator-roll"]')
    await t.waitFor(() => load(card).weaponRolled)
    await t.rolled('Test Player 1')
    const smallShot = load(card).shots[0]
    // A prone target alone: tens 3, units 5, penalty tens 7
    const alone = await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [far], attackDice: [[10, 3], [10, 5], [10, 7]] })
    const aloneShot = alone.flags.CoC7.load.shots[0]
    // The shooter goes prone: on Far the bonus and the penalty cancel, on Standing the bonus stands; the player shoots Standing: tens 3, units 5, bonus tens 1
    await t.prone(shooter)
    const lying = await t.openAttack({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [far, standing] })
    const lyingPool = await t.pool(lying.id)
    await t.rangeBand(lying.id, 'baseRange', 'Standing')
    await t.dice('Test Player 1', [[10, 3], [10, 5], [10, 1]])
    await t.clickCard('Test Player 1', lying.id, '[data-action="range-initiator-roll"]')
    await t.waitFor(() => load(lying).weaponRolled)
    await t.rolled('Test Player 1')
    const lyingShot = load(lying).shots[0]
    const shot = shot => ({ target: shot.actorName, difficulty: shot.dicePool.difficulty, bonusCount: shot.dicePool.bonusCount, penaltyCount: shot.dicePool.penaltyCount, die: shot.dicePool.rolledDice[0] })
    return { opened, steps, small: shot(smallShot), alone: shot(aloneShot), lyingPool, lying: shot(lyingShot) }
  }],
  // Source: Pulp Cthulhu v1.7, p. 65, "Prone": fighting attacks made against a prone character gain one bonus die
  ['a melee attack card ticks the bonus for a prone target beside its other bonuses and rolls with it, and none for a standing one', async t => {
    await t.setting('pulpRuleProne', true)
    const lying = await t.ring({ row: 3 })
    await t.prone(lying.target)
    const upright = await t.ring({ row: 6, names: { attacker: 'Brawler Two', target: 'Upright' } })
    const card = await t.openAttack({ page: 'Test Player 1', attacker: lying.attacker, weapon: lying.club, targets: [lying.target] })
    const pool = await t.pool(card.id)
    // The player rolls: tens 3, units 5, bonus tens 1
    await t.dice('Test Player 1', [[10, 3], [10, 5], [10, 1]])
    await t.clickCard('Test Player 1', card.id, 'button[data-action="attackerRoll"]')
    await t.waitFor(() => game.messages.get(card.id).flags.CoC7.load.dicePool.rolledDice[0]?.rolled)
    await t.rolled('Test Player 1')
    const rolled = game.messages.get(card.id).flags.CoC7.load.dicePool
    const standing = await t.openAttack({ page: 'Test Player 1', attacker: upright.attacker, weapon: upright.club, targets: [upright.target] })
    return { pool, rolled: { bonusCount: rolled.bonusCount, die: rolled.rolledDice[0] }, standing: await t.pool(standing.id) }
  }],
  // Source: Pulp Cthulhu v1.7, p. 65, "Prone": fighting attacks made against a prone character gain one bonus die, so fighting back or maneuvering against a prone attacker gains it, and Dodge, which is no attack, does not
  ['a response card ticks the bonus against a prone attacker for Fight Back and Maneuver, not Dodge or No response', async t => {
    await t.setting('pulpRuleProne', true)
    // The Keeper's NPC, prone, attacks the player's investigator, who has Dodge 25 and a club
    const { attacker: investigator, target: npc, club } = await t.ring({ names: { attacker: 'Defender', target: 'Attacker' } })
    const { cudgel } = await t.cudgel(npc)
    await t.dodge(investigator)
    const brawl = game.actors.get(investigator.id).items.find(i => i.name === 'Fighting (Brawl)')
    await t.prone(npc)
    // Each attack rolls 42; the response card made from it
    const attack = options => t.melee({ page: 'Keeper', attacker: npc, weapon: cudgel, target: investigator, attackDice: [[10, 4], [10, 2]], responseWeapon: club, ...options })
    const { targetCard } = await attack({ response: 'dodge', rollResponse: false })
    const responses = { dodge: await t.pool(targetCard.id) }
    await t.respond(targetCard.id, 'maneuver', brawl)
    responses.maneuver = await t.pool(targetCard.id)
    await t.respond(targetCard.id, 'none')
    responses.none = await t.pool(targetCard.id)
    await t.respond(targetCard.id, 'fightBack', club)
    responses.fightBack = await t.pool(targetCard.id)
    // Fight Back rolled with the bonus: tens 3, units 5, bonus tens 1
    const fought = (await t.rollResponse(targetCard.id, [[10, 3], [10, 5], [10, 1]])).flags.CoC7.load.dicePool
    // Dodge rolled: tens 1, units 3, no bonus die
    const dodged = (await attack({ response: 'dodge', responseDice: [[10, 1], [10, 3]] })).targetCard.flags.CoC7.load.dicePool
    // A standing NPC's attack: Fight Back offers no bonus, and rolls tens 3, units 5
    const other = await t.ring({ row: 7, names: { attacker: 'Defender Two', target: 'Upright Attacker' } })
    const otherArms = await t.cudgel(other.target)
    const upright = await t.melee({ page: 'Keeper', attacker: other.target, weapon: otherArms.cudgel, target: other.attacker, attackDice: [[10, 4], [10, 2]], response: 'fightBack', responseWeapon: other.club, rollResponse: false })
    const uprightPool = await t.pool(upright.targetCard.id)
    const uprightRoll = (await t.rollResponse(upright.targetCard.id, [[10, 3], [10, 5]])).flags.CoC7.load.dicePool
    const pool = dicePool => ({ bonusCount: dicePool.bonusCount, die: dicePool.rolledDice[0] })
    return { responses, fought: pool(fought), dodged: pool(dodged), uprightPool, upright: pool(uprightRoll) }
  }]
], { players: ['Test Player 1'] })

test('with the Prone rule off no card offers a Prone reason, and the Keeper switches it on in the Game Rules dialog', () => {
  const v = scenarioValue(results['with the Prone rule off no card offers a Prone reason, and the Keeper switches it on in the Game Rules dialog'])
  assert.deepEqual(prone(v.off.ranged.Target), [])
  assert.deepEqual(prone(v.off.melee.card), [])
  // Fight Back offers the response's reasons, of which Prone is the only one
  assert.equal(v.off.response.card, undefined)
  assert.equal(v.rule, true)
  assert.deepEqual(v.on.Target.on.sort(), ['proneShooter', 'proneTargetRanged'])
})

test('a ranged card ticks the prone target penalty beyond point blank, the prone shooter bonus on every target, and nets them with the other dice', () => {
  const v = scenarioValue(results['a ranged card ticks the prone target penalty beyond point blank, the prone shooter bonus on every target, and nets them with the other dice'])
  // On opening: the prone target at normal range penalised, the standing one not, the prone one at point blank given the point blank bonus alone, the small prone one both penalties
  assert.deepEqual(prone(v.opened.Far), ['proneShooter', 'proneTargetRanged'])
  assert.deepEqual(v.opened.Far.on, ['proneTargetRanged'])
  assert.deepEqual(v.opened.Standing.on, [])
  assert.deepEqual(v.opened.Near.on, ['pointBlankRange'])
  assert.deepEqual(v.opened.Small.on.sort(), ['proneTargetRanged', 'sizeSmall'])
  // Point blank on takes the prone penalty off
  assert.deepEqual(v.steps.farPointBlank, ['pointBlankRange'])
  assert.deepEqual(v.steps.smallCover.sort(), ['cover', 'proneTargetRanged', 'sizeSmall'])
  // Three penalty dice: two rolled, the third raising Regular to Hard; the worst tens, 4, kept
  assert.deepEqual(v.small, { target: 'Small', difficulty: 2, bonusCount: 0, penaltyCount: 2, die: { rolled: true, baseDie: 2, bonusDice: [], penaltyDice: [4, 1], unitDie: 5 } })
  assert.deepEqual(v.alone, { target: 'Far', difficulty: 1, bonusCount: 0, penaltyCount: 1, die: { rolled: true, baseDie: 3, bonusDice: [], penaltyDice: [7], unitDie: 5 } })
  // The prone shooter's bonus on both targets, cancelling the prone target's penalty on Far
  assert.deepEqual(v.lyingPool.Far.on.sort(), ['proneShooter', 'proneTargetRanged'])
  assert.deepEqual(v.lyingPool.Standing.on, ['proneShooter'])
  assert.deepEqual(v.lying, { target: 'Standing', difficulty: 1, bonusCount: 1, penaltyCount: 0, die: { rolled: true, baseDie: 3, bonusDice: [1], penaltyDice: [], unitDie: 5 } })
})

test('a melee attack card ticks the bonus for a prone target beside its other bonuses and rolls with it, and none for a standing one', () => {
  const v = scenarioValue(results['a melee attack card ticks the bonus for a prone target beside its other bonuses and rolls with it, and none for a standing one'])
  assert.deepEqual(v.pool.card.offered.sort(), ['outnumbered', 'proneTarget', 'surprised'])
  assert.deepEqual(v.pool.card.on, ['proneTarget'])
  // The best tens, 1, kept
  assert.deepEqual(v.rolled, { bonusCount: 1, die: { rolled: true, baseDie: 3, bonusDice: [1], penaltyDice: [], unitDie: 5 } })
  assert.deepEqual(v.standing.card.on, [])
})

test('a response card ticks the bonus against a prone attacker for Fight Back and Maneuver, not Dodge or No response', () => {
  const v = scenarioValue(results['a response card ticks the bonus against a prone attacker for Fight Back and Maneuver, not Dodge or No response'])
  assert.deepEqual(v.responses.dodge, {})
  assert.deepEqual(v.responses.maneuver.card, { offered: ['proneTarget'], on: ['proneTarget'] })
  assert.deepEqual(v.responses.none, {})
  assert.deepEqual(v.responses.fightBack.card, { offered: ['proneTarget'], on: ['proneTarget'] })
  assert.deepEqual(v.fought, { bonusCount: 1, die: { rolled: true, baseDie: 3, bonusDice: [1], penaltyDice: [], unitDie: 5 } })
  assert.deepEqual(v.dodged, { bonusCount: 0, die: { rolled: true, baseDie: 1, bonusDice: [], penaltyDice: [], unitDie: 3 } })
  assert.deepEqual(v.uprightPool.card.on, [])
  assert.deepEqual(v.upright, { bonusCount: 0, die: { rolled: true, baseDie: 3, bonusDice: [], penaltyDice: [], unitDie: 5 } })
})
