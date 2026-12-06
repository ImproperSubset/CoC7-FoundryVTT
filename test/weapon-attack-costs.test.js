import { documents, settings } from './foundry-stubs.js'
// The spell cost picker a prepared weapon reads, set up before the combat cards set up their chat messages
import { changes, investigator, setRolls, TestDialog, TestRoll } from './actor-costs.js'
import { savedMeleeMessage, savedRangedMessage } from './combat-cards.js'
import { weaponWithEffects } from './weapon-effects.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7ChatCombatMelee from '../coc7/apps/chat-combat-melee.js'
import CoC7ChatCombatRanged from '../coc7/apps/chat-combat-ranged.js'
import CoC7DicePool from '../coc7/apps/dice-pool.js'

settings.messageMode = 'publicroll' // cspell:disable-line
settings.pulpRuleProne = false
settings.xpEnabled = false
game.user = { id: 'user', isGM: false }
game.modules = { get: () => undefined }

const EMPTY_COSTS = { str: '', con: '', siz: '', dex: '', app: '', int: '', pow: '', edu: '', hp: '', mp: '', lck: '', san: '' }
const MP_SPENT_1 = { isPush: false, losses: [{ name: 'hint.mp', value: '-1 CoC7.Points' }], dice: [] }

/**
 * Is the value an object Foundry's merge walks into
 * @param {*} value
 * @returns {boolean}
 */
function isObject (value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Merge an object of dotted keys into the original as Foundry's mergeObject does: a key the original has as its own property is merged into, any other is inserted by assignment
 * @param {object} original
 * @param {object} other
 * @returns {object}
 */
function mergeObject (original, other) {
  const expanded = {}
  for (const [key, value] of Object.entries(other)) {
    const keys = key.split('.')
    const last = keys.pop()
    keys.reduce((c, k) => (c[k] ??= {}), expanded)[last] = value
  }
  for (const [key, value] of Object.entries(expanded)) {
    if (Object.hasOwn(original, key) && isObject(original[key]) && isObject(value)) {
      mergeObject(original[key], value)
    } else {
      original[key] = (isObject(value) ? mergeObject({}, value) : value)
    }
  }
  return original
}

/**
 * Apply an Override or Add change to a key with no schema field as Foundry 13 and 14 do: the value cast by the type of the current value, Add then adding it to the current value, which appends to text, and the result merged into the target
 * @param {object} target
 * @param {object} change
 * @returns {object}
 */
function applyChange (target, change) {
  const add = (change.mode === 2 || change.type === 'add')
  if (!add && change.mode !== 5 && change.type !== 'override') {
    throw new Error('Test stub applies only Override and Add changes')
  }
  const current = change.key.split('.').reduce((c, k) => c?.[k], target) ?? null
  const delta = (typeof current === 'string' ? String(change.value) : change.value)
  const changed = { [change.key]: (add && current !== null ? current + delta : delta) }
  mergeObject(target, changed)
  return changed
}

// Foundry 13 applies a change through the effect, Foundry 14 through the class
ActiveEffect.prototype.apply = function (target, change) {
  return applyChange(target, change)
}
ActiveEffect.prototype.shouldApplyChange = function (change, { phase }) {
  return change.phase === phase
}
ActiveEffect.applyChange = applyChange

/**
 * A weapon whose own effect overrides its attack costs
 * @param {object} options
 * @param {boolean} options.rngd
 * @param {object} options.costs values keyed by spell cost picker value, no effect where empty
 * @param {boolean} options.disabled the effect's enable toggle is off
 * @param {boolean} options.add the effect's changes Add rather than Override
 * @param {integer} options.copies how many such effects the weapon carries
 * @param {object} options.system data the card reads that replaces the defaults
 * @returns {Document}
 */
function costlyWeapon ({ rngd = true, costs = { mp: '1' }, disabled = false, add = false, copies = 1, system = {} } = {}) {
  const effects = []
  if (Object.keys(costs).length > 0) {
    for (let copy = 0; copy < copies; copy++) {
      effects.push({
        name: 'Draws on the wielder',
        changes: Object.entries(costs).map(([key, value]) => ({ key: 'system.attackCost.' + key, mode: (add ? 2 : 5), type: (add ? 'add' : 'override'), value })),
        disabled
      })
    }
  }
  const item = weaponWithEffects({
    rngd,
    effects,
    system: {
      skillMain: { name: 'Firearms (Handgun)', system: { value: 50 } },
      skillAlternative: { name: 'Firearms (SMG)', system: { value: 40 } },
      usesPerRound: { normal: '1', max: '3', burst: '3' },
      ...system
    }
  })
  documents[item.uuid] = item
  return item
}

/**
 * An attacker with the skill a melee card rolls, which costs are spent from
 * @param {object} options investigator options
 * @param {string} uuid
 * @returns {object}
 */
function attacker (options = {}, uuid = 'Actor.attacker') {
  const skill = { id: 'skill', name: 'Fighting (Brawl)', system: { value: 50 } }
  const actor = investigator({ ...options, items: Object.assign([skill], { get: id => (id === 'skill' ? skill : undefined) }) })
  actor.uuid = uuid
  actor.getRollData = () => ({})
  documents[uuid] = actor
  return actor
}

/**
 * Count the d100s rolled, without rolling dice, and the ammunition the weapon shoots
 * @param {object} t
 * @param {Document} item
 * @returns {object}
 */
function countRolls (t, item) {
  return {
    d100s: t.mock.method(CoC7DicePool.prototype, 'roll', async () => {}),
    ammunition: t.mock.method(item.system, 'shootAmmunition', async () => true)
  }
}

/**
 * A ranged shot as the card keeps it before it is rolled
 * @param {integer} bulletsShot
 * @returns {object}
 */
function savedShot (bulletsShot = 1) {
  return {
    actorName: 'Target',
    bulletsShot,
    damage: '1D10',
    dicePool: CoC7DicePool.newPool({ threshold: 50 }).toObject(),
    extremeRange: false,
    skillName: 'Firearms (Handgun)',
    targetUuid: 'Actor.target',
    transitBullets: 0
  }
}

/**
 * Click a card's roll, returning the card it saved, or undefined when it saved none
 * @param {object} t
 * @param {Function} card CoC7ChatCombatMelee or CoC7ChatCombatRanged
 * @param {object} message
 * @param {object} dataset the clicked control's data
 * @param {integer} clicks clicks made at once, before the first has finished
 * @returns {Promise<object|undefined>}
 */
async function clickRoll (t, card, message, dataset, clicks = 1) {
  t.mock.method(card.prototype, 'getTemplateData', async () => ({
    targets: [{ active: true, damage: '1D10', difficulty: 1, extremeRange: false, finalPoolModifier: 0, name: 'Target', uuid: 'Actor.target' }]
  }))
  let updated
  t.mock.method(card.prototype, 'updateMessage', function () {
    updated = this
  })
  await Promise.all(Array.from({ length: clicks }, () => card._onClickEvent({ currentTarget: { dataset }, target: { dataset } }, message)))
  return updated
}

/**
 * Click a ranged card's roll, returning the card it saved, or undefined when it saved none
 * @param {object} t
 * @param {object} load saved values of the ranged card
 * @param {integer} clicks clicks made at once, before the first has finished
 * @returns {Promise<object|undefined>}
 */
async function rollRanged (t, load = {}, clicks = 1) {
  return await clickRoll(t, CoC7ChatCombatRanged, savedRangedMessage(load), { action: 'range-initiator-roll' }, clicks)
}

/**
 * What the saved card spent
 * @param {object} card
 * @returns {Promise<Array>}
 */
async function costsSpent (card) {
  return (await card.getChatData()).flags.CoC7.load.costsSpent
}

/**
 * Assert the roll spent nothing from the actor, rolled its one d100 and saved no spend on the card
 * @param {object} actor
 * @param {object} rolls countRolls of the test
 * @param {object} card the card the roll saved
 */
async function assertRolledFree (actor, rolls, card) {
  assert.deepEqual(changes(actor), { update: [], setSan: [], dealDamage: [] })
  assert.equal(rolls.d100s.mock.callCount(), 1)
  assert.deepEqual(await costsSpent(card), [])
}

for (const generation of [13, 14]) {
  /**
   * Run a test on this Foundry generation, with the rolls and Hit Points answer set
   * @param {string} name
   * @param {Function} fn
   * @returns {Promise}
   */
  const on = (name, fn) => test('Foundry ' + generation + ': ' + name, async (t) => {
    game.release.generation = generation
    setRolls({ 1: 1, '1D6': 4 })
    await fn(t)
  })

  on('an effect of 1 on MP sets the text 1 and leaves the other costs empty', () => {
    assert.deepEqual({ ...costlyWeapon().system.attackCost }, { ...EMPTY_COSTS, mp: '1' })
  })

  on('an effect of 1D6 keeps the text 1D6', () => {
    assert.equal(costlyWeapon({ costs: { mp: '1D6' } }).system.attackCost.mp, '1D6')
  })

  on('a disabled effect leaves every cost empty', () => {
    assert.deepEqual({ ...costlyWeapon({ disabled: true }).system.attackCost }, EMPTY_COSTS)
  })

  on('a single shot spends 1 MP before its d100', async (t) => {
    const actor = attacker({ mp: 10 })
    const rolls = countRolls(t, costlyWeapon())
    const card = await rollRanged(t)
    // 10 MP less 1
    assert.deepEqual(changes(actor), { update: [{ 'system.attribs.mp.value': 9 }], setSan: [], dealDamage: [] })
    assert.equal(rolls.d100s.mock.callCount(), 1)
    assert.deepEqual(await costsSpent(card), [MP_SPENT_1])
  })

  on('two shots spend 1 MP each', async (t) => {
    const actor = attacker({ mp: 10 })
    const rolls = countRolls(t, costlyWeapon())
    const card = await rollRanged(t, { multipleShots: true, singleShot: false, shots: [savedShot(), savedShot()], totalBulletsFired: 2 })
    // 10 MP less 1, then 9 less 1
    assert.deepEqual(changes(actor).update, [{ 'system.attribs.mp.value': 9 }, { 'system.attribs.mp.value': 8 }])
    assert.equal(rolls.d100s.mock.callCount(), 2)
    assert.deepEqual(await costsSpent(card), [MP_SPENT_1, MP_SPENT_1])
  })

  on('a burst of 3 bullets spends 1 MP', async (t) => {
    const actor = attacker({ mp: 10 })
    const rolls = countRolls(t, costlyWeapon())
    await rollRanged(t, { burst: true })
    assert.deepEqual(changes(actor).update, [{ 'system.attribs.mp.value': 9 }])
    assert.deepEqual(rolls.ammunition.mock.calls.map(call => call.arguments[0]), [3])
  })

  on('a full-auto volley of 3 bullets spends 1 MP', async (t) => {
    const actor = attacker({ mp: 10 })
    const rolls = countRolls(t, costlyWeapon())
    await rollRanged(t, { fullAuto: true, singleShot: false, shots: [savedShot(3)], totalBulletsFired: 3 })
    assert.deepEqual(changes(actor).update, [{ 'system.attribs.mp.value': 9 }])
    assert.equal(rolls.d100s.mock.callCount(), 1)
  })

  on('a 1D6 cost is rolled and spent', async (t) => {
    const actor = attacker({ mp: 10 })
    countRolls(t, costlyWeapon({ costs: { mp: '1D6' } }))
    const card = await rollRanged(t)
    // 10 MP less the 4 rolled
    assert.deepEqual(changes(actor).update, [{ 'system.attribs.mp.value': 6 }])
    assert.deepEqual(await costsSpent(card), [{ isPush: false, losses: [{ name: 'hint.mp', value: '-4 CoC7.Points' }], dice: ['<roll>hint.mp: 1D6 = 4</roll>'] }])
  })

  on('a disabled effect spends nothing and the d100 is rolled', async (t) => {
    const actor = attacker({ mp: 10 })
    const rolls = countRolls(t, costlyWeapon({ disabled: true }))
    const card = await rollRanged(t)
    await assertRolledFree(actor, rolls, card)
  })

  on('a weapon with no effect spends nothing and the d100 is rolled', async (t) => {
    const actor = attacker({ mp: 10 })
    const rolls = countRolls(t, costlyWeapon({ costs: {} }))
    await rollRanged(t)
    assert.deepEqual(changes(actor), { update: [], setSan: [], dealDamage: [] })
    assert.deepEqual(TestRoll.formulas, [])
    assert.equal(rolls.d100s.mock.callCount(), 1)
  })

  on('cancelling the Hit Points offer rolls no d100, shoots no ammunition and leaves the card', async (t) => {
    setRolls({ 1: 1 }, 'cancel')
    const actor = attacker({ mp: 0 })
    const rolls = countRolls(t, costlyWeapon())
    assert.equal(await rollRanged(t), undefined)
    assert.equal(TestDialog.shown.length, 1)
    assert.deepEqual(changes(actor), { update: [], setSan: [], dealDamage: [] })
    assert.equal(rolls.d100s.mock.callCount(), 0)
    assert.equal(rolls.ammunition.mock.callCount(), 0)
  })

  on('cancelling the Hit Points offer at the second shot keeps the first and stops there', async (t) => {
    setRolls({ 1: 1 }, 'cancel')
    const actor = attacker({ mp: 1 })
    const rolls = countRolls(t, costlyWeapon())
    const card = await rollRanged(t, { multipleShots: true, singleShot: false, shots: [savedShot(), savedShot()], totalBulletsFired: 2 })
    // 1 MP less 1, then the second shot's 1 MP is short and its HP offer is cancelled
    assert.deepEqual(changes(actor).update, [{ 'system.attribs.mp.value': 0 }])
    assert.equal(rolls.d100s.mock.callCount(), 1)
    assert.equal(rolls.ammunition.mock.callCount(), 1)
    assert.deepEqual(await costsSpent(card), [MP_SPENT_1])
  })

  on('a user who cannot change the attacker rolls nothing and is told why', async (t) => {
    const actor = attacker({ mp: 10, canUpdate: false })
    const rolls = countRolls(t, costlyWeapon())
    const warned = t.mock.method(ui.notifications, 'warn')
    assert.equal(await rollRanged(t), undefined)
    assert.deepEqual(TestRoll.formulas, [])
    assert.deepEqual(changes(actor), { update: [], setSan: [], dealDamage: [] })
    assert.equal(rolls.d100s.mock.callCount(), 0)
    assert.deepEqual(warned.mock.calls.map(call => call.arguments[0]), ['CoC7.Weapon.AttackCostOwnerMustRoll'])
  })

  on('a cost that cannot be rolled spends nothing, rolls no d100 and is told', async (t) => {
    const actor = attacker({ mp: 10 })
    const rolls = countRolls(t, costlyWeapon({ costs: { mp: 'abc', san: '1' } }))
    const warned = t.mock.method(ui.notifications, 'warn')
    assert.equal(await rollRanged(t), undefined)
    assert.deepEqual(changes(actor), { update: [], setSan: [], dealDamage: [] })
    assert.equal(rolls.d100s.mock.callCount(), 0)
    assert.deepEqual(warned.mock.calls.map(call => call.arguments[0]), ['CoC7.CostUnrollable'])
  })

  on('a weapon\'s costs are rolled with the attacker\'s roll data', async (t) => {
    const actor = attacker({ mp: 10 })
    actor.getRollData = () => ({ pow: 50 })
    countRolls(t, costlyWeapon())
    await rollRanged(t)
    assert.deepEqual(TestRoll.rollData, [{ pow: 50 }])
  })

  on('two Add effects of 1 on an attack cost set nothing, as only Override sets one', () => {
    assert.deepEqual({ ...costlyWeapon({ add: true, copies: 2 }).system.attackCost }, EMPTY_COSTS)
  })

  on('a second click on a ranged roll before the first has finished spends and rolls once', async (t) => {
    const actor = attacker({ mp: 10 })
    const rolls = countRolls(t, costlyWeapon())
    await rollRanged(t, {}, 2)
    assert.deepEqual(changes(actor).update, [{ 'system.attribs.mp.value': 9 }])
    assert.equal(rolls.d100s.mock.callCount(), 1)
    assert.equal(rolls.ammunition.mock.callCount(), 1)
  })

  on('a second click on a melee attack before the first has finished spends and rolls once', async (t) => {
    const actor = attacker({ mp: 10 })
    attacker({}, 'Actor.target')
    const rolls = countRolls(t, costlyWeapon({ rngd: false }))
    await clickRoll(t, CoC7ChatCombatMelee, savedMeleeMessage({ finalPoolModifier: 0, itemUuid: 'Item.weapon' }), { action: 'attackerRoll', skill: 'skill' }, 2)
    assert.deepEqual(changes(actor).update, [{ 'system.attribs.mp.value': 9 }])
    assert.equal(rolls.d100s.mock.callCount(), 1)
  })

  on('a melee attack spends 1 MP before its d100', async (t) => {
    const actor = attacker({ mp: 10 })
    attacker({}, 'Actor.target')
    const rolls = countRolls(t, costlyWeapon({ rngd: false }))
    const card = await clickRoll(t, CoC7ChatCombatMelee, savedMeleeMessage({ finalPoolModifier: 0, itemUuid: 'Item.weapon' }), { action: 'attackerRoll', skill: 'skill' })
    assert.deepEqual(changes(actor).update, [{ 'system.attribs.mp.value': 9 }])
    assert.equal(rolls.d100s.mock.callCount(), 1)
    assert.deepEqual(await costsSpent(card), [MP_SPENT_1])
  })

  on('cancelling the Hit Points offer on a melee attack rolls no d100 and leaves the card', async (t) => {
    setRolls({ 1: 1 }, 'cancel')
    const actor = attacker({ mp: 0 })
    attacker({}, 'Actor.target')
    const rolls = countRolls(t, costlyWeapon({ rngd: false }))
    assert.equal(await clickRoll(t, CoC7ChatCombatMelee, savedMeleeMessage({ finalPoolModifier: 0, itemUuid: 'Item.weapon' }), { action: 'attackerRoll', skill: 'skill' }), undefined)
    assert.deepEqual(changes(actor), { update: [], setSan: [], dealDamage: [] })
    assert.equal(rolls.d100s.mock.callCount(), 0)
  })

  on('a defender fighting back with the weapon spends nothing', async (t) => {
    attacker({}, 'Actor.attacker')
    const defender = attacker({ mp: 10 }, 'Actor.target')
    const rolls = countRolls(t, costlyWeapon({ rngd: false }))
    const card = await clickRoll(t, CoC7ChatCombatMelee, savedMeleeMessage({ finalPoolModifier: 0, itemUuid: 'Item.weapon', participant: 1 }), { action: 'targetRoll', skillId: 'skill' })
    await assertRolledFree(defender, rolls, card)
  })

  on('a ranged card saved before attack costs loads with nothing spent', async (t) => {
    attacker()
    costlyWeapon()
    t.mock.method(CoC7ChatCombatRanged.prototype, 'getTemplateData', async () => ({}))
    assert.deepEqual(await costsSpent(await CoC7ChatCombatRanged.loadFromMessage(savedRangedMessage())), [])
  })

  on('a melee card saved before attack costs loads with nothing spent', async (t) => {
    attacker()
    attacker({}, 'Actor.target')
    costlyWeapon({ rngd: false })
    t.mock.method(CoC7ChatCombatMelee.prototype, 'getTemplateData', async () => ({}))
    assert.deepEqual(await costsSpent(await CoC7ChatCombatMelee.loadFromMessage(savedMeleeMessage({ finalPoolModifier: 0, itemUuid: 'Item.weapon' }))), [])
  })
}
