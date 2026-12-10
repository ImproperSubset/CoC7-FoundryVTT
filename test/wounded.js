import { settings } from './foundry-stubs.js'
import { withEffects } from './active-effects.js'
import CoC7ConCheck from '../coc7/apps/con-check.js'
import CoC7ModelsActorDocumentClass from '../coc7/models/actor/document-class.js'

// The system's Hanging On status, as coc7/hooks/setup.js adds it, which Avoid Unconsciousness sets
if (!('statusEffects' in CONFIG)) {
  CONFIG.statusEffects = [{ id: 'hangingOn', name: 'CoC7.HangingOn', img: 'systems/CoC7/assets/game-icons/lorc/hand.svg' }]
}

/**
 * An investigator with 15 maximum hit points, Harvey's of Keeper Rulebook p. 120, CON 75 and SIZ 75, in a world with status icons off, so the conditions and what they set are its own fields; its effects, such as Hanging On, are Foundry's embedded effects
 * @param {object} options
 * @param {int} options.hp hit points now
 * @param {Array} options.held conditions already held
 * @param {int} options.luck
 * @returns {CoC7ModelsActorDocumentClass}
 */
export function investigator ({ hp = 15, held = [], luck = 50 } = {}) {
  const actor = new CoC7ModelsActorDocumentClass()
  const conditions = {}
  for (const conditionName of held) {
    conditions[conditionName] = { value: true }
  }
  const data = {
    system: {
      attribs: {
        hp: { value: hp, max: 15 },
        armor: { value: '0' },
        lck: { value: luck }
      },
      characteristics: {
        con: { value: 75 }
      },
      conditions,
      // The sheet's doubling cost of Avoid Unconsciousness, and the Pulp Luck spends an investigator has, as the investigator's model lists them
      config: { luckAvoidUnconsciousness: 1 },
      luckSpendAbilities: ['pulpRuleLuckUnconsciousness', 'pulpRuleLuckHeal', 'pulpRuleLuckAvoidDeath'],
      schema: { getField: () => ({ getField: () => ({}) }) }
    }
  }
  Object.defineProperties(actor, {
    uuid: { value: 'Actor.harvey' },
    system: { value: data.system },
    items: { value: [] },
    update: {
      value: async function (changes) {
        for (const key in changes) {
          foundry.utils.setProperty(data, key, changes[key])
        }
        return this
      }
    }
  })
  return withEffects(actor)
}

/**
 * The conditions the actor holds
 * @param {CoC7ModelsActorDocumentClass} actor
 * @returns {Array}
 */
export function held (actor) {
  return Object.keys(actor.system.conditions).filter(conditionName => actor.system.conditions[conditionName].value).sort()
}

/**
 * Deal damage to the actor as a hit does, under the rules given, counting the CON rolls asked
 * @param {object} t the test context
 * @param {CoC7ModelsActorDocumentClass} actor
 * @param {int} damage
 * @param {object} options
 * @param {boolean} options.pulp the Pulp rule Ignore Major Wounds
 * @returns {Promise<object>} the damage dealt, the report and the CON rolls asked
 */
export async function hit (t, actor, damage, { pulp = false } = {}) {
  settings.enableStatusIcons = false
  settings.pulpRuleIgnoreMajorWounds = pulp
  const conRolls = t.mock.method(CoC7ConCheck, 'create', async () => {})
  const report = {}
  const dealt = await actor.dealDamage(damage, { ignoreArmor: true, taken: true, report })
  return { dealt, report, conRolls: conRolls.mock.callCount() }
}

/**
 * The face the next heal of a Pulp Luck spend rolls on its 1D6, and the formulas posted to chat
 */
export const healDice = { face: 4, posted: [] }

/**
 * A heal of a Pulp Luck spend rolled, 1D6 or 1D6+1, its die showing healDice.face; null for any other formula
 * @param {string} formula
 * @returns {object|null}
 */
export function healRoll (formula) {
  const match = formula.match(/^1D6(\+1)?$/)
  if (!match) {
    return null
  }
  return {
    total: healDice.face + (match[1] ? 1 : 0),
    toMessage: async () => {
      healDice.posted.push(formula)
    }
  }
}

/**
 * Turn on the Pulp Luck spends' settings, or off, with status icons off
 * @param {boolean} on
 */
export function pulpLuckSpends (on = true) {
  settings.enableStatusIcons = false
  settings.pulpRuleLuckUnconsciousness = on
  settings.pulpRuleLuckHeal = on
  settings.pulpRuleLuckAvoidDeath = on
}
