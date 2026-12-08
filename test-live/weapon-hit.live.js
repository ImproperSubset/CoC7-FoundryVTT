// Live tests of a weapon's hit, CLAUDE.md's sentences on it: once a hit's damage is dealt, on the ranged attack card for each shot that hit or on the damage card, each of the weapon's enabled effects' "When called by external methods" script runs with this holding event 'hit', attacker, target, weapon, damage as dealt, 0 where armour took it all, and isCritical, then weaponHitCoC7 is called with the same object; the damage card's apply-a-value action is not a hit; the card is saved as dealt before the scripts run, and a script that throws stops neither the other scripts nor the hook
// Each scenario's weapon carries a recorder script, and every page listens for the weapon hooks, so what each client ran is read from each page. A rule that a page runs nothing is read once the page that does run it has, or, where none does, after a pause of a second, more than the scripts take on the same client
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, Firearms (Handgun) 60, Fighting (Brawl) 50; Live Target, an NPC, HP 12, armour 0; Live Armoured Target, an NPC, HP 12, armour 10
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0, then any penalty die's tens. A critical hit deals its weapon's most damage, rolling no die
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const results = await runScenarios([
  ['a ranged hit runs the scripts for each shot that hit, then the hook, on the client that dealt it', async t => {
    const { shooter, target } = await t.range()
    const gun = await t.handgun(shooter)
    // A second recorder, switched off, which must not run
    await t.recordEvents(gun, { name: 'Disabled recorder' })
    await gun.effects.getName('Disabled recorder').update({ disabled: true })
    // Three shots, each with a penalty die for firing more than one: 35 a hit, 95 a miss, 01 a critical; the first hit's 1D10 1, the critical's 10 rolled with no die; the Keeper deals both
    const card = await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target], shots: 3, attackDice: [[10, 3], [10, 5], [10, 2], [10, 9], [10, 5], [10, 2], [10, 10], [10, 1], [10, 10]], damageDice: [[10, 1]], keeperDice: [] })
    await t.waitEvents('Keeper', 2, { event: 'hit' })
    await new Promise(resolve => setTimeout(resolve, 1000))
    return { seen: await t.seen(), cardId: card.id, gunId: gun.id, hp: game.actors.get(target.id).system.attribs.hp.value }
  }],
  ['a damage card hit runs the scripts, then the hook, on the client that dealt it', async t => {
    const { attacker, target, club } = await t.ring()
    // The player's attack 30, a success; no response; the player rolls 1D6: 4; the Keeper deals it
    const { damageCard } = await t.melee({ page: 'Test Player 1', attacker, weapon: club, target, attackDice: [[10, 3], [10, 10]], response: 'none', damageDice: [[6, 4]], deal: true })
    await t.waitEvents('Keeper', 1, { event: 'hit' })
    await new Promise(resolve => setTimeout(resolve, 1000))
    return { seen: await t.seen(), cardId: damageCard.id, clubId: club.id, hp: game.actors.get(target.id).system.attribs.hp.value }
  }],
  ['a critical damage card hit gives isCritical', async t => {
    const { attacker, target, club } = await t.ring()
    // 01, a critical: the club's most damage, 6, the card with nothing to roll
    const { damageCard } = await t.melee({ page: 'Test Player 1', attacker, weapon: club, target, attackDice: [[10, 10], [10, 1]], response: 'none', damageDice: [], rollDamage: false, deal: true })
    const [event] = await t.waitEvents('Keeper', 1, { event: 'hit' })
    return { event, isCritical: damageCard.flags.CoC7.load.isCritical, hp: game.actors.get(target.id).system.attribs.hp.value }
  }],
  ['a hit whose damage armour took whole gives damage 0', async t => {
    const { attacker, target, club } = await t.ring({ target: 'Live Armoured Target' })
    // 30, a success; 1D6 4 against armour 10
    await t.melee({ page: 'Test Player 1', attacker, weapon: club, target, attackDice: [[10, 3], [10, 10]], response: 'none', damageDice: [[6, 4]], deal: true })
    const [event] = await t.waitEvents('Keeper', 1, { event: 'hit' })
    return { event, hp: game.actors.get(target.id).system.attribs.hp.value }
  }],
  ['a script that throws stops neither the other scripts nor the hook', async t => {
    const { shooter, target } = await t.range()
    const gun = await t.handgun(shooter)
    // After the recorder, an effect whose script throws, then a second recorder
    await gun.createEmbeddedDocuments('ActiveEffect', [{ name: 'Thrower', transfer: false, disabled: false, flags: { effectmacro: { never: { script: 'throw new Error("A live test script that throws")' } } } }])
    await t.recordEvents(gun, { name: 'Recorder after the thrower' })
    // 35, a hit; 1D10 2; the Keeper deals it
    await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target], attackDice: [[10, 3], [10, 5]], damageDice: [[10, 2]], keeperDice: [] })
    await t.waitEvents('Keeper', 2, { event: 'hit' })
    await t.waitFor(async () => (await t.seen()).Keeper.hooks.length)
    const seen = (await t.seen()).Keeper
    return { effects: game.actors.get(shooter.id).items.get(gun.id).effects.map(e => e.name), events: seen.events.map(e => e.effect), hooks: seen.hooks.length, hp: game.actors.get(target.id).system.attribs.hp.value }
  }],
  ['the damage card apply-a-value action is not a hit', async t => {
    const { attacker, target, club } = await t.ring()
    // The player rolls the club's damage from the sheet: a damage card with no target; 1D6 3
    await t.clickSheet('Test Player 1', attacker, 'a[data-group="primary"][data-tab="combat"]')
    await t.clickSheet('Test Player 1', attacker, '.item[data-item-uuid="' + club.uuid + '"] [data-action="weapon-damage"][data-range="normal"]')
    const card = await t.newMessage(m => m.flags.CoC7?.load?.as === 'CoC7ChatDamage')
    await t.dice('Test Player 1', [[6, 3]])
    await t.clickCard('Test Player 1', card.id, 'button[data-action="rollDamage"]')
    await t.waitFor(() => game.messages.get(card.id).rolls.length)
    await t.rolled('Test Player 1')
    // The Keeper applies it to the NPC, targeted
    const tokenId = game.scenes.active.tokens.find(token => token.actorId === target.id).id
    globalThis.liveTest.target([tokenId])
    t.markMessages()
    await t.clickCard('Keeper', card.id, 'button[data-action="applyValue"]')
    const picker = await t.waitFor(() => (document.querySelector('.actor-picker') ? 'picker' : (game.actors.get(target.id).system.attribs.hp.value !== 12 ? 'dealt' : null)))
    if (picker === 'picker') {
      await t.pickActor('Keeper', game.scenes.active.tokens.get(tokenId).uuid)
    }
    await t.newMessage(m => m.content.includes(': 3'))
    await new Promise(resolve => setTimeout(resolve, 1000))
    return { picker, seen: await t.seen(), hp: game.actors.get(target.id).system.attribs.hp.value, target: card.flags.CoC7.load.targetUuid ?? null }
  }]
], { players: ['Test Player 1'] })

/**
 * The recorder's record of a hit, and the hook's record of it
 * @param {object} options
 * @param {string} options.attacker
 * @param {string} options.target
 * @param {string} options.weapon
 * @param {int} options.damage
 * @param {boolean} options.isCritical
 * @param {object} options.card
 * @returns {object} { event, hook }
 */
function hit ({ attacker, target, weapon, damage, isCritical, card }) {
  return {
    event: { effect: 'Live test event recorder', event: 'hit', attacker, target, weapon, damage, isCritical, actor: null, callbackContext: null, check: null, isSuccess: null, successLevel: null, messageId: null, card },
    // The mark the script set on its this: the hook was given the same object
    hook: { hook: 'weaponHitCoC7', event: 'hit', attacker, target, weapon, damage, isCritical, mark: 'marked' }
  }
}

const NOTHING = { events: [], hooks: [] }

test('a ranged hit runs the scripts for each shot that hit, then the hook, on the client that dealt it', () => {
  const v = scenarioValue(results['a ranged hit runs the scripts for each shot that hit, then the hook, on the client that dealt it'])
  // The card as saved before the scripts ran: its damage dealt
  const card = { id: v.cardId, as: 'CoC7ChatCombatRanged', damageDealt: true, isDamageInflicted: null, weaponRolled: true, fumbleAnnounced: null }
  const first = hit({ attacker: 'Shooter', target: 'Target', weapon: v.gunId, damage: 1, isCritical: false, card })
  const critical = hit({ attacker: 'Shooter', target: 'Target', weapon: v.gunId, damage: 10, isCritical: true, card })
  assert.deepEqual(v.seen.Keeper, { events: [first.event, critical.event], hooks: [first.hook, critical.hook] })
  assert.deepEqual(v.seen['Test Player 1'], NOTHING)
  // 12 - 1 - 10
  assert.equal(v.hp, 1)
})

test('a damage card hit runs the scripts, then the hook, on the client that dealt it', () => {
  const v = scenarioValue(results['a damage card hit runs the scripts, then the hook, on the client that dealt it'])
  const { event, hook } = hit({ attacker: 'Brawler', target: 'Victim', weapon: v.clubId, damage: 4, isCritical: false, card: { id: v.cardId, as: 'CoC7ChatDamage', damageDealt: null, isDamageInflicted: true, weaponRolled: null, fumbleAnnounced: null } })
  assert.deepEqual(v.seen.Keeper, { events: [event], hooks: [hook] })
  assert.deepEqual(v.seen['Test Player 1'], NOTHING)
  assert.equal(v.hp, 8)
})

test('a critical damage card hit gives isCritical', () => {
  const v = scenarioValue(results['a critical damage card hit gives isCritical'])
  assert.equal(v.isCritical, true)
  assert.equal(v.event.isCritical, true)
  // 1D6 at most
  assert.equal(v.event.damage, 6)
  assert.equal(v.hp, 6)
})

test('a hit whose damage armour took whole gives damage 0', () => {
  const v = scenarioValue(results['a hit whose damage armour took whole gives damage 0'])
  assert.equal(v.event.damage, 0)
  // The card as saved before the scripts ran: its damage dealt
  assert.equal(v.event.card.as, 'CoC7ChatDamage')
  assert.equal(v.event.card.isDamageInflicted, true)
  assert.equal(v.hp, 12)
})

test('a script that throws stops neither the other scripts nor the hook', () => {
  const v = scenarioValue(results['a script that throws stops neither the other scripts nor the hook'])
  assert.deepEqual(v.effects, ['Live test event recorder', 'Thrower', 'Recorder after the thrower'])
  assert.deepEqual(v.events, ['Live test event recorder', 'Recorder after the thrower'])
  assert.equal(v.hooks, 1)
  assert.equal(v.hp, 10)
})

test('the damage card apply-a-value action is not a hit', () => {
  const v = scenarioValue(results['the damage card apply-a-value action is not a hit'])
  assert.equal(v.target, null)
  assert.equal(v.hp, 9)
  assert.deepEqual(v.seen, { Keeper: NOTHING, 'Test Player 1': NOTHING })
})
