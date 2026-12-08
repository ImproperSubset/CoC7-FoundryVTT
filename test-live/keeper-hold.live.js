// Live tests of the Keeper's hold on combat cards, read from test/keeper-hold.test.js and the diary's decisions of 2026-11-16, "combat cards held for the Keeper", "what a held combat card holds", "the Keeper hold setting's scope" and "Keeper-made combat cards held too": with the world setting on, a new melee, response or ranged card is held; a held card disables a player's rolls, and on the ranged card Shoot, but not their choices; the Keeper rolls it and releases it, a player cannot; the setting is the Keeper's alone
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, Firearms (Handgun) 60, Fighting (Brawl) 50; Live Target, an NPC
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const results = await runScenarios([
  ['a held ranged card disables the player Shoot and Roll, not the shot choice, and the Keeper rolls and releases it', async t => {
    await t.setting('holdCombatCards', true)
    const shooter = await t.spawn('Live Shooter', { name: 'Shooter', at: { x: 2, y: 2 } })
    const target = await t.spawn('Live Target', { name: 'Target', at: { x: 7, y: 2 } })
    const gun = await t.handgun(shooter)
    const controls = (page, cardId) => t.controls(page, cardId, { roll: '[data-action="range-initiator-roll"]', shoot: '[data-action="range-initiator-shoot"]', multipleShots: '[data-set="multipleShots"]', release: '[data-action="releaseHold"]' })
    const load = card => game.messages.get(card.id).flags.CoC7.load
    // The player opens the card, held, then picks multiple shots, the shot choice the hold leaves open
    const card = await t.openAttack({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target] })
    const heldOnOpen = { isHeld: load(card).isHeld, player: await controls('Test Player 1', card.id), keeper: await controls('Keeper', card.id) }
    await t.clickCard('Test Player 1', card.id, '[data-action="toggleValue"][data-set="multipleShots"]')
    await t.waitFor(() => load(card).multipleShots)
    const heldMultiple = await controls('Test Player 1', card.id)
    // The Keeper releases it, and the player shoots once and rolls, with the penalty die multiple shots take: tens 3, units 5, penalty tens 2, 35
    await t.clickCard('Keeper', card.id, '[data-action="releaseHold"]')
    await t.waitFor(() => load(card).isHeld === false)
    await t.waitFor(() => t.inPage('Test Player 1', id => document.querySelector('#chat .chat-message[data-message-id="' + id + '"] [data-action="range-initiator-shoot"]')?.disabled === false, card.id))
    const released = await controls('Test Player 1', card.id)
    await t.clickCard('Test Player 1', card.id, '[data-action="range-initiator-shoot"]')
    await t.waitFor(() => load(card).shots.length === 1)
    await t.dice('Test Player 1', [[10, 3], [10, 5], [10, 2]])
    await t.clickCard('Test Player 1', card.id, '[data-action="range-initiator-roll"]')
    await t.waitFor(() => load(card).weaponRolled)
    await t.rolled('Test Player 1')
    // A second card, held, which the Keeper rolls without releasing it: 42
    const keeperCard = await t.openAttack({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target] })
    await t.dice('Keeper', [[10, 4], [10, 2]])
    await t.clickCard('Keeper', keeperCard.id, '[data-action="range-initiator-roll"]')
    await t.waitFor(() => load(keeperCard).weaponRolled)
    await t.rolled('Keeper')
    // With the setting off, a new card is open
    await t.setting('holdCombatCards', false)
    const openCard = await t.openAttack({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target] })
    return {
      heldOnOpen,
      heldMultiple,
      released,
      playerRolled: load(card).shots[0].dicePool.rolledDice[0],
      keeperRolled: { weaponRolled: load(keeperCard).weaponRolled, isHeld: load(keeperCard).isHeld },
      offSetting: { isHeld: load(openCard).isHeld, player: await controls('Test Player 1', openCard.id), keeper: await controls('Keeper', openCard.id) }
    }
  }],
  ['a held melee attack card disables the player roll, and the Keeper rolls and releases it', async t => {
    await t.setting('holdCombatCards', true)
    const { attacker, target, club } = await t.ring()
    const controls = (page, cardId) => t.controls(page, cardId, { roll: 'button[data-action="attackerRoll"]', release: 'button[data-action="releaseHold"]' })
    const load = card => game.messages.get(card.id).flags.CoC7.load
    const card = await t.openAttack({ page: 'Test Player 1', attacker, weapon: club, targets: [target] })
    const held = { isHeld: load(card).isHeld, player: await controls('Test Player 1', card.id), keeper: await controls('Keeper', card.id) }
    // The Keeper releases it, and the player rolls: 35
    await t.clickCard('Keeper', card.id, 'button[data-action="releaseHold"]')
    await t.waitFor(() => load(card).isHeld === false)
    await t.waitFor(() => t.inPage('Test Player 1', id => document.querySelector('#chat .chat-message[data-message-id="' + id + '"] button[data-action="attackerRoll"]')?.disabled === false, card.id))
    const released = await controls('Test Player 1', card.id)
    await t.dice('Test Player 1', [[10, 3], [10, 5]])
    await t.clickCard('Test Player 1', card.id, 'button[data-action="attackerRoll"]')
    await t.waitFor(() => load(card).dicePool.rolledDice[0]?.rolled)
    await t.rolled('Test Player 1')
    // A second card, held, which the Keeper rolls without releasing it: 42
    const keeperCard = await t.openAttack({ page: 'Test Player 1', attacker, weapon: club, targets: [target] })
    await t.dice('Keeper', [[10, 4], [10, 2]])
    await t.clickCard('Keeper', keeperCard.id, 'button[data-action="attackerRoll"]')
    await t.waitFor(() => load(keeperCard).dicePool.rolledDice[0]?.rolled)
    await t.rolled('Keeper')
    // With the setting off, a new card is open
    await t.setting('holdCombatCards', false)
    const openCard = await t.openAttack({ page: 'Test Player 1', attacker, weapon: club, targets: [target] })
    return {
      held,
      released,
      playerRolled: load(card).dicePool.rolledDice[0],
      keeperRolled: { die: load(keeperCard).dicePool.rolledDice[0], isHeld: load(keeperCard).isHeld },
      offSetting: { isHeld: load(openCard).isHeld, player: await controls('Test Player 1', openCard.id), keeper: await controls('Keeper', openCard.id) }
    }
  }],
  ['a Keeper NPC attack opens the player response card held, its responses open and its roll disabled until released', async t => {
    await t.setting('holdCombatCards', true)
    // The Keeper's NPC, with a club of its own, attacks the player's investigator
    const { attacker: investigator, target: npc } = await t.ring({ names: { attacker: 'Defender', target: 'Attacker' } })
    const { cudgel } = await t.cudgel(npc)
    // The investigator's Dodge, half its DEX 50: 25
    const dodge = await t.dodge(investigator)
    const load = card => game.messages.get(card.id).flags.CoC7.load
    // The Keeper's own attack card is held too, and the Keeper rolls it: 42
    const { card } = await t.melee({ page: 'Keeper', attacker: npc, weapon: cudgel, target: investigator, attackDice: [[10, 4], [10, 2]] })
    const response = await t.waitFor(() => game.messages.find(m => m.flags.CoC7?.load?.as === 'CoC7ChatCombatMelee' && m.flags.CoC7.load.attackerMessageId === card.id))
    const state = async (page, selector) => (await t.controls(page, response.id, { state: selector })).state
    const attackHeld = load(card).isHeld
    const responseHeld = load(response).isHeld
    const choices = { dodge: await state('Test Player 1', 'button[data-action="dodge"]'), fightBack: await state('Test Player 1', 'button[data-action="setFightBack"]'), release: await state('Test Player 1', 'button[data-action="releaseHold"]') }
    // The player picks Dodge, which the hold leaves open; its roll is then held
    await t.clickCard('Test Player 1', response.id, 'button[data-action="dodge"]')
    await t.waitFor(() => load(response).itemUuid === dodge.uuid)
    await t.waitFor(() => t.inPage('Test Player 1', id => document.querySelector('#chat .chat-message[data-message-id="' + id + '"] button[data-action="targetRoll"]'), response.id))
    const heldRoll = await state('Test Player 1', 'button[data-action="targetRoll"]')
    const keeperRelease = await state('Keeper', 'button[data-action="releaseHold"]')
    // The Keeper releases it, and the player rolls Dodge: 13
    await t.clickCard('Keeper', response.id, 'button[data-action="releaseHold"]')
    await t.waitFor(() => load(response).isHeld === false)
    await t.waitFor(() => t.inPage('Test Player 1', id => document.querySelector('#chat .chat-message[data-message-id="' + id + '"] button[data-action="targetRoll"]')?.disabled === false, response.id))
    await t.dice('Test Player 1', [[10, 1], [10, 3]])
    await t.clickCard('Test Player 1', response.id, 'button[data-action="targetRoll"]')
    await t.waitFor(() => load(response).responded)
    await t.rolled('Test Player 1')
    return { attackHeld, responseHeld, choices, heldRoll, keeperRelease, dodgeRolled: load(response).dicePool.rolledDice[0] }
  }],
  ['the hold setting is the Keeper own: a player Configure Settings does not offer it', async t => {
    const offered = async page => {
      await t.click(page, '#sidebar button[data-action="tab"][data-tab="settings"]')
      await t.click(page, '#settings button[data-app="configure"]')
      await t.inPage(page, () => globalThis.liveTest.waitFor(() => document.querySelector('#settings-config')))
      // Every CoC7 setting the dialog offers, on any of its tabs
      const offer = await t.inPage(page, () => ({ hold: document.querySelector('#settings-config [name="CoC7.holdCombatCards"]') !== null, any: document.querySelectorAll('#settings-config [name^="CoC7."]').length }))
      await t.inPage(page, () => foundry.applications.instances.get('settings-config')?.close())
      await t.click(page, '#sidebar button[data-action="tab"][data-tab="chat"]')
      return offer
    }
    return { keeper: await offered('Keeper'), player: await offered('Test Player 1') }
  }]
], { players: ['Test Player 1'] })

test('a held ranged card disables the player Shoot and Roll, not the shot choice, and the Keeper rolls and releases it', () => {
  const v = scenarioValue(results['a held ranged card disables the player Shoot and Roll, not the shot choice, and the Keeper rolls and releases it'])
  // Held on opening: the player's Roll disabled, the shot choice open, no Release for the player; the Keeper's all open, with Release
  assert.deepEqual(v.heldOnOpen, { isHeld: true, player: { roll: 'disabled', shoot: 'none', multipleShots: 'open', release: 'none' }, keeper: { roll: 'open', shoot: 'none', multipleShots: 'open', release: 'open' } })
  // Multiple shots picked: the player's Shoot shows, disabled too, and Roll waits for a shot
  assert.deepEqual(v.heldMultiple, { roll: 'none', shoot: 'disabled', multipleShots: 'open', release: 'none' })
  // Released: the player's Shoot open, Roll still waiting for a shot
  assert.deepEqual(v.released, { roll: 'none', shoot: 'open', multipleShots: 'open', release: 'none' })
  // 30 + 5, the penalty die's 20 not kept
  assert.deepEqual(v.playerRolled, { rolled: true, baseDie: 3, bonusDice: [], penaltyDice: [2], unitDie: 5 })
  assert.deepEqual(v.keeperRolled, { weaponRolled: true, isHeld: true })
  assert.deepEqual(v.offSetting, { isHeld: false, player: { roll: 'open', shoot: 'none', multipleShots: 'open', release: 'none' }, keeper: { roll: 'open', shoot: 'none', multipleShots: 'open', release: 'none' } })
})

test('a held melee attack card disables the player roll, and the Keeper rolls and releases it', () => {
  const v = scenarioValue(results['a held melee attack card disables the player roll, and the Keeper rolls and releases it'])
  assert.deepEqual(v.held, { isHeld: true, player: { roll: 'disabled', release: 'none' }, keeper: { roll: 'open', release: 'open' } })
  assert.deepEqual(v.released, { roll: 'open', release: 'none' })
  assert.deepEqual(v.playerRolled, { rolled: true, baseDie: 3, bonusDice: [], penaltyDice: [], unitDie: 5 })
  assert.deepEqual(v.keeperRolled, { die: { rolled: true, baseDie: 4, bonusDice: [], penaltyDice: [], unitDie: 2 }, isHeld: true })
  assert.deepEqual(v.offSetting, { isHeld: false, player: { roll: 'open', release: 'none' }, keeper: { roll: 'open', release: 'none' } })
})

test('a Keeper NPC attack opens the player response card held, its responses open and its roll disabled until released', () => {
  const v = scenarioValue(results['a Keeper NPC attack opens the player response card held, its responses open and its roll disabled until released'])
  assert.equal(v.attackHeld, true)
  assert.equal(v.responseHeld, true)
  assert.deepEqual(v.choices, { dodge: 'open', fightBack: 'open', release: 'none' })
  assert.equal(v.heldRoll, 'disabled')
  assert.equal(v.keeperRelease, 'open')
  assert.deepEqual(v.dodgeRolled, { rolled: true, baseDie: 1, bonusDice: [], penaltyDice: [], unitDie: 3 })
})

test('the hold setting is the Keeper own: a player Configure Settings does not offer it', () => {
  const v = scenarioValue(results['the hold setting is the Keeper own: a player Configure Settings does not offer it'])
  assert.equal(v.keeper.hold, true)
  assert.equal(v.player.hold, false)
})
