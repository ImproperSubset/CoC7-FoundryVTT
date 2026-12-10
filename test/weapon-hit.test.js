import { documents, settings } from './foundry-stubs.js'
import { savedRangedMessage } from './combat-cards.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7ChatCombatRanged from '../coc7/apps/chat-combat-ranged.js'
import CoC7ChatDamage from '../coc7/apps/chat-damage.js'
import CoC7Link from '../coc7/apps/link.js'
import CoC7ModelsActorDocumentClass from '../coc7/models/actor/document-class.js'
import CoC7ModelsItemWeaponSystem from '../coc7/models/item/weapon-system.js'
import CoC7RollNormalize from '../coc7/apps/roll-normalize.js'
import CoC7SystemSocket from '../coc7/apps/system-socket.js'

settings.defaultCheckDifficulty = 'regular'
settings.displayActorOnCard = false
settings.rollMode = 'publicroll' // cspell:disable-line
game.user = { id: 'user', isGM: false }
CONST.DOCUMENT_OWNERSHIP_LEVELS = { NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 }
globalThis.ui = {
  notifications: {
    error: () => {},
    warn: () => {}
  }
}

/**
 * Calls made to Effect Macro's callMacro and to Hooks.callAll, each its arguments
 */
const calls = {
  callMacro: [],
  callAll: []
}

Hooks.callAll = (...args) => {
  calls.callAll.push(args)
}

/**
 * Install Effect Macro's utils as its main.mjs exports them: a script is under the effect's flags.effectmacro.<type>.script
 */
function installEffectMacro () {
  globalThis.effectmacro = {
    id: 'effectmacro',
    utils: {
      callMacro: async (effect, type = 'never', context = {}) => {
        calls.callMacro.push({ effect: effect.name, type, context })
      },
      hasMacro: (effect, type = 'never') => !!effect.flags?.effectmacro?.[type]?.script
    }
  }
}

/**
 * Forget the calls made and install Effect Macro
 */
function reset () {
  calls.callMacro.length = 0
  calls.callAll.length = 0
  installEffectMacro()
}

/**
 * An effect on the weapon, as Foundry keeps it
 * @param {string} name
 * @param {object} options
 * @param {boolean} options.disabled the effect's enable toggle is off
 * @param {object} options.scripts Effect Macro scripts keyed by trigger
 * @returns {object}
 */
function effect (name, { disabled = false, scripts = {} } = {}) {
  return {
    name,
    active: !disabled,
    disabled,
    flags: {
      effectmacro: Object.fromEntries(Object.entries(scripts).map(([type, script]) => [type, { script }]))
    }
  }
}

/**
 * The Flame Pistol's effects: one with an on-hit script, a switched-off one with a script, one with only a turn-start script, one with none
 * @returns {Array}
 */
function flamePistolEffects () {
  return [
    effect('On hit', { scripts: { never: 'fire()' } }),
    effect('Burning', { disabled: true, scripts: { never: 'fire()', onTurnStart: 'burn()' } }),
    effect('Turn start only', { scripts: { onTurnStart: 'burn()' } }),
    effect('Plain')
  ]
}

/**
 * Put an attacker, a Flame Pistol and a target with 2 armor where the cards load them
 * @param {object} options
 * @param {boolean} options.isWeapon the attack item is a weapon
 * @returns {object} { attacker, weapon, target }
 */
function combatants ({ isWeapon = true } = {}) {
  const attacker = { isToken: false, img: '', name: 'Attacker', uuid: 'Actor.attacker', system: { attribs: { db: { value: '0' } } } }
  const weapon = {
    type: (isWeapon ? 'weapon' : 'skill'),
    name: 'Flame Pistol',
    img: '',
    uuid: 'Actor.attacker.Item.pistol',
    effects: flamePistolEffects(),
    system: {
      description: { value: '' },
      properties: { addb: false, ahdb: false, spcl: false },
      range: { normal: { damage: '1D6+3' } }
    }
  }
  const target = {
    isToken: false,
    img: '',
    name: 'Target',
    uuid: 'Actor.target',
    dealt: [],
    async dealDamage (amount, options = {}) {
      this.dealt.push({ amount, options })
      return (options.ignoreArmor ? amount : Math.max(0, amount - 2))
    }
  }
  documents[attacker.uuid] = attacker
  documents[weapon.uuid] = weapon
  documents[target.uuid] = target
  return { attacker, weapon, target }
}

/**
 * Create a rolled damage card message for the Flame Pistol against the target
 * @param {object} options
 * @param {int} options.total the rolled total
 * @param {string} options.targetArmor the armor on the card
 * @param {boolean} options.isCritical
 * @returns {object}
 */
function damageMessage ({ total, targetArmor = '0', isCritical = false }) {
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
          ignoreArmor: false,
          isCritical,
          isDamageInflicted: false,
          isImpale: false,
          itemUuid: 'Actor.attacker.Item.pistol',
          resultText: '',
          rollDamage: true,
          targetArmor,
          targetUuid: 'Actor.target'
        }
      }
    }
  }
}

/**
 * Click the damage card's Inflict pain
 * @param {object} t test context
 * @param {object} message
 */
async function inflictPain (t, message) {
  t.mock.method(CoC7ChatDamage.prototype, 'updateMessage', async () => {})
  await CoC7ChatDamage._onClickEvent({ currentTarget: { dataset: { action: 'dealDamage' } } }, message)
}

/**
 * The context each script and the hook should receive for the hit
 * @param {object} actors from combatants
 * @param {object} actors.attacker
 * @param {object} actors.weapon
 * @param {object} actors.target
 * @param {int} damage
 * @param {boolean} isCritical
 * @returns {object}
 */
function hitContext ({ attacker, weapon, target }, damage, isCritical) {
  return { event: 'hit', attacker, target, weapon, damage, isCritical }
}

test('a damage card hit runs the on-hit script of each enabled effect with one, and announces the hit', async (t) => {
  reset()
  const actors = combatants()
  await inflictPain(t, damageMessage({ total: 7, targetArmor: '2', isCritical: true }))
  // 7 rolled less 2 armor, dealt with armor already taken off
  assert.deepEqual(actors.target.dealt, [{ amount: 5, options: { ignoreArmor: true, taken: true, report: {} } }])
  assert.deepEqual(calls.callMacro, [{ effect: 'On hit', type: 'never', context: hitContext(actors, 5, true) }])
  assert.deepEqual(calls.callAll, [['weaponHitCoC7', hitContext(actors, 5, true)]])
})

test('a damage card hit whose damage armor takes whole is still a hit, with 0 damage dealt', async (t) => {
  reset()
  const actors = combatants()
  await inflictPain(t, damageMessage({ total: 2, targetArmor: '3' }))
  assert.deepEqual(actors.target.dealt, [])
  assert.deepEqual(calls.callMacro, [{ effect: 'On hit', type: 'never', context: hitContext(actors, 0, false) }])
  assert.deepEqual(calls.callAll, [['weaponHitCoC7', hitContext(actors, 0, false)]])
})

test('without Effect Macro a hit runs no script and is still announced', async (t) => {
  reset()
  delete globalThis.effectmacro
  const actors = combatants()
  await inflictPain(t, damageMessage({ total: 7 }))
  assert.deepEqual(calls.callMacro, [])
  assert.deepEqual(calls.callAll, [['weaponHitCoC7', hitContext(actors, 7, false)]])
})

test('a damage card for an attack that is not a weapon runs no script and announces no hit', async (t) => {
  reset()
  combatants({ isWeapon: false })
  await inflictPain(t, damageMessage({ total: 7 }))
  assert.deepEqual(calls.callMacro, [])
  assert.deepEqual(calls.callAll, [])
})

/**
 * Click a ranged card's Deal damage for two hits on the target, the second critical, noting in calls.callMacro when the card is saved
 * @param {object} t test context
 * @param {Function} onSave called with the card each time it is saved
 */
async function dealRangedDamage (t, onSave = () => calls.callMacro.push('card saved')) {
  const part = total => ({ icon: '', method: '', formula: '1D6+3', total, rolls: [] })
  const hit = (isCritical, parts) => ({ isCritical, dealt: false, actorName: 'Target', targetUuid: 'Actor.target', resultString: '', blastRangeDamage: [], parts })
  const message = savedRangedMessage({
    damageRolled: true,
    itemUuid: 'Actor.attacker.Item.pistol',
    damage: [hit(false, [part(6)]), hit(true, [part(9), part(4)])]
  })
  message.rolls = []
  t.mock.method(CoC7ChatCombatRanged.prototype, 'updateMessage', async function () {
    await onSave(this)
  })
  await CoC7ChatCombatRanged._onClickEvent({ currentTarget: { dataset: { action: 'deal-range-damage' } } }, message)
}

/**
 * Check the hook announced dealRangedDamage's two hits, 4 damage and then 9 critical, in order
 * @param {object} actors from combatants
 */
function assertRangedHitsAnnounced (actors) {
  assert.deepEqual(calls.callAll, [
    ['weaponHitCoC7', hitContext(actors, 4, false)],
    ['weaponHitCoC7', hitContext(actors, 9, true)]
  ])
}

test('a ranged card deals each hit\'s damage, saves itself as dealt, then runs the on-hit script once for each hit', async (t) => {
  reset()
  const actors = combatants()
  await dealRangedDamage(t)
  // Each part dealt less 2 armor: 6 gives 4, 9 and 4 give 7 and 2
  assert.deepEqual(actors.target.dealt.map(d => d.amount), [6, 9, 4])
  // Saved before any script runs, so a slow or broken script leaves no live Deal damage button
  assert.deepEqual(calls.callMacro, [
    'card saved',
    { effect: 'On hit', type: 'never', context: hitContext(actors, 4, false) },
    { effect: 'On hit', type: 'never', context: hitContext(actors, 9, true) }
  ])
  assertRangedHitsAnnounced(actors)
})

test('a ranged card\'s hits are losses the target takes, and a hit a talent\'s round budget reduced says how much in its result, then the wound each hit dealt', async (t) => {
  reset()
  const actors = combatants()
  // The first hit's 6 finds 2 left in Tough Guy's budget for the round
  actors.target.dealDamage = async function (amount, options = {}) {
    this.dealt.push({ amount, options })
    if (options.report) {
      options.report.budget = (amount === 6 ? [{ name: 'Tough Guy', loss: 2 }] : [])
      options.report.wound = 'regular'
      options.report.conditions = []
    }
    return Math.max(0, amount - 2)
  }
  // getChatData's render context reads the whole weapon and actor, which the saved flags do not need
  t.mock.method(CoC7ChatCombatRanged.prototype, 'getTemplateData', async () => ({}))
  const results = []
  await dealRangedDamage(t, async card => {
    results.push((await card.getChatData()).flags.CoC7.load.damage.map(hit => hit.resultString))
  })
  assert.deepEqual(actors.target.dealt.map(d => d.options.taken), [true, true, true])
  // Each hit's wound after its talent line: the 6 alone in the first result, the 9 and the 4 in the second
  assert.deepEqual(results.at(-1), ['CoC7.rangeCombatDamageArmor. CoC7.Talent.RoundBudgetUsed. CoC7.Wound.Regular', 'CoC7.rangeCombatDamageArmor. CoC7.Wound.Regular. CoC7.Wound.Regular'])
})

test('a script that throws stops neither the other effects\' scripts nor the hook', async (t) => {
  reset()
  const actors = combatants()
  actors.weapon.effects.unshift(effect('Broken', { scripts: { never: 'oops(' } }))
  const callMacro = globalThis.effectmacro.utils.callMacro
  globalThis.effectmacro.utils.callMacro = async (effect, type, context) => {
    await callMacro(effect, type, context)
    if (effect.name === 'Broken') {
      throw new Error('broken script')
    }
  }
  t.mock.method(console, 'error', () => {})
  await dealRangedDamage(t)
  assert.deepEqual(calls.callMacro, [
    'card saved',
    { effect: 'Broken', type: 'never', context: hitContext(actors, 4, false) },
    { effect: 'On hit', type: 'never', context: hitContext(actors, 4, false) },
    { effect: 'Broken', type: 'never', context: hitContext(actors, 9, true) },
    { effect: 'On hit', type: 'never', context: hitContext(actors, 9, true) }
  ])
  assertRangedHitsAnnounced(actors)
})

test('a check link carries a callback to the weapon and its context', async () => {
  const link = await CoC7Link.fromDropData({
    check: 'check',
    subtype: 'attribute',
    name: 'lck',
    callbackUuid: 'Actor.attacker.Item.pistol',
    callbackContext: 'Actor.target',
    label: 'Luck'
  })
  assert.equal(link._createDocumentLink(null), '@coc7.check[subtype:attribute,name:lck,callbackUuid:Actor.attacker.Item.pistol,callbackContext:Actor.target]{Luck}')
})

test('a check link\'s callback reaches the roll request for an attribute, a characteristic and a skill, with preventStandby, forceStandby and messageMode', async (t) => {
  let requested
  t.mock.method(CoC7RollNormalize, 'trigger', async (config) => {
    requested = config
  })
  const actor = Object.create(CoC7ModelsActorDocumentClass.prototype, {
    hasPlayerOwner: { value: false },
    name: { value: 'Target' },
    uuid: { value: 'Actor.target' },
    getItemOrAdd: { value: async () => ({ uuid: 'Actor.target.Item.dodge' }) },
    system: {
      value: {
        infos: { type: '' },
        special: {},
        schema: { getField: () => ({ getField: () => ({}) }) }
      }
    }
  })
  // preventStandby: a roll no one asked the Keeper to make, such as Burn's Luck, is not held for the Keeper to release; messageMode: the card's chat mode, in place of the user's own
  // forceStandby: a roll the player throws, such as Burn's Luck on their investigator, held on its card for the Roll button whatever the setting
  const options = { callbackUuid: 'Actor.attacker.Item.pistol', callbackContext: 'Actor.target', preventStandby: true, forceStandby: true, messageMode: 'publicroll' } // cspell:disable-line
  for (const roll of [() => actor.attributeCheck('lck', true, { ...options }), () => actor.characteristicCheck('pow', true, { ...options }), () => actor.skillCheck('Dodge', true, { ...options })]) {
    requested = undefined
    await roll()
    assert.equal(requested.callbackUuid, 'Actor.attacker.Item.pistol')
    assert.equal(requested.callbackContext, 'Actor.target')
    assert.equal(requested.preventStandby, true)
    assert.equal(requested.forceStandby, true)
    // The roll request's isBlind is what CoC7RollNormalize.runRoll gives the check's blind setter, which takes a chat mode
    assert.equal(requested.isBlind, 'publicroll') // cspell:disable-line
  }
})

/**
 * A weapon model on the Flame Pistol whose owner is or is not the current user
 * @param {boolean} isOwner
 * @returns {CoC7ModelsItemWeaponSystem}
 */
function weaponSystem (isOwner) {
  const system = new CoC7ModelsItemWeaponSystem()
  system.parent = {
    effects: flamePistolEffects(),
    testUserPermission: (user, level) => isOwner && user === game.user && level === CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER
  }
  return system
}

/**
 * A Luck check that asked for a callback to the Flame Pistol
 * @param {object} options
 * @param {boolean} options.isRolled
 * @param {boolean} options.isSuccess
 * @param {object} options.actor the actor that rolled
 * @returns {object}
 */
function luckCheck ({ isRolled = true, isSuccess = false, actor }) {
  return {
    actor: Promise.resolve(actor),
    callbackContext: 'Actor.target',
    isRolled,
    isSuccess,
    message: { id: 'luck' },
    successLevel: (isSuccess ? 1 : 0)
  }
}

test('a weapon its user owns passes a rolled check\'s result to each enabled effect with an on-hit script', async () => {
  reset()
  const actor = { uuid: 'Actor.target' }
  const check = luckCheck({ isSuccess: false, actor })
  await weaponSystem(true).updateRoll(check)
  assert.deepEqual(calls.callMacro, [{
    effect: 'On hit',
    type: 'never',
    context: { event: 'check result', actor, callbackContext: 'Actor.target', check, isSuccess: false, messageId: 'luck', successLevel: 0 }
  }])
})

test('a weapon its user does not own asks the Keeper to run the check\'s callback', async (t) => {
  reset()
  const requested = []
  t.mock.method(CoC7SystemSocket, 'requestKeeperAction', (data) => {
    requested.push(data)
    return true
  })
  await weaponSystem(false).updateRoll(luckCheck({ actor: { uuid: 'Actor.target' } }))
  assert.deepEqual(requested, [{ type: 'callbackCheck', messageId: 'luck' }])
  assert.deepEqual(calls.callMacro, [])
})

test('a check not yet rolled reaches no effect', async (t) => {
  reset()
  const requested = []
  t.mock.method(CoC7SystemSocket, 'requestKeeperAction', (data) => {
    requested.push(data)
    return true
  })
  await weaponSystem(true).updateRoll(luckCheck({ isRolled: false, actor: { uuid: 'Actor.target' } }))
  await weaponSystem(false).updateRoll(luckCheck({ isRolled: false, actor: { uuid: 'Actor.target' } }))
  assert.deepEqual(calls.callMacro, [])
  assert.deepEqual(requested, [])
})
