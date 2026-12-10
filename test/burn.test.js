import { documents } from './foundry-stubs.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7Burn from '../coc7/apps/burn.js'
import CoC7ModelsCombatDocumentClass from '../coc7/models/combat/document-class.js'
import CoC7ModelsItemWeaponSystem from '../coc7/models/item/weapon-system.js'
import CoC7SystemSocket from '../coc7/apps/system-socket.js'
import CoC7WeaponHitCoC7 from '../coc7/hooks/weapon-hit-coc7.js'

CONST.DOCUMENT_OWNERSHIP_LEVELS = { NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 }
// Foundry 13 has no ACTIVE_EFFECT_SHOW_ICON, which the stub reads as missing rather than throwing
CONST.ACTIVE_EFFECT_SHOW_ICON = undefined
CONFIG.statusEffects = [
  { id: 'dead', name: 'EFFECT.StatusDead', img: 'icons/svg/skull.svg' },
  { id: 'burning', name: 'EFFECT.StatusBurning', img: 'icons/svg/fire.svg' }
]
// The key and the data it was given, as name=value
game.i18n.format = (key, data) => key + ' ' + Object.entries(data).map(([name, value]) => name + '=' + value).join(' ')
game.user = { id: 'keeper', isGM: true }
game.users = [{ id: 'keeper', isGM: true }, { id: 'player', isGM: false }, { id: 'other', isGM: false }]
Hooks.callAll = () => {}

/**
 * Chat messages created, each its data
 */
const created = []

globalThis.ChatMessage = {
  create: async (data) => {
    created.push(data)
  },
  getSpeaker: ({ actor } = {}) => ({ actor: actor?.id ?? null })
}

/**
 * Roll whose minimum is worked out for formulas of the form NdM+K, as Foundry's minimize gives 1 for each die
 */
globalThis.Roll = class {
  /**
   * Remember the formula
   * @param {string} formula
   */
  constructor (formula) {
    this.formula = formula
  }

  /**
   * The least the formula can roll
   * @param {object} options
   * @param {boolean} options.minimize
   * @returns {object}
   */
  evaluateSync ({ minimize }) {
    const match = this.formula.match(/^(\d+)D\d+(?:([+-])(\d+))?$/i)
    if (!minimize || !match) {
      throw new Error('Test roll cannot minimize ' + this.formula)
    }
    return { total: parseInt(match[1], 10) + (match[2] === '-' ? -1 : 1) * parseInt(match[3] ?? '0', 10) }
  }
}

/**
 * Read a dotted path of the object
 * @param {object} object
 * @param {string} path
 * @returns {*}
 */
function getPath (object, path) {
  return path.split('.').reduce((c, k) => c?.[k], object)
}

/**
 * Wait as a change sent to the server does, so other work runs before it is saved
 * @returns {Promise}
 */
async function serverRoundTrip () {
  await new Promise(resolve => setImmediate(resolve))
}

/**
 * Give a document Foundry's getFlag and setFlag, setFlag merging an object into the one stored once the server has it
 * @param {object} document
 * @returns {object}
 */
function flagged (document) {
  document.flags ??= {}
  document.getFlag = (scope, key) => getPath(document.flags, scope + '.' + key)
  document.setFlag = async (scope, key, value) => {
    await serverRoundTrip()
    document.flags[scope] ??= {}
    const current = document.flags[scope][key]
    document.flags[scope][key] = (typeof current === 'object' && current !== null && typeof value === 'object' ? { ...current, ...value } : value)
  }
  return document
}

/**
 * An ActiveEffect as Foundry keeps it on an actor
 * @param {object} data
 * @param {string} data.id
 * @param {Array} data.statuses
 * @param {boolean} data.disabled
 * @param {object} data.flags
 * @returns {object}
 */
function activeEffect ({ id, statuses = [], disabled = false, flags = {}, ...data }) {
  return flagged({ ...data, id, active: !disabled, disabled, statuses: new Set(statuses), flags: structuredClone(flags) })
}

/**
 * An actor that can burn, owned by the users given, recording the damage dealt to it and the attribute checks rolled for it
 * @param {string} uuid
 * @param {Array} owners the ids of the users who own it
 * @returns {object}
 */
function burnable (uuid = 'Actor.target', owners = ['keeper', 'player']) {
  let next = 0
  const actor = flagged({
    id: uuid.split('.').pop(),
    name: 'Target',
    uuid,
    effects: [],
    dealt: [],
    rolled: [],
    async attributeCheck (attributeName, fastForward, options) {
      this.rolled.push({ attributeName, fastForward, options })
    },
    async createEmbeddedDocuments (type, data) {
      assert.equal(type, 'ActiveEffect')
      await serverRoundTrip()
      for (const effect of data) {
        next++
        this.effects.push(activeEffect({ ...effect, id: 'effect' + next }))
      }
    },
    async deleteEmbeddedDocuments (type, ids) {
      assert.equal(type, 'ActiveEffect')
      this.effects = this.effects.filter(e => !ids.includes(e.id))
    },
    async dealDamage (amount, options = {}) {
      this.dealt.push({ amount, options })
      return amount
    },
    hasPlayerOwner: owners.some(id => id !== 'keeper'),
    testUserPermission: (user, level) => level === CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER && owners.includes(user.id)
  })
  documents[uuid] = actor
  return actor
}

/**
 * A weapon on the attacker, Burn set or not
 * @param {object} options
 * @param {boolean} options.burn
 * @param {string} options.damage its normal range damage
 * @returns {object}
 */
function weapon ({ burn = true, damage = '1D6+3' } = {}) {
  return {
    type: 'weapon',
    uuid: 'Actor.attacker.Item.pistol',
    actor: { id: 'attacker' },
    effects: [],
    system: {
      properties: { burn },
      range: { normal: { damage } }
    }
  }
}

/**
 * The Burning effect Burn should light, its first burn amount and the card that lit it
 * @param {int} amount
 * @param {string|null} messageId
 * @returns {object}
 */
function burning (amount, messageId) {
  return {
    name: 'EFFECT.StatusBurning',
    img: 'icons/svg/fire.svg',
    statuses: new Set(['burning']),
    burn: { amount, burns: 0, messageId, combatId: null, round: null }
  }
}

/**
 * The actor's effects in the shape burning() gives
 * @param {object} actor
 * @returns {Array}
 */
function fires (actor) {
  return actor.effects.map(e => ({ name: e.name, img: e.img, statuses: e.statuses, burn: e.getFlag('CoC7', 'burn') }))
}

/**
 * Report a Luck card's result to Burn
 * @param {object} actor the actor that rolled
 * @param {string} messageId
 * @param {boolean} isSuccess
 * @param {string} callbackContext
 * @returns {Promise<boolean>}
 */
async function report (actor, messageId, isSuccess, callbackContext = 'burn-4-Actor.target') {
  return await CoC7Burn.checkResult({ actor, callbackContext, isSuccess, messageId })
}

/**
 * Forget the messages created
 */
function reset () {
  created.length = 0
}

/**
 * Burn's Luck roll as the target's attributeCheck is given it: fast-forwarded, with the weapon as its callback, never held for the Keeper to release, and public for an actor a player owns
 * @param {string} callbackContext
 * @param {object} options
 * @param {boolean} options.playerOwned
 * @returns {object}
 */
function burnRoll (callbackContext, { playerOwned = true } = {}) {
  const options = { callbackUuid: 'Actor.attacker.Item.pistol', callbackContext, preventStandby: true }
  if (playerOwned) {
    // The public chat mode, as the stubbed CONFIG.ChatMessage.modes names it
    options.messageMode = 'publicroll' // cspell:disable-line
  }
  return {
    attributeName: 'lck',
    fastForward: true,
    options
  }
}

test('an investigator\'s Burn Luck card is public whatever the Keeper\'s chat mode, an NPC\'s takes the Keeper\'s', async () => {
  reset()
  const investigator = burnable('Actor.investigator')
  const npc = burnable('Actor.npc', ['keeper'])
  await CoC7Burn.requestLuck({ actor: investigator, weapon: weapon(), amount: 4 })
  await CoC7Burn.requestLuck({ actor: npc, weapon: weapon(), amount: 4 })
  assert.equal(investigator.rolled[0].options.messageMode, 'publicroll') // cspell:disable-line
  assert.equal(npc.rolled[0].options.messageMode, undefined)
})

test('a hit by a Burn weapon rolls the target\'s Luck at once, with Burn\'s context at the least the weapon\'s damage can roll, and posts no link', async () => {
  reset()
  const target = burnable()
  await CoC7WeaponHitCoC7({ event: 'hit', attacker: {}, target, weapon: weapon(), damage: 5, isCritical: false })
  // 1D6+3 rolls at least 1+3
  assert.deepEqual(target.rolled, [burnRoll('burn-4-Actor.target')])
  assert.deepEqual(created, [])
})

test('a Burn hit rolls the target\'s Luck, not that of the attacker whose token the Keeper has selected', async (t) => {
  reset()
  const attacker = burnable('Actor.attacker')
  const target = burnable()
  globalThis.canvas = { tokens: { controlled: [{ actor: attacker }] } }
  t.after(() => {
    delete globalThis.canvas
  })
  await CoC7WeaponHitCoC7({ event: 'hit', attacker, target, weapon: weapon(), damage: 5, isCritical: false })
  assert.deepEqual(attacker.rolled, [])
  assert.deepEqual(target.rolled, [burnRoll('burn-4-Actor.target')])
})

test('a hit whose damage armour took whole still rolls for Luck', async () => {
  reset()
  const target = burnable()
  await CoC7WeaponHitCoC7({ event: 'hit', attacker: {}, target, weapon: weapon({ damage: '1D10' }), damage: 0, isCritical: false })
  assert.deepEqual(target.rolled, [burnRoll('burn-1-Actor.target')])
})

test('a hit by a weapon without Burn rolls nothing', async () => {
  reset()
  const target = burnable()
  await CoC7WeaponHitCoC7({ event: 'hit', attacker: {}, target, weapon: weapon({ burn: false }), damage: 5, isCritical: false })
  assert.deepEqual(target.rolled, [])
  assert.deepEqual(created, [])
})

test('the request helper rolls Burn\'s Luck at the amount given, and only with a weapon to call back', async () => {
  reset()
  const wielder = burnable('Actor.wielder')
  assert.equal(await CoC7Burn.requestLuck({ actor: wielder, weapon: weapon(), amount: 2 }), true)
  assert.equal(await CoC7Burn.requestLuck({ actor: wielder, amount: 2 }), false)
  assert.deepEqual(wielder.rolled, [burnRoll('burn-2-Actor.wielder')])
  assert.deepEqual(created, [])
})

test('a user who does not own the target, such as a player shooting the Keeper\'s NPC, has the Keeper roll its Luck', async (t) => {
  reset()
  const requested = []
  t.mock.method(CoC7SystemSocket, 'requestKeeperAction', (data) => {
    requested.push(data)
    return true
  })
  game.user = { id: 'player', isGM: false }
  t.after(() => {
    game.user = { id: 'keeper', isGM: true }
  })
  const target = burnable('Actor.npc', ['keeper'])
  await CoC7WeaponHitCoC7({ event: 'hit', attacker: {}, target, weapon: weapon(), damage: 5, isCritical: false })
  assert.deepEqual(requested, [{ type: 'burnLuck', actorUuid: 'Actor.npc', weaponUuid: 'Actor.attacker.Item.pistol', amount: 4 }])
  assert.deepEqual(target.rolled, [])
  assert.deepEqual(created, [])
})

test('with no Keeper connected to roll it, the request helper reports no roll made', async (t) => {
  reset()
  t.mock.method(CoC7SystemSocket, 'requestKeeperAction', () => false)
  game.user = { id: 'player', isGM: false }
  t.after(() => {
    game.user = { id: 'keeper', isGM: true }
  })
  const target = burnable('Actor.npc', ['keeper'])
  assert.equal(await CoC7Burn.requestLuck({ actor: target, weapon: weapon(), amount: 4 }), false)
  assert.deepEqual(target.rolled, [])
})

test('the Keeper\'s client rolls the Luck a player\'s client asked it for', async () => {
  reset()
  const target = burnable('Actor.npc', ['keeper'])
  documents['Actor.attacker.Item.pistol'] = weapon()
  await CoC7SystemSocket.callSocket({ type: 'burnLuck', listener: 'keeper', actorUuid: 'Actor.npc', weaponUuid: 'Actor.attacker.Item.pistol', amount: 4 })
  assert.deepEqual(target.rolled, [burnRoll('burn-4-Actor.npc', { playerOwned: false })])
})

test('Burn\'s context carries no comma or colon, which a check link\'s options would split on', () => {
  const context = CoC7Burn.context(burnable('Scene.scene.Token.token.Actor.target'), 12)
  assert.equal(context, 'burn-12-Scene.scene.Token.token.Actor.target')
  assert.deepEqual(CoC7Burn.parseContext(context), { amount: 12, actorUuid: 'Scene.scene.Token.token.Actor.target' })
})

test('a failed Luck on the target\'s own card lights Burning at the request\'s amount', async () => {
  const target = burnable()
  assert.equal(await report(target, 'card1', false), true)
  assert.deepEqual(fires(target), [burning(4, 'card1')])
})

test('a roll made for another actor than the one the context names does nothing', async () => {
  const target = burnable()
  const other = burnable('Actor.other')
  await report(other, 'card1', false)
  assert.deepEqual(fires(other), [])
  assert.deepEqual(fires(target), [])
  assert.equal(other.getFlag('CoC7', 'burnResults'), undefined)
})

test('a check whose context is not Burn\'s is left to the weapon\'s scripts', async () => {
  const target = burnable()
  assert.equal(await report(target, 'card1', false, 'Actor.target'), false)
  assert.deepEqual(fires(target), [])
  assert.equal(target.getFlag('CoC7', 'burnResults'), undefined)
})

test('the same failure reported again lights no second fire', async () => {
  const target = burnable()
  await report(target, 'card1', false)
  await report(target, 'card1', false)
  assert.deepEqual(fires(target), [burning(4, 'card1')])
})

test('a second failed card on a burning target lights no second fire', async () => {
  const target = burnable()
  await report(target, 'card1', false)
  await report(target, 'card2', false)
  assert.deepEqual(fires(target), [burning(4, 'card1')])
})

test('a target already burning by another effect, such as a world script\'s, gets no fire from Burn', async () => {
  const target = burnable()
  target.effects.push(activeEffect({ id: 'world', name: 'Burning', statuses: ['burning'], flags: { world: { flamePistolBurn: { amount: 4 } } } }))
  await report(target, 'card1', false)
  assert.deepEqual(target.effects.map(e => e.id), ['world'])
})

test('a disabled burning effect does not count as burning', async () => {
  const target = burnable()
  target.effects.push(activeEffect({ id: 'template', name: 'Burning', statuses: ['burning'], disabled: true }))
  await report(target, 'card1', false)
  assert.deepEqual(target.effects.map(e => e.id), ['template', 'effect1'])
})

test('a failure turned into a success puts out the fire that card lit', async () => {
  const target = burnable()
  await report(target, 'card1', false)
  await report(target, 'card1', true)
  assert.deepEqual(fires(target), [])
})

test('a success puts out its own card\'s fire, and another card standing at failure then lights its own', async () => {
  const target = burnable()
  await report(target, 'card1', false)
  await report(target, 'card2', false, 'burn-2-Actor.target')
  await report(target, 'card1', true)
  assert.deepEqual(fires(target), [burning(2, 'card2')])
})

test('a success on a card that lit nothing leaves the fire burning', async () => {
  const target = burnable()
  await report(target, 'card1', false)
  await report(target, 'card2', false)
  await report(target, 'card2', true)
  assert.deepEqual(fires(target), [burning(4, 'card1')])
})

test('a failure recorded before a fire was put out by hand is never relit by another card\'s success', async () => {
  const target = burnable()
  await report(target, 'card1', false)
  await target.deleteEmbeddedDocuments('ActiveEffect', target.effects.map(e => e.id))
  await report(target, 'card2', false, 'burn-2-Actor.target')
  await report(target, 'card2', true, 'burn-2-Actor.target')
  assert.deepEqual(fires(target), [])
})

test('the fire passes from card to card while failures it covered stand', async () => {
  const target = burnable()
  await report(target, 'card1', false)
  await report(target, 'card2', false, 'burn-2-Actor.target')
  await report(target, 'card3', false, 'burn-3-Actor.target')
  await report(target, 'card1', true)
  assert.deepEqual(fires(target), [burning(2, 'card2')])
  await report(target, 'card2', true, 'burn-2-Actor.target')
  assert.deepEqual(fires(target), [burning(3, 'card3')])
  await report(target, 'card3', true, 'burn-3-Actor.target')
  assert.deepEqual(fires(target), [])
})

test('two reports of the same failed card handled together light one fire', async () => {
  const target = burnable()
  await Promise.all([report(target, 'card1', false), report(target, 'card1', false)])
  assert.deepEqual(fires(target), [burning(4, 'card1')])
})

test('a failure and its success reported together leave the fire out', async () => {
  const target = burnable()
  await Promise.all([report(target, 'card1', false), report(target, 'card1', true)])
  assert.deepEqual(fires(target), [])
})

test('a fire removed by hand is never relit by its card reported again', async () => {
  const target = burnable()
  await report(target, 'card1', false)
  await target.deleteEmbeddedDocuments('ActiveEffect', target.effects.map(e => e.id))
  await report(target, 'card1', false)
  assert.deepEqual(fires(target), [])
})

test('on Foundry 14, whose token draws an effect with no duration only where it says always, Burning is lit to show on the token always', async () => {
  // Foundry 14's CONST.ACTIVE_EFFECT_SHOW_ICON; Foundry 13 has none, and draws any effect with a status
  CONST.ACTIVE_EFFECT_SHOW_ICON = { NEVER: 0, CONDITIONAL: 1, ALWAYS: 2 }
  try {
    const target = burnable()
    await CoC7Burn.light(target, 4)
    assert.equal(target.effects[0].showIcon, 2)
  } finally {
    CONST.ACTIVE_EFFECT_SHOW_ICON = undefined
  }
})

test('game.CoC7\'s light helper sets an actor alight at the amount given, once', async () => {
  const target = burnable()
  assert.equal(await CoC7Burn.light(target, 3), true)
  assert.equal(await CoC7Burn.light(target, 3), false)
  assert.deepEqual(fires(target), [burning(3, null)])
})

/**
 * A weapon model on a Burn weapon the current user owns, with one effect whose script Effect Macro calls from outside
 * @param {Array} order where each step is noted
 * @returns {CoC7ModelsItemWeaponSystem}
 */
function ownedWeaponSystem (order) {
  globalThis.effectmacro = {
    utils: {
      callMacro: async (effect, type, context) => {
        order.push('script ' + context.event)
      },
      hasMacro: () => true
    }
  }
  const system = new CoC7ModelsItemWeaponSystem()
  system.parent = {
    effects: [{ name: 'On hit', active: true }],
    testUserPermission: () => true
  }
  return system
}

test('a weapon passes Burn\'s Luck result to Burn before its own scripts, which still get it', async () => {
  const order = []
  const target = burnable()
  const createEmbeddedDocuments = target.createEmbeddedDocuments
  target.createEmbeddedDocuments = async function (type, data) {
    order.push('lit')
    return await createEmbeddedDocuments.call(this, type, data)
  }
  await ownedWeaponSystem(order).updateRoll({
    actor: Promise.resolve(target),
    callbackContext: 'burn-4-Actor.target',
    isRolled: true,
    isSuccess: false,
    message: { id: 'card1' },
    successLevel: 0
  })
  assert.deepEqual(order, ['lit', 'script check result'])
  assert.deepEqual(fires(target), [burning(4, 'card1')])
})

/**
 * A combat whose combatant is the actor
 * @param {object} actor
 * @param {string} id
 * @returns {object} { combat, combatant }
 */
function combatWith (actor, id = 'combat1') {
  const combat = new CoC7ModelsCombatDocumentClass()
  combat.id = id
  return { combat, combatant: { actor } }
}

/**
 * A burning target, lit at the amount
 * @param {int} amount
 * @returns {Promise<object>}
 */
async function burningTarget (amount = 4) {
  const target = burnable()
  await CoC7Burn.light(target, amount)
  return target
}

test('at each of its turn starts a burning actor takes the first burn, then double each round, armour ignored', async () => {
  const target = await burningTarget(4)
  const { combat, combatant } = combatWith(target)
  for (const round of [1, 2, 3]) {
    await combat._onStartTurn(combatant, { round, turn: 0, skipped: false })
  }
  // 4, then 4 doubled, then doubled again
  assert.deepEqual(target.dealt, [
    { amount: 4, options: { ignoreArmor: true, taken: true } },
    { amount: 8, options: { ignoreArmor: true, taken: true } },
    { amount: 16, options: { ignoreArmor: true, taken: true } }
  ])
})

test('a turn started again in the same round, by a step back and forward or a change of order, burns no second time', async () => {
  const target = await burningTarget(1)
  const { combat, combatant } = combatWith(target)
  await combat._onStartTurn(combatant, { round: 1, turn: 2, skipped: false })
  await combat._onStartTurn(combatant, { round: 1, turn: 2, skipped: false })
  await combat._onStartTurn(combatant, { round: 1, turn: 1, skipped: false })
  assert.deepEqual(target.dealt.map(d => d.amount), [1])
  await combat._onStartTurn(combatant, { round: 2, turn: 1, skipped: false })
  assert.deepEqual(target.dealt.map(d => d.amount), [1, 2])
})

test('a turn core skips, as on Next Round, still burns once that round', async () => {
  const target = await burningTarget(1)
  const { combat, combatant } = combatWith(target)
  await combat._onStartTurn(combatant, { round: 1, turn: 1, skipped: true })
  await combat._onStartTurn(combatant, { round: 1, turn: 1, skipped: true })
  assert.deepEqual(target.dealt.map(d => d.amount), [1])
})

test('a new combat burns from its first round, the doubling carried on', async () => {
  const target = await burningTarget(1)
  const first = combatWith(target, 'combat1')
  await first.combat._onStartTurn(first.combatant, { round: 3, turn: 0, skipped: false })
  const second = combatWith(target, 'combat2')
  await second.combat._onStartTurn(second.combatant, { round: 1, turn: 0, skipped: false })
  assert.deepEqual(target.dealt.map(d => d.amount), [1, 2])
})

test('an effect that is disabled, lacks the burning status or is not Burn\'s does not burn at turn start', async () => {
  const target = burnable()
  const state = { amount: 4, burns: 0, messageId: null, combatId: null, round: null }
  target.effects.push(
    activeEffect({ id: 'off', statuses: ['burning'], disabled: true, flags: { CoC7: { burn: state } } }),
    activeEffect({ id: 'noStatus', flags: { CoC7: { burn: state } } }),
    activeEffect({ id: 'world', statuses: ['burning'], flags: { world: { flamePistolBurn: state } } })
  )
  const { combat, combatant } = combatWith(target)
  await combat._onStartTurn(combatant, { round: 1, turn: 0, skipped: false })
  assert.deepEqual(target.dealt, [])
})

test('a combatant with no actor is passed over', async () => {
  const { combat } = combatWith(undefined)
  await combat._onStartTurn({ actor: null }, { round: 1, turn: 0, skipped: false })
})
