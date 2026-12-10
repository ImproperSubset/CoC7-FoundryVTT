import { settings } from './foundry-stubs.js'
// The spell cost picker a prepared weapon reads, set up before the combat cards set up their chat messages
import { changes, EMPTY_COSTS, setRolls, TestDialog, TestRoll } from './actor-costs.js'
import { attacker, clickRoll, costlyWeapon, countRolls, rollRanged, savedShot } from './attack-rolls.js'
import { savedMeleeMessage, savedRangedMessage } from './combat-cards.js'
import { skillWithEffects } from './item-effects.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7ChatCombatMelee from '../coc7/apps/chat-combat-melee.js'
import CoC7ChatCombatRanged from '../coc7/apps/chat-combat-ranged.js'

settings.messageMode = 'publicroll' // cspell:disable-line
settings.pulpRuleProne = false
settings.xpEnabled = false
game.user = { id: 'user', isGM: false }
game.modules = { get: () => undefined }

const MP_SPENT_1 = { isPush: false, losses: [{ name: 'hint.mp', value: '-1 CoC7.Points' }], dice: [] }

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
  assert.deepEqual(changes(actor), { update: [], loseSanity: [], dealDamage: [] })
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
    assert.deepEqual(changes(actor), { update: [{ 'system.attribs.mp.value': 9 }], loseSanity: [], dealDamage: [] })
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
    assert.deepEqual(changes(actor), { update: [], loseSanity: [], dealDamage: [] })
    assert.deepEqual(TestRoll.formulas, [])
    assert.equal(rolls.d100s.mock.callCount(), 1)
  })

  on('cancelling the Hit Points offer rolls no d100, shoots no ammunition and leaves the card', async (t) => {
    setRolls({ 1: 1 }, 'cancel')
    const actor = attacker({ mp: 0 })
    const rolls = countRolls(t, costlyWeapon())
    assert.equal(await rollRanged(t), undefined)
    assert.equal(TestDialog.shown.length, 1)
    assert.deepEqual(changes(actor), { update: [], loseSanity: [], dealDamage: [] })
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
    assert.deepEqual(changes(actor), { update: [], loseSanity: [], dealDamage: [] })
    assert.equal(rolls.d100s.mock.callCount(), 0)
    assert.deepEqual(warned.mock.calls.map(call => call.arguments[0]), ['CoC7.Weapon.AttackCostOwnerMustRoll'])
  })

  on('a cost that cannot be rolled spends nothing, rolls no d100 and is told', async (t) => {
    const actor = attacker({ mp: 10 })
    const rolls = countRolls(t, costlyWeapon({ costs: { mp: 'abc', san: '1' } }))
    const warned = t.mock.method(ui.notifications, 'warn')
    assert.equal(await rollRanged(t), undefined)
    assert.deepEqual(changes(actor), { update: [], loseSanity: [], dealDamage: [] })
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

  on('a melee attack spends nothing of its skill\'s own cost', async (t) => {
    const skill = skillWithEffects({ cocid: 'i.skill.fighting-brawl', name: 'Fighting (Brawl)', effects: [{ name: 'Draws on the fighter', changes: [{ key: 'system.skillCost.mp', mode: 5, type: 'override', value: '1D6' }] }], system: { value: 50 } })
    skill.id = 'skill'
    const actor = attacker({ mp: 10 }, 'Actor.attacker', skill)
    attacker({}, 'Actor.target')
    const rolls = countRolls(t, costlyWeapon({ rngd: false, costs: {} }))
    const card = await clickRoll(t, CoC7ChatCombatMelee, savedMeleeMessage({ finalPoolModifier: 0, itemUuid: 'Item.weapon' }), { action: 'attackerRoll', skill: 'skill' })
    await assertRolledFree(actor, rolls, card)
  })

  on('cancelling the Hit Points offer on a melee attack rolls no d100 and leaves the card', async (t) => {
    setRolls({ 1: 1 }, 'cancel')
    const actor = attacker({ mp: 0 })
    attacker({}, 'Actor.target')
    const rolls = countRolls(t, costlyWeapon({ rngd: false }))
    assert.equal(await clickRoll(t, CoC7ChatCombatMelee, savedMeleeMessage({ finalPoolModifier: 0, itemUuid: 'Item.weapon' }), { action: 'attackerRoll', skill: 'skill' }), undefined)
    assert.deepEqual(changes(actor), { update: [], loseSanity: [], dealDamage: [] })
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
