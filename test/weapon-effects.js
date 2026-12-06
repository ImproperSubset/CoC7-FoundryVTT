import { weapon } from './combat-cards.js'
import CoC7ModelsActiveEffectDocumentClass from '../coc7/models/active-effect/document-class.js'
import CoC7ModelsItemDocumentClass from '../coc7/models/item/document-class.js'
import CoC7ModelsItemWeaponSystem from '../coc7/models/item/weapon-system.js'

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
 * Create an effect on a weapon, holding its changes as Foundry 13 and 14 each hold them
 * @param {object} options
 * @param {string} options.name
 * @param {Array} options.changes each { key, mode, type, value }, mode as Foundry 13 numbers it and type as Foundry 14 names it
 * @param {boolean} options.disabled the effect's enable toggle is off
 * @param {boolean} options.transfer the effect applies to the actor
 * @returns {Document}
 */
function weaponEffect ({ name, changes, disabled = false, transfer = false }) {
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
 * Create a weapon item carrying the effects, prepared as Foundry prepares it
 * @param {object} options
 * @param {boolean} options.rngd
 * @param {Array} options.effects weaponEffect options of each effect
 * @param {object} options.system data the card reads that replaces the defaults
 * @returns {Document}
 */
export function weaponWithEffects ({ rngd, effects = [], system: values = {} }) {
  const item = new CoC7ModelsItemDocumentClass()
  const system = new CoC7ModelsItemWeaponSystem()
  const data = weapon(rngd).system
  delete data.bonusDice
  // The card's template data reads these too
  Object.assign(data, {
    ammo: 6,
    description: { value: '' },
    range: { normal: { damage: '1D10' }, long: { damage: null }, extreme: { damage: null } },
    skillMain: undefined,
    usesPerRound: { max: 1 }
  }, values)
  data.properties.spcl = false
  // The card reads these, which the real model would find on the item's actor
  Object.defineProperties(system, Object.getOwnPropertyDescriptors(data))
  Object.assign(item, {
    effects: effects.map(weaponEffect),
    name: 'Revolver',
    uuid: 'Item.weapon',
    getRollData: () => system,
    system,
    type: 'weapon'
  })
  item.system.prepareBaseData()
  item.prepareEmbeddedDocuments()
  return item
}
