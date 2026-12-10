import { documents, settings } from './foundry-stubs.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7ChatDamage from '../coc7/apps/chat-damage.js'

settings.displayActorOnCard = false

const ARMOR_ABSORBS = 'CoC7.ArmorAbsorbsDamage'

/**
 * Create a damage card message for a 1D3 bite that adds a damage bonus of -2, already rolled
 * @param {object} options
 * @param {int} options.total            The rolled total
 * @param {string} options.targetArmor   The armor on the card
 * @param {boolean} options.ignoreArmor  Whether the card ignores armor
 * @param {boolean} options.hasTarget    Whether the card has a target
 * @param {boolean} options.isDamageInflicted Whether the damage was already inflicted
 * @returns {object}
 */
function message ({ total, targetArmor = '0', ignoreArmor = false, hasTarget = true, isDamageInflicted = false }) {
  documents['Actor.attacker'] = { isToken: false, img: '', name: 'Attacker', uuid: 'Actor.attacker', system: { attribs: { db: { value: '-2' } } } }
  documents['Item.bite'] = { name: 'Bite', img: '', uuid: 'Item.bite', system: { description: { value: '' }, properties: { addb: true, ahdb: false, spcl: false }, range: { normal: { damage: '1D3' } } } }
  documents['Actor.target'] = { isToken: false, img: '', name: 'Target', uuid: 'Actor.target', dealt: [], dealDamage (amount, options) { this.dealt.push({ amount, options }) } }
  return {
    id: 'message',
    rolls: [{ total, render: async () => '<div class="dice-roll"></div>' }],
    flags: {
      CoC7: {
        load: {
          as: 'CoC7ChatDamage',
          attackerUuid: 'Actor.attacker',
          cardOpen: true,
          damageRange: 'normal',
          ignoreArmor,
          isCritical: false,
          isDamageInflicted,
          isImpale: false,
          itemUuid: 'Item.bite',
          resultText: '',
          rollDamage: true,
          targetArmor,
          targetUuid: (hasTarget ? 'Actor.target' : undefined)
        }
      }
    }
  }
}

/**
 * The damage figure the card shows: the total, the Inflict pain button, or the damage inflicted
 * @param {object} options see message
 * @returns {string|int}
 */
async function cardDamage (options) {
  const check = await CoC7ChatDamage.loadFromMessage(message(options))
  return (await check.getTemplateData()).inflictDamageText
}

test('a roll below zero shows 0 damage, not the negative total, whether armor is counted or ignored', async () => {
  assert.equal(await cardDamage({ total: -1, hasTarget: false }), 0)
  assert.equal(await cardDamage({ total: -1, targetArmor: '0' }), 0)
  assert.equal(await cardDamage({ total: -1, ignoreArmor: true }), 0)
  assert.equal(await cardDamage({ total: -1, ignoreArmor: true, isDamageInflicted: true }), 0)
})

test('armor is said to absorb the damage only where armor brought the total to zero or less', async () => {
  assert.equal(await cardDamage({ total: -1, targetArmor: '2' }), 0)
  assert.equal(await cardDamage({ total: 0, targetArmor: '0' }), 0)
  assert.equal(await cardDamage({ total: 2, targetArmor: '2' }), ARMOR_ABSORBS)
  assert.equal(await cardDamage({ total: 2, targetArmor: '3' }), ARMOR_ABSORBS)
})

test('damage above zero still shows the total less any armor counted', async () => {
  assert.equal(await cardDamage({ total: 3, targetArmor: '1' }), 2)
  assert.equal(await cardDamage({ total: 3, targetArmor: '1', ignoreArmor: true }), 3)
  assert.equal(await cardDamage({ total: 3, hasTarget: false }), 3)
})

test('Inflict pain on a roll below zero with armor ignored deals 0 and the card reads 0 inflicted', async (t) => {
  const card = message({ total: -1, ignoreArmor: true })
  let updated
  t.mock.method(CoC7ChatDamage.prototype, 'updateMessage', function () {
    updated = this
  })
  await CoC7ChatDamage._onClickEvent({ currentTarget: { dataset: { action: 'dealDamage' } } }, card)
  assert.deepEqual(documents['Actor.target'].dealt, [{ amount: 0, options: { ignoreArmor: true, taken: true, report: {} } }])
  const data = await updated.getTemplateData()
  assert.equal(data.isDamageInflicted, true)
  assert.equal(data.inflictDamageText, 0)
})

test('an armour roll the card carries before its damage roll is shown as its roll, and the damage is read from the damage roll', async () => {
  const card = message({ total: 5, targetArmor: '2' })
  // The Keeper rolled armour of 1D3, 2, before the damage roll of 5 (diary decision 2026-12-10: an armour roll carried on the card's message)
  const armour = { total: 2, isDeterministic: false, options: { reason: 'armor' }, toAnchor: () => ({ outerHTML: '<a class="inline-roll inline-result inline-dsn-hidden">2</a>' }) }
  card.rolls.unshift(armour)
  const data = await (await CoC7ChatDamage.loadFromMessage(card)).getTemplateData()
  // 5 less 2
  assert.equal(data.inflictDamageText, 3)
  assert.equal(data.rollHtml, '<div class="dice-roll"></div>')
  assert.equal(data.targetArmorRoll, '<a class="inline-roll inline-result inline-dsn-hidden">2</a>')
  // Armour the Keeper typed over the roll shows as typed
  card.flags.CoC7.load.targetArmor = '1'
  assert.equal((await (await CoC7ChatDamage.loadFromMessage(card)).getTemplateData()).targetArmorRoll, '1')
})

test('a melee card saved again sets up its damage card while that card holds no damage roll, an armour roll alone included, and leaves a rolled one', async (t) => {
  const { default: CoC7ChatCombatMelee } = await import('../coc7/apps/chat-combat-melee.js')
  const damageCards = {
    // Nothing rolled yet
    unrolled: { id: 'unrolled', rolls: [] },
    // The Keeper rolled the target's armour of 1D3 before the damage (diary decision 2026-12-10: an armour roll carried on the card's message)
    armourOnly: { id: 'armourOnly', rolls: [{ total: 2, options: { reason: 'armor' } }] },
    // The damage rolled
    rolled: { id: 'rolled', rolls: [{ total: 2, options: { reason: 'armor' } }, { total: 5, options: {} }] }
  }
  const saved = { Hooks: globalThis.Hooks }
  t.after(() => {
    delete game.messages
    delete foundry.utils.diffObject
    globalThis.Hooks = saved.Hooks
    delete game.user
  })
  game.messages = { get: id => damageCards[id] }
  game.user = { id: 'keeper', isGM: true }
  foundry.utils.diffObject = (...objects) => objects[1]
  globalThis.Hooks = { call: () => {} }
  const setUp = []
  t.mock.method(CoC7ChatDamage, 'loadFromMessage', async damageMessage => ({ updateFromCombatMelee: () => setUp.push(damageMessage.id) }))
  t.mock.method(CoC7ChatCombatMelee.prototype, 'getChatData', async () => ({}))
  for (const damageMessageId of Object.keys(damageCards)) {
    const card = new CoC7ChatCombatMelee()
    card.message = { id: 'melee', flags: { CoC7: { load: { damageMessageId } } }, canUserModify: () => true, toObject: () => ({}), update: async () => {} }
    await card.updateMessage()
  }
  assert.deepEqual(setUp, ['unrolled', 'armourOnly'])
})
