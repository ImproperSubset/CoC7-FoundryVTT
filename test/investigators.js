import CoC7ModelsActorDocumentClass from '../coc7/models/actor/document-class.js'
import CoC7ModelsItemTalentSystem from '../coc7/models/item/talent-system.js'

/**
 * A talent with one Luck-for-loss adjustment
 * @param {object} options
 * @param {string} options.id
 * @param {string} options.name
 * @param {string} options.type takingDamage or takingSanityLoss
 * @param {object} options.config the adjustment's config
 * @returns {object}
 */
export function talent ({ id = 'toughGuy', name = 'Tough Guy', type = 'takingDamage', config = { type: 'fixed', luckValue: '10', reductionValue: '5', perRound: true } } = {}) {
  return {
    id,
    name,
    type: 'talent',
    link: name,
    system: Object.assign(Object.create(CoC7ModelsItemTalentSystem.prototype), { adjustments: [{ type, config }] })
  }
}

/**
 * An investigator with 15 hit points, 60 Sanity unless given, and 50 Luck, holding the given talents and conditions; the conditions it is given later are kept in its conditions
 * @param {Array} talents
 * @param {object} options
 * @param {object} options.san the Sanity attribute's fields given, over value 60, max 99, dailyLoss 0 and dailyLimit 12
 * @param {Array} options.conditions the conditions it holds
 * @returns {CoC7ModelsActorDocumentClass}
 */
export function investigator (talents = [talent()], { san = {}, conditions = [] } = {}) {
  const actor = new CoC7ModelsActorDocumentClass()
  const items = Object.assign([...talents], { get: id => talents.find(doc => doc.id === id) })
  const data = {
    system: {
      attribs: {
        hp: { value: 15, max: 15 },
        armor: { value: '0' },
        lck: { value: 50 },
        san: { value: 60, max: 99, dailyLoss: 0, dailyLimit: 12, ...san }
      },
      schema: { getField: () => ({ getField: () => ({}) }) }
    },
    flags: {}
  }
  const held = [...conditions]
  Object.defineProperties(actor, {
    uuid: { value: 'Actor.investigator' },
    system: { value: data.system },
    flags: { value: data.flags },
    items: { value: items },
    updates: { value: [] },
    update: {
      value: async function (changes) {
        this.updates.push(changes)
        for (const key in changes) {
          foundry.utils.setProperty(data, key, changes[key])
        }
        return this
      }
    },
    getFlag: { value: (scope, key) => key.split('.').reduce((c, k) => c?.[k], data.flags[scope]) },
    conditions: { value: held },
    conditionsSet: {
      value: async names => {
        held.push(...names.filter(name => !held.includes(name)))
      }
    },
    hasConditionStatus: { value: name => held.includes(name) },
    reasons: { value: [] },
    getReasonSanLoss: { value: () => ({ immunity: false }) },
    setReasonSanLoss: {
      value: async function (reason, loss) {
        this.reasons.push([reason, loss])
      }
    }
  })
  return actor
}
