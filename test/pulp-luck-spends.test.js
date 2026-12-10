import { documents, settings } from './foundry-stubs.js'
import { savedRangedMessage } from './combat-cards.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7ChatCombatRanged from '../coc7/apps/chat-combat-ranged.js'
import CoC7ChatDamage from '../coc7/apps/chat-damage.js'
import CoC7ConCheck from '../coc7/apps/con-check.js'
import CoC7PulpLuckSpends from '../coc7/apps/pulp-luck-spends.js'
import CoC7SystemSocket from '../coc7/apps/system-socket.js'
import CoC7WeaponEffectScripts from '../coc7/apps/weapon-effect-scripts.js'
import { healDice, healRoll, held, investigator, pulpLuckSpends } from './wounded.js'

// Pulp Cthulhu v1.7 pp. 60-61, Spending Luck: Avoiding Unconsciousness, "Cost: 1 Luck point, doubles each round thereafter"; It's Only a Scratch!, "Cost: 20 Luck", "1D6 hit points recovery", which "may not exceed the hero's maximum" and "may bring a hero back from the brink of death"; Avoiding Certain Death, "Cost: all Luck points, 30 points minimum", "regains 1D6+1 hit points" (diary decision 2026-12-09: Pulp Luck spends offered on the cards)
// The heroes are Harvey of wounded.js, 15 maximum hit points and 50 Luck, under Pulp's Ignore Major Wounds: Pulp Cthulhu p. 66, equal to or more than the maximum kills, and half or more to zero leaves the hero dying and unconscious
settings.displayActorOnCard = false
settings.pulpRuleIgnoreMajorWounds = true
const warnings = []
globalThis.ui = { notifications: { warn: key => warnings.push(key), error: key => warnings.push(key) } }
game.combats = []
game.combat = null
game.user = { id: 'keeper', isGM: true }
game.users = []
const emitted = []
game.socket = { emit: (name, data) => emitted.push(data) }
const messages = {}
game.messages = { get: id => messages[id] }
globalThis.Roll = class {
  /**
   * A heal's roll
   * @param {string} formula
   */
  constructor (formula) {
    this.formula = formula
  }

  /**
   * Roll the heal, its die fixed by the test
   * @returns {object}
   */
  async roll () {
    return healRoll(this.formula)
  }
}
globalThis.ChatMessage = { getSpeaker: () => ({}) }
// Foundry's gives what the second object changes of the first; the whole second is enough for the card stubs, which merge it
foundry.utils.diffObject = (...objects) => objects[1]

/**
 * A card's message as Foundry keeps it, which the user given may update or not, its update merging the card's saved values; registered for the socket
 * @param {string} id
 * @param {object} load
 * @param {object} options
 * @param {Array} options.rolls
 * @returns {object}
 */
function cardMessage (id, load, { rolls = [] } = {}) {
  const message = {
    id,
    rolls,
    flags: { CoC7: { load } },
    updaters: ['keeper'],
    canUserModify (user) {
      return this.updaters.includes(user.id)
    },
    toObject () {
      return structuredClone({ flags: this.flags })
    },
    async update (changes) {
      Object.assign(this.flags.CoC7.load, structuredClone(changes.flags?.CoC7?.load ?? {}))
      for (const key in changes) {
        if (key.startsWith('flags.CoC7.load.')) {
          this.flags.CoC7.load[key.substring(16)] = structuredClone(changes[key])
        }
      }
      return this
    }
  }
  messages[id] = message
  return message
}

/**
 * A hero, findable by its uuid, which the users given may update
 * @param {object} options investigator's
 * @param {Array} options.owners
 * @returns {object}
 */
function hero ({ owners = ['player'], ...options } = {}) {
  const actor = investigator(options)
  Object.defineProperty(actor, 'canUserModify', { value: user => user.isGM || owners.includes(user.id) })
  documents[actor.uuid] = actor
  return actor
}

/**
 * Set up a test: the spends' settings on, the Keeper the user, no warning yet, the heal die showing 4, no Keeper connected and nothing sent
 * @param {object} t the test context
 */
function setUp (t) {
  pulpLuckSpends(true)
  game.user = { id: 'keeper', isGM: true }
  game.users = []
  warnings.length = 0
  emitted.length = 0
  healDice.face = 4
  healDice.posted.length = 0
  t.mock.method(CoC7ConCheck, 'create', async () => {})
  t.mock.method(CoC7WeaponEffectScripts, 'hit', async () => {})
}

/**
 * The damage card of a 1D10 hit on the hero, its damage rolled, armour ignored, not yet inflicted
 * @param {object} actor
 * @param {int} total the damage rolled
 * @returns {object}
 */
function damageCard (actor, total) {
  documents['Actor.attacker'] = { isToken: false, img: '', name: 'Attacker', uuid: 'Actor.attacker', system: { attribs: { db: { value: '0' } } } }
  documents['Item.club'] = { name: 'Club', img: '', uuid: 'Item.club', system: { description: { value: '' }, properties: { addb: false, ahdb: false, spcl: false }, range: { normal: { damage: '1D10' } } } }
  return cardMessage('damage', {
    as: 'CoC7ChatDamage',
    actorUuids: ['Actor.attacker', actor.uuid],
    attackerUuid: 'Actor.attacker',
    cardOpen: true,
    damageRange: 'normal',
    ignoreArmor: true,
    isCritical: false,
    isDamageInflicted: false,
    isImpale: false,
    itemUuid: 'Item.club',
    resultText: '',
    rollDamage: true,
    targetArmor: '0',
    targetUuid: actor.uuid
  }, { rolls: [{ total, render: async () => '' }] })
}

/**
 * The Keeper's Inflict pain on the damage card
 * @param {object} message
 */
async function inflictPain (message) {
  await CoC7ChatDamage._onClickEvent({ currentTarget: { dataset: { action: 'dealDamage' } } }, message)
}

/**
 * The spends a damage card offers, by name
 * @param {object} message
 * @returns {Array}
 */
async function damageCardSpends (message) {
  const check = await CoC7ChatDamage.loadFromMessage(message)
  return (await check.getTemplateData()).luckSpends.map(row => row.spend)
}

/**
 * Click a spend button on a card, as the user now set
 * @param {object} message
 * @param {object} actor the hero the button is for
 * @param {string} spend
 * @param {Function} make the card's own
 * @param {string} offset the damage result on a ranged card
 */
async function clickSpend (message, actor, spend, make, offset = '') {
  const event = {
    currentTarget: {
      dataset: { pulpLuckSpend: spend },
      closest: () => ({ dataset: { actorUuid: actor.uuid, offset } })
    }
  }
  await CoC7PulpLuckSpends._onClickEvent(event, message, actor, request => make(message, request))
}

test('a Pulp hero a wound of half the maximum takes to zero, 8 on 8, is offered Avoid Unconsciousness for 1 Luck and It\'s Only a Scratch on the damage card', async (t) => {
  setUp(t)
  const actor = hero({ hp: 8 })
  const message = damageCard(actor, 8)
  await inflictPain(message)
  assert.deepEqual(held(actor), ['dying', 'unconscious'])
  assert.deepEqual(await damageCardSpends(message), ['avoidUnconsciousness', 'heal'])
  // Avoiding Unconsciousness: 1 Luck, doubling; the hero stays dying
  await clickSpend(message, actor, 'avoidUnconsciousness', CoC7ChatDamage.makeLuckSpend)
  assert.equal(actor.system.attribs.lck.value, 49)
  assert.equal(actor.system.config.luckAvoidUnconsciousness, 2)
  assert.deepEqual(held(actor), ['dying'])
  assert.deepEqual(message.flags.CoC7.load.luckSpent, [{ spend: 'avoidUnconsciousness', luck: 1, lifted: ['unconscious'] }])
  assert.deepEqual(await damageCardSpends(message), ['heal'])
  // It's Only a Scratch: 20 Luck, 1D6 showing 4 takes the hero from 0 to 4, back from the brink, no longer dying
  await clickSpend(message, actor, 'heal', CoC7ChatDamage.makeLuckSpend)
  assert.equal(actor.system.attribs.lck.value, 29)
  assert.equal(actor.system.attribs.hp.value, 4)
  assert.deepEqual(held(actor), [])
  assert.deepEqual(healDice.posted, ['1D6'])
  assert.deepEqual(await damageCardSpends(message), [])
})

test('It\'s Only a Scratch lifting a hero above zero removes the Unconscious the hit set and Dying', async (t) => {
  setUp(t)
  const actor = hero({ hp: 8 })
  const message = damageCard(actor, 8)
  await inflictPain(message)
  await clickSpend(message, actor, 'heal', CoC7ChatDamage.makeLuckSpend)
  assert.equal(actor.system.attribs.hp.value, 4)
  assert.deepEqual(held(actor), [])
  // The Unconscious the hit set no longer stands, so Avoid Unconsciousness is not offered
  assert.deepEqual(await damageCardSpends(message), [])
})

test('It\'s Only a Scratch never heals above the maximum, and leaves an Unconscious the hit did not set', async (t) => {
  setUp(t)
  healDice.face = 6
  const actor = hero({ hp: 15, held: ['unconscious'] })
  const message = damageCard(actor, 3)
  await inflictPain(message)
  // 15 - 3 + 6, held to 15
  await clickSpend(message, actor, 'heal', CoC7ChatDamage.makeLuckSpend)
  assert.equal(actor.system.attribs.hp.value, 15)
  assert.deepEqual(held(actor), ['unconscious'])
})

test('a hero healed to the maximum since the hit is not offered It\'s Only a Scratch, and a click spends no Luck', async (t) => {
  setUp(t)
  const actor = hero({ hp: 15 })
  const message = damageCard(actor, 3)
  await inflictPain(message)
  assert.deepEqual(await damageCardSpends(message), ['heal'])
  // Healed back to 15 of 15 before the button is clicked: a 1D6 would give nothing back
  actor.system.attribs.hp.value = 15
  assert.deepEqual(await damageCardSpends(message), [])
  await CoC7ChatDamage.makeLuckSpend(message, { actorUuid: actor.uuid, spend: 'heal' })
  assert.equal(actor.system.attribs.lck.value, 50)
  assert.equal(message.flags.CoC7.load.luckSpent.length, 0)
})

test('a hit that kills a Pulp hero, 15 of 15, offers Avoid Certain Death, not It\'s Only a Scratch; it spends all 50 Luck, heals 1D6+1 and removes Dead', async (t) => {
  setUp(t)
  const actor = hero({ hp: 15 })
  const message = damageCard(actor, 15)
  await inflictPain(message)
  assert.deepEqual(held(actor), ['dead'])
  assert.deepEqual(await damageCardSpends(message), ['avoidDeath'])
  await clickSpend(message, actor, 'avoidDeath', CoC7ChatDamage.makeLuckSpend)
  assert.equal(actor.system.attribs.lck.value, 0)
  // 0 + 4 + 1
  assert.equal(actor.system.attribs.hp.value, 5)
  assert.deepEqual(held(actor), [])
  assert.deepEqual(healDice.posted, ['1D6+1'])
  // The hit set Dead, so It's Only a Scratch stays off the card after the hero is saved
  assert.deepEqual(await damageCardSpends(message), [])
})

test('Avoid Certain Death with 29 Luck, under its 30 minimum, is not offered, and a click spends nothing', async (t) => {
  setUp(t)
  const actor = hero({ hp: 15, luck: 29 })
  const message = damageCard(actor, 15)
  await inflictPain(message)
  assert.deepEqual(await damageCardSpends(message), [])
  await clickSpend(message, actor, 'avoidDeath', CoC7ChatDamage.makeLuckSpend)
  assert.deepEqual(warnings, ['CoC7.NotEnoughLuck'])
  await CoC7ChatDamage.makeLuckSpend(message, { actorUuid: actor.uuid, spend: 'avoidDeath' })
  assert.equal(actor.system.attribs.lck.value, 29)
  assert.deepEqual(held(actor), ['dead'])
  assert.equal(message.flags.CoC7.load.luckSpent.length, 0)
})

test('It\'s Only a Scratch with 19 Luck is not offered', async (t) => {
  setUp(t)
  const actor = hero({ hp: 15, luck: 19 })
  const message = damageCard(actor, 3)
  await inflictPain(message)
  assert.deepEqual(await damageCardSpends(message), [])
})

test('with the spends\' settings off, the damage card offers none', async (t) => {
  setUp(t)
  pulpLuckSpends(false)
  const actor = hero({ hp: 8 })
  const message = damageCard(actor, 8)
  await inflictPain(message)
  assert.deepEqual(await damageCardSpends(message), [])
})

test('a spend clicked twice at once, or again after it is made, is made once', async (t) => {
  setUp(t)
  const actor = hero({ hp: 8 })
  const message = damageCard(actor, 8)
  await inflictPain(message)
  await Promise.all([
    clickSpend(message, actor, 'avoidUnconsciousness', CoC7ChatDamage.makeLuckSpend),
    clickSpend(message, actor, 'avoidUnconsciousness', CoC7ChatDamage.makeLuckSpend)
  ])
  await clickSpend(message, actor, 'avoidUnconsciousness', CoC7ChatDamage.makeLuckSpend)
  assert.equal(actor.system.attribs.lck.value, 49)
  assert.deepEqual(message.flags.CoC7.load.luckSpent, [{ spend: 'avoidUnconsciousness', luck: 1, lifted: ['unconscious'] }])
})

test('a player who cannot update the card has the Keeper make the spend; with no Keeper connected nothing is spent', async (t) => {
  setUp(t)
  const actor = hero({ hp: 8 })
  const message = damageCard(actor, 8)
  await inflictPain(message)
  game.user = { id: 'player', isGM: false }
  await clickSpend(message, actor, 'avoidUnconsciousness', CoC7ChatDamage.makeLuckSpend)
  assert.deepEqual(warnings, ['CoC7.ErrorMissingKeeperUser'])
  assert.equal(actor.system.attribs.lck.value, 50)
  assert.deepEqual(held(actor), ['dying', 'unconscious'])
  // The Keeper connected: the player's page sends the spend, the Keeper's makes it
  game.users = [{ id: 'keeper', active: true, isGM: true }]
  await clickSpend(message, actor, 'avoidUnconsciousness', CoC7ChatDamage.makeLuckSpend)
  assert.equal(actor.system.attribs.lck.value, 50)
  assert.equal(emitted.length, 1)
  assert.equal(emitted[0].type, 'pulpLuckSpend')
  game.user = { id: 'keeper', isGM: true }
  await CoC7SystemSocket.callSocket(emitted[0])
  assert.equal(actor.system.attribs.lck.value, 49)
  assert.deepEqual(held(actor), ['dying'])
  assert.deepEqual(message.flags.CoC7.load.luckSpent, [{ spend: 'avoidUnconsciousness', luck: 1, lifted: ['unconscious'] }])
})

/**
 * A fake rendered card holding one spend block for the hero
 * @param {object} actor
 * @returns {object} { html, block, listened }
 */
function renderedSpends (actor) {
  const listened = []
  const button = { dataset: { pulpLuckSpend: 'heal' }, addEventListener: (type) => listened.push(type) }
  const block = {
    dataset: { actorUuid: actor.uuid, offset: '' },
    removed: false,
    remove () {
      this.removed = true
    },
    querySelectorAll: () => [button]
  }
  const html = { querySelectorAll: selector => (selector === '.pulp-luck-spends' ? [block] : []) }
  return { html, block, listened }
}

test('the spend buttons stay for the Keeper and the hero\'s owner, and go for any other user, a trusted viewer included', async (t) => {
  setUp(t)
  const actor = hero()
  for (const [user, kept] of [
    [{ id: 'keeper', isGM: true }, true],
    [{ id: 'player', isGM: false }, true],
    [{ id: 'trusted', isGM: false, isTrusted: true }, false]
  ]) {
    game.user = user
    const { html, block, listened } = renderedSpends(actor)
    await CoC7PulpLuckSpends.activateButtons({ id: 'damage' }, html, async () => {})
    assert.equal(block.removed, !kept, user.id)
    assert.deepEqual(listened, (kept ? ['click'] : []), user.id)
  }
})

test('a ranged card\'s result records what all its parts applied, one hit for It\'s Only a Scratch', async (t) => {
  setUp(t)
  // 8 then 4 on 12: the 8, half the maximum, leaves the hero on 4 with a CON roll, then the 4 takes it to zero, Unconscious
  const actor = hero({ hp: 12 })
  const message = cardMessage('ranged', savedRangedMessage({
    damageRolled: true,
    damage: [{ isCritical: false, dealt: false, actorName: 'Harvey', targetUuid: actor.uuid, resultString: '', blastRangeDamage: [], parts: [{ total: 8 }, { total: 4 }] }]
  }).flags.CoC7.load)
  documents['Actor.attacker'] = {}
  documents['Item.weapon'] = {}
  Hooks.call = () => {}
  // The card saves its attacker and weapon from its template data, which the test leaves out
  t.mock.method(CoC7ChatCombatRanged.prototype, 'getTemplateData', async () => ({ attackerUuid: 'Actor.attacker', itemUuid: 'Item.weapon' }))
  const check = await CoC7ChatCombatRanged.loadFromMessage(message)
  await check.dealDamage()
  await check.updateMessage()
  const result = message.flags.CoC7.load.damage[0]
  assert.deepEqual(result.conditions, ['unconscious'])
  assert.equal(result.dealtDamage, 12)
  assert.deepEqual(CoC7PulpLuckSpends.offered(actor, { conditions: result.conditions, dealt: result.dealtDamage, spent: result.luckSpent }).map(row => row.spend), ['avoidUnconsciousness', 'heal'])
  await clickSpend(message, actor, 'heal', CoC7ChatCombatRanged.makeLuckSpend, '0')
  await clickSpend(message, actor, 'heal', CoC7ChatCombatRanged.makeLuckSpend, '0')
  // 50 - 20 once; 0 + 4
  assert.equal(actor.system.attribs.lck.value, 30)
  assert.equal(actor.system.attribs.hp.value, 4)
  assert.deepEqual(held(actor), [])
  assert.deepEqual(message.flags.CoC7.load.damage[0].luckSpent, [{ spend: 'heal', luck: 20, lifted: ['unconscious'] }])
})

test('a condition a spend on the card lifted is not answered again while the actor\'s field still shows it, as a status effect\'s removal updates the field after', () => {
  pulpLuckSpends(true)
  const actor = hero({ hp: 4, held: ['unconscious'] })
  assert.deepEqual(CoC7PulpLuckSpends.offered(actor, { conditions: ['unconscious'], dealt: 8, spent: [{ spend: 'heal', luck: 20, lifted: ['unconscious'] }] }), [])
})

test('the spent line names the spend and its Luck', () => {
  assert.deepEqual(CoC7PulpLuckSpends.spentLines([{ spend: 'avoidUnconsciousness', luck: 1, lifted: ['unconscious'] }]), ['CoC7.PulpLuckSpent'])
  assert.deepEqual(CoC7PulpLuckSpends.spentLines([]), [])
})
