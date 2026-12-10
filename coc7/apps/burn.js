import { FOLDER_ID, CHAT_MESSAGE_MODE } from '../constants.js'
import CoC7SystemSocket from './system-socket.js'
import CoC7Utilities from './utilities.js'

// The Burn weapon property's rule, the system's own as Impale's is, so no Burn weapon needs a script of its own (diary decision 2026-12-06: the Burn property built into the system)
export default class CoC7Burn {
  /**
   * The start of each callbackContext Burn's Luck rolls carry, so a weapon script matching a bare uuid never acts on Burn's result
   * @returns {string}
   */
  static get contextPrefix () {
    return 'burn'
  }

  /**
   * The least damage a formula can roll, 0 where it does not parse
   * @param {string} formula
   * @returns {int}
   */
  static leastDamage (formula) {
    try {
      return Math.max(0, parseInt(new Roll((formula ?? '').toString()).evaluateSync({ minimize: true }).total, 10) || 0)
    } catch (err) {
      console.error(err)
    }
    return 0
  }

  /**
   * The callbackContext of Burn's Luck roll, plain text with no comma or colon as a check link's options need: the prefix, the first burn's amount and the actor's uuid (diary decision 2026-12-06: the burn's amount carried in the check's context)
   * @param {Document} actor
   * @param {int} amount
   * @returns {string}
   */
  static context (actor, amount) {
    return CoC7Burn.contextPrefix + '-' + amount + '-' + actor.uuid
  }

  /**
   * Read Burn's callbackContext
   * @param {string} callbackContext
   * @returns {object|false} { amount, actorUuid }
   */
  static parseContext (callbackContext) {
    const match = (callbackContext ?? '').toString().match(new RegExp('^' + CoC7Burn.contextPrefix + '-(\\d+)-(.+)$'))
    if (!match) {
      return false
    }
    return {
      amount: parseInt(match[1], 10),
      actorUuid: match[2]
    }
  }

  /**
   * Is the actor burning, by an enabled effect with Foundry's burning status, the system's or any other
   * @param {Document} actor
   * @returns {boolean}
   */
  static isBurning (actor) {
    return actor.effects.some(e => e.active && e.statuses?.has('burning'))
  }

  /**
   * weaponHitCoC7 hook: a hit by a weapon with Burn rolls the target's Luck, the first burn's amount the least the weapon's normal range damage can roll
   * @param {object} context
   * @param {Document} context.target
   * @param {Document} context.weapon
   */
  static async hit ({ target, weapon }) {
    if (!target || weapon?.type !== 'weapon' || weapon.system.properties?.burn !== true) {
      return
    }
    await CoC7Burn.requestLuck({ actor: target, weapon, amount: CoC7Burn.leastDamage(weapon.system.range?.normal?.damage) })
  }

  /**
   * Roll the actor's Luck against catching fire, with no link or dialog, its result passed to the weapon and from it to Burn: an NPC's at once, an investigator's a player owns held on its card for the player's Roll, which the Keeper can also press; a user who does not own the actor has the Keeper's client post it, where the card's result may change the actor (diary decision 2026-12-06: Burn's Luck rolled at once) (diary decision 2026-12-10: Burn's Luck on a player's investigator held for the player's Roll)
   * @param {object} options
   * @param {Document} options.actor
   * @param {Document} options.weapon the check's callback
   * @param {int} options.amount the first burn's amount should the actor catch fire
   * @returns {Promise<boolean>} whether the roll was made, or asked of the Keeper
   */
  static async requestLuck ({ actor, weapon, amount }) {
    amount = parseInt(amount, 10)
    if (!actor || weapon?.type !== 'weapon' || !(amount >= 0)) {
      return false
    }
    if (!actor.testUserPermission(game.user, CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER)) {
      return CoC7SystemSocket.requestKeeperAction({
        type: 'burnLuck',
        actorUuid: actor.uuid,
        weaponUuid: weapon.uuid,
        amount
      })
    }
    const options = {
      callbackUuid: weapon.uuid,
      callbackContext: CoC7Burn.context(actor, amount)
    }
    if (actor.hasPlayerOwner) {
      // The player rolls their own investigator's Luck with the card's Roll button, whatever the world setting and whichever client posts the card
      options.forceStandby = true
      // A player sees their own investigator's Luck roll whatever the Keeper's chat mode, since the Keeper's client makes every hit's roll (diary decision 2026-12-06: an investigator's Burn Luck card public)
      options.messageMode = CHAT_MESSAGE_MODE.PUBLIC
    } else {
      // An NPC's roll is the Keeper's, made at once and not held for the Keeper to release
      options.preventStandby = true
    }
    await actor.attributeCheck('lck', true, options)
    return true
  }

  /**
   * Set the actor alight: an effect with Foundry's burning status, named and drawn as that status, whose first burn is amount; an actor already burning gets no second fire
   * @param {Document} actor
   * @param {int} amount
   * @param {object} options
   * @param {string|null} options.messageId the Luck card whose failure lit it
   * @returns {Promise<boolean>} whether the actor was set alight
   */
  static async light (actor, amount, { messageId = null } = {}) {
    amount = parseInt(amount, 10)
    if (!actor || !(amount >= 0) || CoC7Burn.isBurning(actor)) {
      return false
    }
    const status = CONFIG.statusEffects.find(s => s.id === 'burning')
    const data = {
      name: game.i18n.localize(status?.name ?? 'EFFECT.StatusBurning'),
      img: status?.img ?? 'icons/svg/fire.svg',
      statuses: ['burning']
    }
    // Foundry 14's token draws an effect with no duration only where its icon is shown always (diary decision 2026-12-09: Burning shown on the token in Foundry 14)
    /* // FoundryVTT V13 */
    if (typeof CONST.ACTIVE_EFFECT_SHOW_ICON?.ALWAYS !== 'undefined') {
      data.showIcon = CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS
    }
    foundry.utils.setProperty(data, 'flags.' + FOLDER_ID + '.burn', { amount, burns: 0, messageId, combatId: null, round: null })
    await actor.createEmbeddedDocuments('ActiveEffect', [data])
    return true
  }

  /**
   * The reports Burn is handling, keyed by actor uuid, each the end of that actor's queue
   */
  static #queues = new Map()

  /**
   * A Luck card's result reported to the weapon: each card's latest result counts, recorded on the actor by message id; an actor's reports are handled one at a time, in the order they came, since a card is reported when it is posted and again on each update, and two handled together would both find the actor not yet burning (diary decision 2026-12-06: an actor's Luck results handled one at a time)
   * @param {object} options
   * @param {Document} options.actor the actor that rolled
   * @param {string} options.callbackContext
   * @param {boolean} options.isSuccess
   * @param {string} options.messageId
   * @returns {Promise<boolean>} whether the context was Burn's
   */
  static async checkResult ({ actor, callbackContext, isSuccess, messageId }) {
    return await CoC7Utilities.queued(CoC7Burn.#queues, actor?.uuid ?? '', () => CoC7Burn.#checkResult({ actor, callbackContext, isSuccess, messageId }))
  }

  /**
   * Handle one report of a Luck card's result
   * @param {object} options
   * @param {Document} options.actor the actor that rolled
   * @param {string} options.callbackContext
   * @param {boolean} options.isSuccess
   * @param {string} options.messageId
   * @returns {Promise<boolean>} whether the context was Burn's
   */
  static async #checkResult ({ actor, callbackContext, isSuccess, messageId }) {
    const request = CoC7Burn.parseContext(callbackContext)
    if (!request) {
      return false
    }
    // Only the actor's own roll counts, not one made for another actor
    if (!actor || actor.uuid !== request.actorUuid) {
      return true
    }
    const result = (isSuccess ? 'success' : 'failure')
    const results = foundry.utils.deepClone(actor.getFlag(FOLDER_ID, 'burnResults') ?? {})
    // A card reported again with the result already acted on does nothing, so a fire someone put out is not lit again
    if (results[messageId]?.result === result) {
      return true
    }
    if (result === 'failure') {
      // A failure that finds the actor burning lights nothing, and is recorded as covered by the card whose fire it found, null for a fire no Burn card lit
      const fire = actor.effects.find(e => e.active && e.statuses?.has('burning'))
      results[messageId] = { result, amount: request.amount, coveredBy: (fire ? (fire.getFlag(FOLDER_ID, 'burn')?.messageId ?? null) : null) }
      await actor.setFlag(FOLDER_ID, 'burnResults', { [messageId]: results[messageId] })
      if (!fire) {
        await CoC7Burn.light(actor, request.amount, { messageId })
      }
      return true
    }
    results[messageId] = { result, amount: request.amount, coveredBy: null }
    await actor.setFlag(FOLDER_ID, 'burnResults', { [messageId]: results[messageId] })
    // A failure this card lit, turned into a success, puts that fire out; a failure that fire covered then lights its own, and the fire's other covered failures pass to the new fire, so a failure recorded before a fire was put out by hand never relights (diary decision 2026-12-06: only a failure the fire covered relights)
    const lit = actor.effects.filter(e => e.getFlag(FOLDER_ID, 'burn')?.messageId === messageId)
    if (lit.length) {
      await actor.deleteEmbeddedDocuments('ActiveEffect', lit.map(e => e.id))
      const covered = Object.keys(results).filter(id => id !== messageId && results[id].result === 'failure' && results[id].coveredBy === messageId)
      if (covered.length) {
        const [next, ...rest] = covered
        const changes = { [next]: { ...results[next], coveredBy: null } }
        for (const id of rest) {
          changes[id] = { ...results[id], coveredBy: next }
        }
        await actor.setFlag(FOLDER_ID, 'burnResults', changes)
        await CoC7Burn.light(actor, results[next].amount, { messageId: next })
      }
    }
    return true
  }

  /**
   * A combatant's turn starts, on the active Gamemaster's client: each of its actor's enabled Burn effects deals its burn, armour ignored, doubling each time, at most once a round; a skipped turn still burns (diary decision 2026-12-06: the turn-start burn in the Combat document)
   * @param {Document} combat
   * @param {Document} combatant
   * @param {object} context
   * @param {int} context.round
   */
  static async startTurn (combat, combatant, { round }) {
    const actor = combatant?.actor
    if (!actor) {
      return
    }
    for (const effect of actor.effects) {
      const state = effect.getFlag(FOLDER_ID, 'burn')
      if (!state || !effect.active || !effect.statuses?.has('burning')) {
        continue
      }
      // A turn stepped back and forward again, or the order changed, burns no second time in a round
      if (state.combatId === combat.id && state.round >= round) {
        continue
      }
      const damage = state.amount * (2 ** state.burns)
      await effect.setFlag(FOLDER_ID, 'burn', { ...state, burns: state.burns + 1, combatId: combat.id, round })
      await actor.dealDamage(damage, { ignoreArmor: true, taken: true })
    }
  }
}
