import './foundry-stubs.js'
import { changes, investigator, setRolls, TestDialog } from './actor-costs.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7ModelsItemSpellSystem from '../coc7/models/item/spell-system.js'

game.user = { id: 'user', isGM: false }

/**
 * Cast a spell costing 1D6+4 MP and 1D4 SAN, as its sheet's Cast button does
 * @param {object} t
 * @param {object} actor
 * @returns {Array} the chat messages created
 */
async function castShrivelling (t, actor) {
  const created = t.mock.method(ChatMessage, 'create', async () => {})
  const spell = {
    parent: { parent: undefined, actor, name: 'Shrivelling' },
    castingTime: '',
    costs: {},
    costList: [
      { type: 'casterCost', if: '', config: { modify: 'mp', value: '1D6+4' } },
      { type: 'casterCost', if: '', config: { modify: 'san', value: '1D4' } }
    ],
    description: { value: '' }
  }
  await CoC7ModelsItemSpellSystem.prototype.cast.call(spell, false)
  return created.mock.calls.map(call => call.arguments[0])
}

test('a cast with MP enough spends the rolled MP and SAN and asks nothing', async (t) => {
  setRolls({ '1D6+4': 7, '1D4': 2 })
  const actor = investigator({ mp: 10, san: 50 })
  const messages = await castShrivelling(t, actor)
  assert.equal(TestDialog.shown.length, 0)
  // 10 MP less 7 rolled; 50 SAN less 2 rolled
  assert.deepEqual(changes(actor), {
    update: [{ 'system.attribs.mp.value': 3 }],
    setSan: [48],
    dealDamage: []
  })
  assert.equal(messages.length, 1)
})

test('a cast short of MP offers HP, and proceeding takes the rest as HP ignoring armour', async (t) => {
  setRolls({ '1D6+4': 7, '1D4': 2 }, 'proceed')
  const actor = investigator({ mp: 5, san: 50 })
  const messages = await castShrivelling(t, actor)
  assert.equal(TestDialog.shown.length, 1)
  // 7 rolled against 5 MP: all 5 MP spent, the 2 short taken as HP
  assert.deepEqual(changes(actor), {
    update: [{ 'system.attribs.mp.value': 0 }],
    setSan: [48],
    dealDamage: [[2, { ignoreArmor: true }]]
  })
  assert.equal(messages.length, 1)
})

test('a cast short of MP whose HP offer is cancelled spends nothing and posts no card', async (t) => {
  setRolls({ '1D6+4': 7, '1D4': 2 }, 'cancel')
  const actor = investigator({ mp: 5, san: 50 })
  const messages = await castShrivelling(t, actor)
  assert.equal(TestDialog.shown.length, 1)
  assert.deepEqual(changes(actor), { update: [], setSan: [], dealDamage: [] })
  assert.equal(messages.length, 0)
})
