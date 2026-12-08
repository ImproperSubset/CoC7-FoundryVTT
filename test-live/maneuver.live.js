// Live tests of maneuvers in melee, read from test/maneuver.test.js, test/compendium-items.test.js and test/melee-response-dropdown.test.js: a maneuver, a Mnvr weapon's attack or the Maneuver response, against a side bigger in Build takes a penalty die for each point up to 2, is impossible from 3, and ignores a side no bigger; an ordinary weapon and Dodge ignore Build; a winning maneuver with no damage reports the maneuver instead of damage; the Fight Back and Maneuver lists open on a card shown as a chat notification
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, STR 70 and SIZ 70, Build 1, Fighting (Brawl) 50; Live Target, an NPC, Dodge 30; Build is -2 for STR + SIZ up to 64, -1 to 84, 0 to 124, 1 to 164, 2 to 204, 3 to 284
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0, then a tens die for each penalty die
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

// A melee card's Build tags among its tags
const build = card => ({ ...card, tags: card.tags.filter(text => text.startsWith('Maneuver (') || text.startsWith('Maneuver impossible')) })

const results = await runScenarios([
  // Source: Keeper Rulebook v1.9, p. 106, "Fighting Maneuvers": one penalty die for each point of Build the opponent has over the one maneuvering, at most two, and impossible at three or more; p. 110, example: a bonus die and the Build penalty die cancel; Pulp Cthulhu v1.7, p. 65, "Prone", for the bonus die against a prone target; p. 105-106: a maneuver is a Fighting roll, as the Weapons pack's Mnvr and Unarmed roll Fighting (Brawl)
  ['a Mnvr attack takes a penalty die for each point of Build the target has over the attacker up to 2, is impossible from 3, and ignores a smaller target; an ordinary weapon ignores Build', async t => {
    await t.setting('pulpRuleProne', true)
    // The player's Grappler, STR 60 and SIZ 60, Build 0, with the Weapons pack's Mnvr and Unarmed, and a club
    const grappler = await t.spawn('Live Shooter', { name: 'Grappler', at: { x: 2, y: 2 }, changes: { system: { characteristics: { str: { value: 60 }, siz: { value: 60 } } } } })
    const pack = game.packs.get('CoC7.en-wiki-weapons')
    const mnvr = await t.giveFromPack(grappler, pack.collection, pack.index.find(entry => entry.name === 'Mnvr')._id)
    const unarmed = await t.giveFromPack(grappler, pack.collection, pack.index.find(entry => entry.name === 'Unarmed')._id)
    const club = await t.fist(grappler, { name: 'Club' })
    // Targets of Build -1, 1, 2 and 3, and one of Build 1 lying prone
    const sizes = { Light: 40, Stout: 70, Heavy: 90, Huge: 110, Fallen: 70 }
    const targets = {}
    let row = 3
    for (const [name, value] of Object.entries(sizes)) {
      targets[name] = await t.spawn('Live Target', { name, at: { x: 3, y: row++ }, changes: { system: { characteristics: { str: { value }, siz: { value } } } } })
    }
    await t.prone(targets.Fallen)
    const builds = Object.fromEntries([grappler, ...Object.values(targets)].map(actor => [actor.name, game.actors.get(actor.id).system.attribs.build.value]))
    const card = t.meleeCard
    // Each read as the attack card opens; the cards' tags are not shown once rolled
    const opened = {}
    for (const name of ['Light', 'Stout', 'Heavy', 'Huge', 'Fallen']) {
      opened[name] = card((await t.openAttack({ page: 'Test Player 1', attacker: grappler, weapon: mnvr, targets: [targets[name]] })).id)
    }
    // Heavy rolled: tens 2, units 5, penalty tens 4 and 1, so 45, against Fighting (Brawl) 50
    const heavy = (await t.melee({ page: 'Test Player 1', attacker: grappler, weapon: mnvr, target: targets.Heavy, attackDice: [[10, 2], [10, 5], [10, 4], [10, 1]] })).card
    // Huge rolled 05, which would succeed at Regular; the Keeper answers No response
    const huge = await t.melee({ page: 'Test Player 1', attacker: grappler, weapon: mnvr, target: targets.Huge, attackDice: [[10, 10], [10, 5]], response: 'none', damageDice: [], rollDamage: false })
    // The club against Huge, 05 too
    const clubbed = await t.melee({ page: 'Test Player 1', attacker: grappler, weapon: club, target: targets.Huge, attackDice: [[10, 10], [10, 5]], response: 'none', damageDice: [], rollDamage: false })
    // The pack's Unarmed rolls Fighting (Brawl): 42
    const punch = (await t.melee({ page: 'Test Player 1', attacker: grappler, weapon: unarmed, target: targets.Light, attackDice: [[10, 4], [10, 2]] })).card
    const rolled = (message, damage = null) => ({ difficulty: message.flags.CoC7.load.difficulty, finalPoolModifier: message.flags.CoC7.load.finalPoolModifier, threshold: message.flags.CoC7.load.dicePool.threshold, die: message.flags.CoC7.load.dicePool.rolledDice[0], result: damage?.flags.CoC7.load.resultText ?? null })
    return { builds, opened, heavy: rolled(heavy), huge: rolled(huge.card, huge.damageCard), club: rolled(clubbed.card, clubbed.damageCard), punch: rolled(punch) }
  }],
  // Source: Keeper Rulebook v1.9, p. 106: the target of an attack may use a maneuver of their own, resolved as for fighting back, Build compared the same way; Dodge and an ordinary Fight Back are no maneuver. The list on a chat notification: the fork's fix 65bf1547, no rulebook's
  ['a defender maneuvering or fighting back with a Mnvr weapon compares Build with the attacker, as Dodge and an ordinary weapon do not, and Fight Back opens its list on a chat notification', async t => {
    // The player's Grappler, Build 0, and Bruiser, Build 1, each with a club; the Keeper's Small, STR 30 and SIZ 30, Build -2, with a cudgel, a no-damage Grab maneuver and Dodge 30
    const grappler = await t.spawn('Live Shooter', { name: 'Grappler', at: { x: 2, y: 2 }, changes: { system: { characteristics: { str: { value: 60 }, siz: { value: 60 } } } } })
    const bruiser = await t.spawn('Live Shooter', { name: 'Bruiser', at: { x: 2, y: 4 } })
    const small = await t.spawn('Live Target', { name: 'Small', at: { x: 3, y: 3 }, changes: { system: { characteristics: { str: { value: 30 }, siz: { value: 30 } } } } })
    const grapplerClub = await t.fist(grappler, { name: 'Club' })
    const bruiserClub = await t.fist(bruiser, { name: 'Club' })
    const { brawl, cudgel } = await t.cudgel(small)
    const grab = await t.fist(small, { name: 'Grab', damage: '', mnvr: true })
    await t.dodge(small)
    const builds = Object.fromEntries([grappler, bruiser, small].map(actor => [actor.name, game.actors.get(actor.id).system.attribs.build.value]))
    const card = t.meleeCard
    // The Keeper is on the combat tracker, so the response card comes as a chat notification, where the Keeper picks Fight Back with the Grab: the Grappler's attack rolls 42
    await t.click('Keeper', '#sidebar button[data-action="tab"][data-tab="combat"]')
    const { card: attack } = await t.melee({ page: 'Test Player 1', attacker: grappler, weapon: grapplerClub, target: small, attackDice: [[10, 4], [10, 2]] })
    const response = await t.waitFor(() => game.messages.find(m => m.flags.CoC7?.load?.as === 'CoC7ChatCombatMelee' && m.flags.CoC7.load.attackerMessageId === attack.id))
    await t.waitFor(() => document.querySelector('#chat-notifications .chat-message[data-message-id="' + response.id + '"] button[data-action="setFightBack"]'))
    await t.respond(response.id, 'fightBack', grab)
    const onNotification = game.messages.get(response.id).flags.CoC7.load.itemUuid === grab.uuid
    await t.click('Keeper', '#sidebar button[data-action="tab"][data-tab="chat"]')
    const responses = { fightBackGrab: card(response.id) }
    await t.respond(response.id, 'maneuver', brawl)
    responses.maneuver = card(response.id)
    await t.respond(response.id, 'dodge')
    responses.dodge = card(response.id)
    await t.respond(response.id, 'fightBack', cudgel)
    responses.fightBackCudgel = card(response.id)
    // The Bruiser's attack rolls 42; Small maneuvers, impossible, read before the roll, and rolls 05, which would succeed at Regular
    const before = new Set(game.messages.map(m => m.id))
    const { targetCard } = await t.melee({ page: 'Test Player 1', attacker: bruiser, weapon: bruiserClub, target: small, attackDice: [[10, 4], [10, 2]], response: 'maneuver', responseWeapon: brawl, rollResponse: false })
    const impossibleOpened = card(targetCard.id)
    const impossibleRolled = (await t.rollResponse(targetCard.id, [[10, 10], [10, 5]])).flags.CoC7.load
    const impossibleDamage = await t.waitFor(() => game.messages.find(m => !before.has(m.id) && m.flags.CoC7?.load?.as === 'CoC7ChatDamage'))
    // The Grappler's attack with a Mnvr weapon rolls 42, Small fights back with the cudgel and rolls 05, an Extreme success, and wins
    const grip = await t.fist(grappler, { name: 'Grip', damage: '', mnvr: true })
    const foughtBack = await t.melee({ page: 'Test Player 1', attacker: grappler, weapon: grip, target: small, attackDice: [[10, 4], [10, 2]], response: 'fightBack', responseWeapon: cudgel, responseDice: [[10, 10], [10, 5]], damageDice: [], rollDamage: false })
    return {
      builds,
      onNotification,
      responses,
      impossible: { ...impossibleOpened, rolledDifficulty: impossibleRolled.dicePool.difficulty, die: impossibleRolled.dicePool.rolledDice[0], result: impossibleDamage.flags.CoC7.load.resultText },
      foughtBack: { result: foughtBack.damageCard.flags.CoC7.load.resultText, rollDamage: foughtBack.damageCard.flags.CoC7.load.rollDamage }
    }
  }],
  // Source: Keeper Rulebook v1.9, p. 106: a successful maneuver achieves its goal instead of inflicting damage; if the target dodges and ties, the target dodges; a weapon that does damage, Mnvr or not, rolls it as any winning attack does
  ['a winning maneuver with no damage reports the maneuver instead of damage, and one with damage, or an ordinary weapon, rolls it', async t => {
    // The player's Grappler, Build 0, with a no-damage Grip maneuver, a Throw maneuver of 1D3 and a club; the Keeper's Victim, Build 0, Dodge 30
    const grappler = await t.spawn('Live Shooter', { name: 'Grappler', at: { x: 2, y: 2 }, changes: { system: { characteristics: { str: { value: 60 }, siz: { value: 60 } } } } })
    const victim = await t.spawn('Live Target', { name: 'Victim', at: { x: 3, y: 2 } })
    await t.dodge(victim)
    const grip = await t.fist(grappler, { name: 'Grip', damage: '', mnvr: true })
    const toss = await t.fist(grappler, { name: 'Throw', damage: '1D3', mnvr: true })
    const club = await t.fist(grappler, { name: 'Club' })
    // Every attack rolls 42, a success against Fighting (Brawl) 50; Victim fails its Dodge with 88
    const hit = [[10, 4], [10, 2]]
    const result = ({ damageCard }) => ({ result: damageCard.flags.CoC7.load.resultText, rollDamage: damageCard.flags.CoC7.load.rollDamage })
    return {
      noResponse: result(await t.melee({ page: 'Test Player 1', attacker: grappler, weapon: grip, target: victim, attackDice: hit, response: 'none', damageDice: [], rollDamage: false })),
      noTarget: result(await t.melee({ page: 'Test Player 1', attacker: grappler, weapon: grip, target: null, attackDice: hit, damageDice: [], rollDamage: false })),
      failedDodge: result(await t.melee({ page: 'Test Player 1', attacker: grappler, weapon: grip, target: victim, attackDice: hit, response: 'dodge', responseDice: [[10, 8], [10, 8]], damageDice: [], rollDamage: false })),
      withDamage: result(await t.melee({ page: 'Test Player 1', attacker: grappler, weapon: toss, target: victim, attackDice: hit, response: 'none', damageDice: [], rollDamage: false })),
      ordinary: result(await t.melee({ page: 'Test Player 1', attacker: grappler, weapon: club, target: victim, attackDice: hit, response: 'none', damageDice: [], rollDamage: false }))
    }
  }]
], { players: ['Test Player 1'] })

test('a Mnvr attack takes a penalty die for each point of Build the target has over the attacker up to 2, is impossible from 3, and ignores a smaller target; an ordinary weapon ignores Build', () => {
  const v = scenarioValue(results['a Mnvr attack takes a penalty die for each point of Build the target has over the attacker up to 2, is impossible from 3, and ignores a smaller target; an ordinary weapon ignores Build'])
  assert.deepEqual(v.builds, { Grappler: 0, Light: -1, Stout: 1, Heavy: 2, Huge: 3, Fallen: 1 })
  // Smaller: nothing; 1 bigger: one penalty die; 1 bigger and prone: the penalty and the prone bonus net to none
  assert.deepEqual(build(v.opened.Light), { difficulty: 1, finalPoolModifier: 0, tags: [] })
  assert.deepEqual(build(v.opened.Stout), { difficulty: 1, finalPoolModifier: -1, tags: ['Maneuver (Build -1)'] })
  assert.deepEqual(build(v.opened.Fallen), { difficulty: 1, finalPoolModifier: 0, tags: ['Maneuver (Build -1)'] })
  assert.deepEqual(build(v.opened.Heavy), { difficulty: 1, finalPoolModifier: -2, tags: ['Maneuver (Build -2)'] })
  assert.deepEqual(build(v.opened.Huge), { difficulty: 9, finalPoolModifier: 0, tags: ['Maneuver impossible (Build 3 or more below)'] })
  // 2 bigger: two penalty dice, the worst tens kept
  assert.deepEqual(v.heavy, { difficulty: 1, finalPoolModifier: -2, threshold: 50, die: { rolled: true, baseDie: 2, bonusDice: [], penaltyDice: [4, 1], unitDie: 5 }, result: null })
  // 3 bigger: impossible, so 05 misses
  assert.deepEqual(v.huge, { difficulty: 9, finalPoolModifier: 0, threshold: 50, die: { rolled: true, baseDie: 10, bonusDice: [], penaltyDice: [], unitDie: 5 }, result: 'Grappler missed.' })
  // The club: Regular, no Build, and 05 hits
  assert.deepEqual(v.club, { difficulty: 1, finalPoolModifier: 0, threshold: 50, die: { rolled: true, baseDie: 10, bonusDice: [], penaltyDice: [], unitDie: 5 }, result: 'Grappler won. Roll damage.' })
  // The pack's Unarmed attacks with Fighting (Brawl) 50
  assert.equal(v.punch.threshold, 50)
})

test('a defender maneuvering or fighting back with a Mnvr weapon compares Build with the attacker, as Dodge and an ordinary weapon do not, and Fight Back opens its list on a chat notification', () => {
  const v = scenarioValue(results['a defender maneuvering or fighting back with a Mnvr weapon compares Build with the attacker, as Dodge and an ordinary weapon do not, and Fight Back opens its list on a chat notification'])
  assert.deepEqual(v.builds, { Grappler: 0, Bruiser: 1, Small: -2 })
  assert.equal(v.onNotification, true)
  // Small, 2 smaller than the Grappler
  assert.deepEqual(build(v.responses.fightBackGrab), { difficulty: 1, finalPoolModifier: -2, tags: ['Maneuver (Build -2)'] })
  assert.deepEqual(build(v.responses.maneuver), { difficulty: 1, finalPoolModifier: -2, tags: ['Maneuver (Build -2)'] })
  assert.deepEqual(build(v.responses.dodge), { difficulty: 1, finalPoolModifier: 0, tags: [] })
  assert.deepEqual(build(v.responses.fightBackCudgel), { difficulty: 1, finalPoolModifier: 0, tags: [] })
  // 3 smaller than the Bruiser: impossible, so 05 fails and the Bruiser wins
  assert.deepEqual(build(v.impossible), { difficulty: 9, finalPoolModifier: 0, tags: ['Maneuver impossible (Build 3 or more below)'], rolledDifficulty: 9, die: { rolled: true, baseDie: 10, bonusDice: [], penaltyDice: [], unitDie: 5 }, result: 'Bruiser won. Roll damage.' })
  assert.deepEqual(v.foughtBack, { result: 'Small won. Roll damage.', rollDamage: true })
})

test('a winning maneuver with no damage reports the maneuver instead of damage, and one with damage, or an ordinary weapon, rolls it', () => {
  const v = scenarioValue(results['a winning maneuver with no damage reports the maneuver instead of damage, and one with damage, or an ordinary weapon, rolls it'])
  assert.deepEqual(v.noResponse, { result: 'Grappler maneuver was successful.', rollDamage: false })
  assert.deepEqual(v.noTarget, { result: 'Grappler maneuver was successful.', rollDamage: false })
  assert.deepEqual(v.failedDodge, { result: 'Grappler maneuver was successful.', rollDamage: false })
  assert.deepEqual(v.withDamage, { result: 'Grappler won. Roll damage.', rollDamage: true })
  assert.deepEqual(v.ordinary, { result: 'Grappler won. Roll damage.', rollDamage: true })
})
