// Live tests of the opposed and combined roll cards, read from test/opposed-maneuver.test.js, test/roll-normalize.test.js and test/join-rolled-card.test.js: a right click on a sheet adds a roll to the open opposed card, or with Alt to the actor's open combined card, a weapon's included; a roll added once the card has rolled starts a new card; on a combat opposed card a maneuver, a Mnvr weapon or a skill other than Dodge, shows the actor's Build, and the winner's weapon offers its damage unless it is a maneuver with none
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, Fighting (Brawl) 50; Live Target, an NPC, Dodge 30; Build is -2 for STR + SIZ up to 64, 0 from 85 to 124
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const results = await runScenarios([
  // Source: Keeper Rulebook v1.9, p. 90-91, opposed rolls, the better level of success wins; p. 106, "Fighting Maneuvers": a maneuver weighs the two sides' Build and achieves its goal instead of inflicting damage. A right click adding a weapon, and a new card for a roll added once the card has rolled: the fork's fixes 8fd6db0a and 606a4928, no rulebook's
  ['a combat opposed card shows Build on a maneuver, offers the winner weapon damage unless it is a maneuver with none, and a roll added once it has rolled starts a new card', async t => {
    // The player's Grappler, STR 60 and SIZ 60, Build 0, with a no-damage Grip maneuver, a Throw maneuver of 1D3 and a club; the Keeper's Small, STR 30 and SIZ 30, Build -2, with Fighting (Brawl) 25 and Dodge 30
    const grappler = await t.spawn('Live Shooter', { name: 'Grappler', at: { x: 2, y: 2 }, changes: { system: { characteristics: { str: { value: 60 }, siz: { value: 60 } } } } })
    const small = await t.spawn('Live Target', { name: 'Small', at: { x: 3, y: 2 }, changes: { system: { characteristics: { str: { value: 30 }, siz: { value: 30 } } } } })
    const grip = await t.fist(grappler, { name: 'Grip', damage: '', mnvr: true })
    const toss = await t.fist(grappler, { name: 'Throw', damage: '1D3', mnvr: true })
    const club = await t.fist(grappler, { name: 'Club' })
    const { brawl } = await t.cudgel(small)
    const dodge = await t.dodge(small)
    // A shift right click adds the roll to the open opposed card, or starts one
    const add = async (page, actor, selector) => {
      const before = new Set(game.messages.map(m => m.id))
      const open = game.messages.filter(m => m.flags.CoC7?.load?.as === 'CoC7ChatOpposedMessage' && m.flags.CoC7.load.cardOpen).map(m => [m.id, m.flags.CoC7.load.actorUuids.length])
      await t.clickSheet(page, actor, selector, { right: true, shiftKey: true })
      return t.waitFor(() => game.messages.find(m => m.flags.CoC7?.load?.as === 'CoC7ChatOpposedMessage' && (!before.has(m.id) || open.some(([id, count]) => id === m.id && m.flags.CoC7.load.actorUuids.length > count))))
    }
    const weapon = item => '.item[data-item-uuid="' + item.uuid + '"] .weapon-name.rollable:not(.alternative-skill)'
    const skill = item => '.item[data-item-uuid="' + item.uuid + '"] .skill-name.rollable:not(.combat)'
    // One contest: the Grappler's weapon against Small's skill, a combat card as the roll was added from the Combat tab; the Keeper makes Small the defender and starts the rolls, Small's 88 failing, and the player rolls 42
    const contest = async (item, against) => {
      await t.clickSheet('Test Player 1', grappler, 'a[data-group="primary"][data-tab="combat"]')
      const card = await add('Test Player 1', grappler, weapon(item))
      await add('Keeper', small, skill(against))
      await t.closeSheet('Keeper', small)
      const cardSelector = '.chat-message[data-message-id="' + card.id + '"] '
      for (let click = 0; click < 2; click++) {
        await t.click('Keeper', '#chat ' + cardSelector + '.actor-portrait[data-actor-uuid="' + small.uuid + '"] button[data-action="participant"]')
      }
      await t.waitFor(() => document.querySelector('#chat ' + cardSelector + 'button[data-action="rollNoPlayers"]'))
      await t.dice('Keeper', [[10, 8], [10, 8]])
      await t.clickCard('Keeper', card.id, 'button[data-action="rollNoPlayers"]')
      await t.waitFor(() => document.querySelector('#chat ' + cardSelector + 'button[data-action="rollActor"][data-actor-uuid="' + grappler.uuid + '"]'))
      await t.rolled('Keeper')
      await t.dice('Test Player 1', [[10, 4], [10, 2]])
      await t.clickCard('Test Player 1', card.id, 'button[data-action="rollActor"][data-actor-uuid="' + grappler.uuid + '"]')
      await t.waitFor(() => document.querySelector('#chat ' + cardSelector + '.coc7-card-result'))
      await t.rolled('Test Player 1')
      const rows = Object.fromEntries([...document.querySelectorAll('#chat ' + cardSelector + '.coc7-group-actor-roll')].map(row => [row.querySelector('.actor-portrait img').dataset.tooltip, [...row.querySelectorAll('.tag')].map(tag => tag.textContent.trim()).filter(text => text.startsWith('Maneuver'))]))
      return {
        id: card.id,
        isCombat: game.messages.get(card.id).flags.CoC7.load.isCombat,
        actors: game.messages.get(card.id).flags.CoC7.load.actorUuids.length,
        tags: rows,
        result: document.querySelector('#chat ' + cardSelector + '.coc7-card-result').textContent.trim(),
        rollDamage: document.querySelector('#chat ' + cardSelector + 'button[data-action="rollDamage"]') !== null
      }
    }
    const gripDodge = await contest(grip, dodge)
    const clubBrawl = await contest(club, brawl)
    const throwDodge = await contest(toss, dodge)
    return { gripDodge, clubBrawl, throwDodge }
  }],
  // Source: Keeper Rulebook v1.9, p. 55, "Combined Skill Rolls": one dice roll against more than one skill. A weapon on a combined card, and a new card for a roll added once the card has rolled: the fork's fixes 8fd6db0a and 606a4928
  ['an Alt right click adds a weapon and a skill to the actor combined card, and a roll added once it has rolled starts a new card', async t => {
    const grappler = await t.spawn('Live Shooter', { name: 'Grappler', at: { x: 2, y: 2 } })
    const club = await t.fist(grappler, { name: 'Club' })
    const brawl = game.actors.get(grappler.id).items.find(i => i.name === 'Fighting (Brawl)')
    const add = async selector => {
      const before = new Set(game.messages.map(m => m.id))
      const counts = Object.fromEntries(game.messages.filter(m => m.flags.CoC7?.load?.as === 'CoC7ChatCombinedMessage').map(m => [m.id, JSON.stringify(m.flags.CoC7.load.actorRolls)]))
      await t.clickSheet('Test Player 1', grappler, selector, { right: true, shiftKey: true, altKey: true })
      return t.waitFor(() => game.messages.find(m => m.flags.CoC7?.load?.as === 'CoC7ChatCombinedMessage' && (!before.has(m.id) || (m.id in counts && JSON.stringify(m.flags.CoC7.load.actorRolls) !== counts[m.id]))))
    }
    await t.clickSheet('Test Player 1', grappler, 'a[data-group="primary"][data-tab="combat"]')
    const first = await add('.item[data-item-uuid="' + club.uuid + '"] .weapon-name.rollable:not(.alternative-skill)')
    await t.clickSheet('Test Player 1', grappler, 'a[data-group="primary"][data-tab="skills"]')
    const joined = await add('.item[data-item-uuid="' + brawl.uuid + '"] .skill-name.rollable:not(.combat)')
    const rolls = message => Object.values(message.flags.CoC7.load.actorRolls).flatMap(actor => actor.rolls.map(roll => roll.key ?? roll.name ?? null))
    const beforeRoll = rolls(game.messages.get(first.id))
    // The player rolls the card: 42
    await t.dice('Test Player 1', [[10, 4], [10, 2]])
    await t.clickCard('Test Player 1', first.id, 'button[data-action="rollActor"]')
    await t.waitFor(() => Object.values(game.messages.get(first.id).flags.CoC7.load.actorRolls)[0].dicePool.rolledDice[0]?.rolled)
    await t.rolled('Test Player 1')
    await t.clickSheet('Test Player 1', grappler, 'a[data-group="primary"][data-tab="combat"]')
    const after = await add('.item[data-item-uuid="' + club.uuid + '"] .weapon-name.rollable:not(.alternative-skill)')
    return { joinedSame: joined.id === first.id, beforeRoll, firstAfter: rolls(game.messages.get(first.id)), newCard: after.id !== first.id, newRolls: rolls(after) }
  }]
], { players: ['Test Player 1'] })

test('a combat opposed card shows Build on a maneuver, offers the winner weapon damage unless it is a maneuver with none, and a roll added once it has rolled starts a new card', () => {
  const v = scenarioValue(results['a combat opposed card shows Build on a maneuver, offers the winner weapon damage unless it is a maneuver with none, and a roll added once it has rolled starts a new card'])
  // The Grip, a maneuver, shows the Grappler's Build; Dodge shows none; the winning maneuver with no damage offers none
  assert.deepEqual(v.gripDodge.tags, { Grappler: ['Maneuver (Build: 0)'], Small: [] })
  assert.equal(v.gripDodge.result, 'Grappler maneuver was successful.')
  assert.equal(v.gripDodge.rollDamage, false)
  // The club, an ordinary weapon, shows no Build; Fighting (Brawl), a skill other than Dodge, shows Small's; the winning club offers its damage
  assert.deepEqual(v.clubBrawl.tags, { Grappler: [], Small: ['Maneuver (Build: -2)'] })
  assert.equal(v.clubBrawl.rollDamage, true)
  // The Throw, a maneuver with damage, offers it
  assert.deepEqual(v.throwDodge.tags, { Grappler: ['Maneuver (Build: 0)'], Small: [] })
  assert.equal(v.throwDodge.rollDamage, true)
  // Each contest a card of its own, as each roll was added once the card before had rolled, each with both actors
  assert.equal(new Set([v.gripDodge.id, v.clubBrawl.id, v.throwDodge.id]).size, 3)
  assert.deepEqual([v.gripDodge.actors, v.clubBrawl.actors, v.throwDodge.actors], [2, 2, 2])
  assert.deepEqual([v.gripDodge.isCombat, v.clubBrawl.isCombat, v.throwDodge.isCombat], [true, true, true])
})

test('an Alt right click adds a weapon and a skill to the actor combined card, and a roll added once it has rolled starts a new card', () => {
  const v = scenarioValue(results['an Alt right click adds a weapon and a skill to the actor combined card, and a roll added once it has rolled starts a new card'])
  assert.equal(v.joinedSame, true)
  assert.equal(v.beforeRoll.length, 2)
  assert.deepEqual(v.firstAfter, v.beforeRoll)
  assert.equal(v.newCard, true)
  assert.equal(v.newRolls.length, 1)
})
