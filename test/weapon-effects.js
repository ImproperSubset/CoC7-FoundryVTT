import { itemEffect } from './item-effects.js'
import { weapon } from './combat-cards.js'
import CoC7ModelsItemDocumentClass from '../coc7/models/item/document-class.js'
import CoC7ModelsItemWeaponSystem from '../coc7/models/item/weapon-system.js'

/**
 * Create a weapon item carrying the effects, prepared as Foundry prepares it
 * @param {object} options
 * @param {boolean} options.rngd
 * @param {Array} options.effects itemEffect options of each effect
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
    effects: effects.map(itemEffect),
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
