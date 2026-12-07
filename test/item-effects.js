import './foundry-stubs.js'
import CoC7ModelsActiveEffectDocumentClass from '../coc7/models/active-effect/document-class.js'
import CoC7ModelsItemDocumentClass from '../coc7/models/item/document-class.js'
import CoC7ModelsItemSkillSystem from '../coc7/models/item/skill-system.js'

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
 * A change's value as Foundry 14 keeps it, the JSON parse of the text typed where it parses
 * @param {string} value
 * @returns {*}
 */
function storedValue (value) {
  try {
    return JSON.parse(value)
  } catch (err) {
    return value
  }
}

/**
 * Create an effect on an item, holding its changes as Foundry 13 and 14 each hold them
 * @param {object} options
 * @param {string} options.name
 * @param {Array} options.changes each { key, mode, type, value }, mode as Foundry 13 numbers it and type as Foundry 14 names it
 * @param {boolean} options.disabled the effect's enable toggle is off
 * @param {boolean} options.transfer the effect applies to the actor
 * @returns {Document}
 */
export function itemEffect ({ name, changes, disabled = false, transfer = false }) {
  const effect = new CoC7ModelsActiveEffectDocumentClass()
  Object.assign(effect, {
    active: !disabled,
    name,
    changes: changes.map(change => ({ key: change.key, mode: change.mode, value: change.value })),
    disabled,
    system: {
      changes: changes.map(change => ({ key: change.key, phase: 'initial', priority: change.mode * 10, type: change.type, value: storedValue(change.value) }))
    },
    transfer
  })
  return effect
}

/**
 * Create a skill item carrying the effects, prepared as Foundry prepares it
 * @param {object} options
 * @param {string} options.cocid
 * @param {string} options.name
 * @param {Array} options.effects itemEffect options of each effect
 * @param {object} options.system data the rolls read, which the real model would work out from the item's actor
 * @returns {Document}
 */
export function skillWithEffects ({ cocid, name, effects = [], system: values = {} }) {
  const item = new CoC7ModelsItemDocumentClass()
  const system = new CoC7ModelsItemSkillSystem()
  Object.defineProperties(system, Object.getOwnPropertyDescriptors({ base: '5', value: 40, bonusDice: 0, properties: { push: true }, flags: {}, ...values }))
  Object.assign(item, {
    effects: effects.map(itemEffect),
    flags: { CoC7: { cocidFlag: { id: cocid } } },
    id: name.toLowerCase(),
    name,
    uuid: 'Item.' + name.toLowerCase(),
    getRollData: () => system,
    system,
    type: 'skill'
  })
  item.system.prepareBaseData()
  item.prepareEmbeddedDocuments()
  return item
}
