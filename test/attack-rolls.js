import { documents } from './foundry-stubs.js'
// The spell cost picker a prepared weapon reads, set up before the combat cards set up their chat messages
import { investigator } from './actor-costs.js'
import { savedRangedMessage } from './combat-cards.js'
import { weaponWithEffects } from './weapon-effects.js'
import CoC7ChatCombatRanged from '../coc7/apps/chat-combat-ranged.js'
import CoC7DicePool from '../coc7/apps/dice-pool.js'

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
export function costlyWeapon ({ rngd = true, costs = { mp: '1' }, disabled = false, add = false, copies = 1, system = {} } = {}) {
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
export function attacker (options = {}, uuid = 'Actor.attacker') {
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
export function countRolls (t, item) {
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
export function savedShot (bulletsShot = 1) {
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
 * @param {Function} onSave called each time the card is saved
 * @returns {Promise<object|undefined>}
 */
export async function clickRoll (t, card, message, dataset, clicks = 1, onSave = () => {}) {
  t.mock.method(card.prototype, 'getTemplateData', async () => ({
    targets: [{ active: true, damage: '1D10', difficulty: 1, extremeRange: false, finalPoolModifier: 0, name: 'Target', uuid: 'Actor.target' }]
  }))
  let updated
  t.mock.method(card.prototype, 'updateMessage', function () {
    updated = this
    onSave()
  })
  await Promise.all(Array.from({ length: clicks }, () => card._onClickEvent({ currentTarget: { dataset }, target: { dataset } }, message)))
  return updated
}

/**
 * Click a ranged card's roll, returning the card it saved, or undefined when it saved none
 * @param {object} t
 * @param {object} load saved values of the ranged card
 * @param {integer} clicks clicks made at once, before the first has finished
 * @param {Function} onSave called each time the card is saved
 * @returns {Promise<object|undefined>}
 */
export async function rollRanged (t, load = {}, clicks = 1, onSave = () => {}) {
  return await clickRoll(t, CoC7ChatCombatRanged, savedRangedMessage(load), { action: 'range-initiator-roll' }, clicks, onSave)
}
