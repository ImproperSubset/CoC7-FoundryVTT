import { combatWith, emitted, hangingOn, hero, keeper, knockedOutAndHangingOn, player, setUp, shown, turnCards } from './hanging-on-cards.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7HangingOn from '../coc7/apps/hanging-on.js'
import CoC7SystemSocket from '../coc7/apps/system-socket.js'
import { held } from './wounded.js'

// Pulp Cthulhu v1.7 p. 61, Avoiding Unconsciousness, as hanging-on-cards.js quotes it: the sheet's button and a turn's card racing its lapse (diary decision 2026-12-09: Hanging On to consciousness)

test('a payment and a lapse of one card at once on the Keeper\'s client: the first queued decides, the other is refused', async (t) => {
  setUp(t)
  for (const first of ['pay', 'lapse']) {
    const actor = hero({ hp: 8 })
    await knockedOutAndHangingOn(actor)
    const { start } = combatWith(actor, 'combat-' + first)
    await start(1)
    const card = turnCards().at(-1)
    const payment = () => CoC7HangingOn.makeLuckSpend(card, { actorUuid: actor.uuid, spend: 'avoidUnconsciousness' })
    if (first === 'pay') {
      const [, lapsed] = await Promise.all([payment(), CoC7HangingOn.lapse(card)])
      assert.equal(lapsed, false)
      assert.equal(card.flags.CoC7.load.result, 'paid')
      assert.ok(hangingOn(actor))
      // 50 - 1 - 2
      assert.equal(actor.system.attribs.lck.value, 47)
      assert.deepEqual(held(actor), ['dying'])
    } else {
      const [lapsed] = await Promise.all([CoC7HangingOn.lapse(card), payment()])
      assert.equal(lapsed, true)
      assert.equal(card.flags.CoC7.load.result, 'lapsed')
      assert.ok(!hangingOn(actor))
      assert.equal(actor.system.attribs.lck.value, 49)
      assert.deepEqual(held(actor), ['dying', 'unconscious'])
      assert.deepEqual(shown(card).offered, [])
    }
  }
})

test('the sheet\'s button on an Unconscious hero makes the spend as a card does: Unconscious removed, Hanging On set, the cost doubled', async (t) => {
  setUp(t)
  const actor = hero({ hp: 4, held: ['unconscious'] })
  await CoC7HangingOn.sheetSpend(actor)
  assert.equal(actor.system.attribs.lck.value, 49)
  assert.equal(actor.system.config.luckAvoidUnconsciousness, 2)
  assert.deepEqual(held(actor), [])
  assert.ok(hangingOn(actor))
})

test('the sheet\'s button, clicked by the player with a turn\'s card unpaid, pays that card through the Keeper\'s client', async (t) => {
  setUp(t)
  const actor = hero({ hp: 8 })
  await knockedOutAndHangingOn(actor)
  const { start } = combatWith(actor)
  await start(1)
  const card = turnCards()[0]
  game.user = player
  await CoC7HangingOn.sheetSpend(actor)
  game.user = keeper
  assert.equal(emitted.length, 1)
  await CoC7SystemSocket.callSocket(emitted.pop())
  assert.equal(card.flags.CoC7.load.result, 'paid')
  assert.equal(actor.system.attribs.lck.value, 47)
  assert.equal(actor.system.config.luckAvoidUnconsciousness, 4)
  assert.ok(hangingOn(actor))
})

test('the sheet\'s button on a conscious hero with no card due spends and doubles the cost, as it always did, and sets no Hanging On', async (t) => {
  setUp(t)
  const actor = hero({ hp: 15 })
  await CoC7HangingOn.sheetSpend(actor)
  assert.equal(actor.system.attribs.lck.value, 49)
  assert.equal(actor.system.config.luckAvoidUnconsciousness, 2)
  assert.ok(!hangingOn(actor))
})
