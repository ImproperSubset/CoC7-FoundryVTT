import { settings } from './foundry-stubs.js'
import { serverRoundTrip } from './active-effects.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7DeleteActiveEffect from '../coc7/hooks/delete-active-effect.js'
import CoC7Setup from '../coc7/hooks/setup.js'
import { held } from './wounded.js'
import { atFirstTurn, combatWith, created, damageCard, hangingOn, hero, keeper, knockedOutAndHangingOn, pay, player, setUp, shown, turnCards } from './hanging-on-cards.js'
import CoC7ChatDamage from '../coc7/apps/chat-damage.js'

// Pulp Cthulhu v1.7 p. 61, Avoiding Unconsciousness, as hanging-on-cards.js quotes it: the hero Jake spends 1, 2 and 4, then falls unconscious (diary decision 2026-12-09: Hanging On to consciousness)

test('the system adds Hanging On to the status effects, not as one of its conditions', () => {
  CONFIG.statusEffects = [{ id: 'dead', name: 'EFFECT.StatusDead', img: 'icons/svg/skull.svg' }, { id: 'unconscious', name: 'EFFECT.StatusUnconscious', img: 'icons/svg/unconscious.svg' }]
  CoC7Setup()
  const status = CONFIG.statusEffects.find(s => s.id === 'hangingOn')
  assert.equal(status?.name, 'CoC7.HangingOn')
  assert.equal(status?.img, 'systems/CoC7/assets/game-icons/lorc/hand.svg')
})

test('Avoid Unconsciousness spent on the damage card removes Unconscious and sets Hanging On, an effect with no condition field', async (t) => {
  setUp(t)
  const actor = hero({ hp: 8 })
  await knockedOutAndHangingOn(actor)
  assert.equal(actor.system.attribs.lck.value, 49)
  assert.equal(actor.system.config.luckAvoidUnconsciousness, 2)
  assert.deepEqual(held(actor), ['dying'])
  assert.ok(hangingOn(actor))
  assert.equal(actor.system.conditions.hangingOn, undefined)
})

test('Jake, Pulp Cthulhu p. 61: 1 on the damage card, 2 and 4 on his turns\' cards, then the next left unpaid, and he falls unconscious when his turn passes, the cost back at 1', async (t) => {
  setUp(t)
  const actor = hero({ hp: 8 })
  await knockedOutAndHangingOn(actor)
  const { start, end } = combatWith(actor)
  for (const [round, cost] of [[1, 2], [2, 4]]) {
    await start(round)
    const card = turnCards().at(-1)
    assert.equal(turnCards().length, round)
    assert.equal(card.flags.CoC7.load.cost, cost)
    assert.deepEqual(shown(card).offered, ['avoidUnconsciousness'])
    await pay(card, actor)
    assert.equal(card.flags.CoC7.load.result, 'paid')
    assert.deepEqual(card.flags.CoC7.load.luckSpent, [{ spend: 'avoidUnconsciousness', luck: cost, lifted: [] }])
    assert.deepEqual(shown(card).offered, [])
    assert.deepEqual(shown(card).spent, ['CoC7.PulpLuckSpent name=CoC7.Settings.PulpRules.LuckUnconsciousness.Name luck=' + cost])
    assert.ok(hangingOn(actor))
    await end(round)
    assert.deepEqual(held(actor), ['dying'])
  }
  // 50 - 1 - 2 - 4
  assert.equal(actor.system.attribs.lck.value, 43)
  assert.equal(actor.system.config.luckAvoidUnconsciousness, 8)
  await start(3)
  const card = turnCards().at(-1)
  assert.equal(card.flags.CoC7.load.cost, 8)
  await end(3)
  assert.equal(card.flags.CoC7.load.result, 'lapsed')
  assert.deepEqual(shown(card).offered, [])
  assert.equal(shown(card).lapsed, 'CoC7.HangingOnLapsed name=Jake')
  assert.deepEqual(held(actor), ['dying', 'unconscious'])
  assert.ok(!hangingOn(actor))
  assert.equal(actor.system.attribs.lck.value, 43)
  assert.equal(actor.system.config.luckAvoidUnconsciousness, 1)
  // The lapse posts no card offering Avoid Unconsciousness on its Unconscious
  assert.equal(created.length, 3)
})

test('a turn started again in the same round, by a step back and forward or a change of order, asks once', async (t) => {
  setUp(t)
  const actor = hero({ hp: 8 })
  const { combat, combatant, start } = await atFirstTurn(actor)
  await start(1)
  await combat._onStartTurn(combatant, { round: 1, turn: 1, skipped: false })
  assert.equal(turnCards().length, 1)
})

test('a payment made twice, or after the card is paid, spends once', async (t) => {
  setUp(t)
  const actor = hero({ hp: 8 })
  const { card } = await atFirstTurn(actor)
  await Promise.all([pay(card, actor), pay(card, actor)])
  await pay(card, actor)
  assert.equal(actor.system.attribs.lck.value, 47)
  assert.equal(card.flags.CoC7.load.luckSpent.length, 1)
})

test('a skipped turn, as on the Keeper\'s Next Round, lapses nothing at its end; its card left unpaid lapses at the hero\'s next turn start, which asks nothing', async (t) => {
  setUp(t)
  const actor = hero({ hp: 8 })
  const { start, end } = await atFirstTurn(actor)
  await end(1, { skipped: true })
  assert.ok(hangingOn(actor))
  assert.deepEqual(held(actor), ['dying'])
  await start(2)
  assert.equal(turnCards().length, 1)
  assert.equal(turnCards()[0].flags.CoC7.load.result, 'lapsed')
  assert.deepEqual(held(actor), ['dying', 'unconscious'])
  assert.ok(!hangingOn(actor))
})

test('a change of turn order, whose end leaves the combat at the same round and turn, lapses no one', async (t) => {
  setUp(t)
  const actor = hero({ hp: 8 })
  const { end } = await atFirstTurn(actor)
  // Foundry's change of combatant ends the moved one's turn at the combat's current round and turn
  await end(1, { at: { round: 1, turn: 0 } })
  assert.ok(hangingOn(actor))
  assert.equal(turnCards()[0].flags.CoC7.load.result, '')
})

test('a turn end with no card posted at that turn\'s start, the hero knocked out during it, lapses nothing', async (t) => {
  setUp(t)
  const actor = hero({ hp: 8 })
  const { start, end } = combatWith(actor)
  await start(1)
  await knockedOutAndHangingOn(actor)
  await end(1)
  assert.equal(turnCards().length, 0)
  assert.ok(hangingOn(actor))
  assert.deepEqual(held(actor), ['dying'])
})

test('a hero without the Luck for the cost at a turn\'s start lapses at once, the card showing the lapse with no button', async (t) => {
  setUp(t)
  // 2 Luck: 1 on the damage card, then 1 left for a cost of 2
  const actor = hero({ hp: 8, luck: 2 })
  const { card } = await atFirstTurn(actor)
  assert.equal(card.flags.CoC7.load.result, 'lapsed')
  assert.deepEqual(shown(card).offered, [])
  assert.deepEqual(held(actor), ['dying', 'unconscious'])
  assert.ok(!hangingOn(actor))
  assert.equal(actor.system.attribs.lck.value, 1)
  assert.equal(actor.system.config.luckAvoidUnconsciousness, 1)
})

test('the Keeper removing Hanging On by hand resets the cost to 1; a deletion made on another client resets nothing here', async (t) => {
  setUp(t)
  const actor = hero({ hp: 8 })
  await knockedOutAndHangingOn(actor)
  const effect = actor.effects.find(e => e.statuses.has('hangingOn'))
  await CoC7DeleteActiveEffect(effect, {}, 'player')
  await serverRoundTrip()
  assert.equal(actor.system.config.luckAvoidUnconsciousness, 2)
  await actor.deleteEmbeddedDocuments('ActiveEffect', [effect.id])
  assert.ok(!hangingOn(actor))
  assert.equal(actor.system.config.luckAvoidUnconsciousness, 1)
  assert.deepEqual(held(actor), ['dying'])
})

test('with Avoid Unconsciousness\'s setting off, a turn asks nothing and lapses nothing', async (t) => {
  setUp(t)
  const actor = hero({ hp: 8 })
  await knockedOutAndHangingOn(actor)
  settings.pulpRuleLuckUnconsciousness = false
  const { start, end } = combatWith(actor)
  await start(1)
  await end(1)
  assert.equal(turnCards().length, 0)
  assert.ok(hangingOn(actor))
})

test('a combat\'s end removes its combatants\' Hanging On, resetting the cost, sets no Unconscious, and a turn\'s card left unpaid loses its button', async (t) => {
  setUp(t)
  const actor = hero({ hp: 8 })
  const { combat, card } = await atFirstTurn(actor)
  combat._onDelete({}, 'keeper')
  // Foundry's _onDelete waits for nothing, so the test waits until the card is drawn again
  for (let wait = 0; wait < 100 && shown(card).offered.length; wait++) {
    await serverRoundTrip()
  }
  assert.ok(!hangingOn(actor))
  assert.equal(actor.system.config.luckAvoidUnconsciousness, 1)
  assert.deepEqual(held(actor), ['dying'])
  assert.deepEqual(shown(card).offered, [])
  assert.equal(card.flags.CoC7.load.result, '')
})

test('a combat\'s end on a client that is not the active Gamemaster\'s removes nothing', async (t) => {
  setUp(t)
  const actor = hero({ hp: 8 })
  await knockedOutAndHangingOn(actor)
  const { combat } = combatWith(actor)
  game.user = player
  combat._onDelete({}, 'keeper')
  game.user = keeper
  for (let wait = 0; wait < 10; wait++) {
    await serverRoundTrip()
  }
  assert.ok(hangingOn(actor))
})

test('It\'s Only a Scratch lifting the hero above zero on the card whose Avoid Unconsciousness lifted that hit\'s Unconscious ends Hanging On, resetting the cost', async (t) => {
  setUp(t)
  const actor = hero({ hp: 8 })
  const card = await knockedOutAndHangingOn(actor)
  // 1D6 of 4: 0 + 4, back from the brink
  await pay(card, actor, CoC7ChatDamage.makeLuckSpend, 'heal')
  assert.equal(actor.system.attribs.hp.value, 4)
  assert.deepEqual(held(actor), [])
  assert.ok(!hangingOn(actor))
  assert.equal(actor.system.config.luckAvoidUnconsciousness, 1)
  // 50 - 1 - 20
  assert.equal(actor.system.attribs.lck.value, 29)
})

test('It\'s Only a Scratch on a card that made no Avoid Unconsciousness spend leaves a Hanging On held from elsewhere', async (t) => {
  setUp(t)
  const actor = hero({ hp: 8 })
  await knockedOutAndHangingOn(actor)
  // Healed back to 15 by the Keeper, then hit for 3 on another card
  actor.system.attribs.hp.value = 15
  const card = await damageCard(actor, 3)
  await pay(card, actor, CoC7ChatDamage.makeLuckSpend, 'heal')
  assert.equal(actor.system.attribs.hp.value, 15)
  assert.ok(hangingOn(actor))
  assert.equal(actor.system.config.luckAvoidUnconsciousness, 2)
})

test('an Avoid Unconsciousness spend on another card during the hero\'s turn pays the turn\'s card, which records it and does not lapse', async (t) => {
  setUp(t)
  const actor = hero({ hp: 8 })
  const { card, end } = await atFirstTurn(actor)
  // Healed to 8 by the Keeper, then knocked out again by 8 on another card during the hero's turn
  actor.system.attribs.hp.value = 8
  const second = await damageCard(actor, 8)
  assert.deepEqual(held(actor), ['dying', 'unconscious'])
  await pay(second, actor, CoC7ChatDamage.makeLuckSpend)
  assert.equal(card.flags.CoC7.load.result, 'paid')
  assert.deepEqual(card.flags.CoC7.load.luckSpent, [{ spend: 'avoidUnconsciousness', luck: 2, lifted: ['unconscious'] }])
  assert.deepEqual(shown(card).offered, [])
  await end(1)
  assert.equal(card.flags.CoC7.load.result, 'paid')
  assert.ok(hangingOn(actor))
  assert.deepEqual(held(actor), ['dying'])
  // 50 - 1 - 2, the turn's card asking nothing more
  assert.equal(actor.system.attribs.lck.value, 47)
  assert.equal(actor.system.config.luckAvoidUnconsciousness, 4)
})

test('a hero holding Dead at a turn\'s start has Hanging On removed, with no card and no Unconscious, the cost back at 1', async (t) => {
  setUp(t)
  const actor = hero({ hp: 8 })
  await knockedOutAndHangingOn(actor)
  await actor.conditionsSet(['dead'])
  const { start } = combatWith(actor)
  await start(1)
  assert.equal(turnCards().length, 0)
  assert.ok(!hangingOn(actor))
  assert.ok(!held(actor).includes('unconscious'))
  assert.equal(actor.system.config.luckAvoidUnconsciousness, 1)
})

test('deleting a combat that never started leaves Hanging On, as outside combat', async (t) => {
  setUp(t)
  const actor = hero({ hp: 8 })
  await knockedOutAndHangingOn(actor)
  const { combat } = combatWith(actor)
  combat._onDelete({}, 'keeper')
  for (let wait = 0; wait < 10; wait++) {
    await serverRoundTrip()
  }
  assert.ok(hangingOn(actor))
  assert.equal(actor.system.config.luckAvoidUnconsciousness, 2)
})
