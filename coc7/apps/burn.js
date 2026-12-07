import { FOLDER_ID } from '../constants.js'
import CoC7Link from './link.js'

// The Burn weapon property's rule, the system's own as Impale's is, so no Burn weapon needs a script of its own (diary decision 2026-12-06: the Burn property built into the system)
export default class CoC7Burn {
  /**
   * The start of each callbackContext Burn's Luck requests carry, so a weapon script matching a bare uuid never acts on Burn's result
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
   * The callbackContext of Burn's Luck request, plain text with no comma or colon as a check link's options need: the prefix, the first burn's amount and the actor's uuid (diary decision 2026-12-06: the burn's amount carried in the check's context)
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
   * weaponHitCoC7 hook: a hit by a weapon with Burn asks the target's owners for Luck, the first burn's amount the least the weapon's normal range damage can roll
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
   * Whisper the actor's owners a Luck check link against catching fire, its result passed to the weapon and from it to Burn
   * @param {object} options
   * @param {Document} options.actor
   * @param {Document} options.weapon the check's callback
   * @param {int} options.amount the first burn's amount should the actor catch fire
   * @returns {Promise<boolean>} whether the request was made
   */
  static async requestLuck ({ actor, weapon, amount }) {
    amount = parseInt(amount, 10)
    if (!actor || weapon?.type !== 'weapon' || !(amount >= 0)) {
      return false
    }
    const link = await CoC7Link.fromDropData({
      check: 'check',
      subtype: 'attribute',
      name: 'lck',
      callbackUuid: weapon.uuid,
      callbackContext: CoC7Burn.context(actor, amount),
      label: game.i18n.localize('CoC7.Luck')
    })
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: weapon.actor ?? undefined }),
      whisper: game.users.filter(u => actor.testUserPermission(u, CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER)).map(u => u.id),
      content: '<p>' + game.i18n.format('CoC7.Burn.CaughtInFlames', { name: actor.name, link: link._createDocumentLink(null) }) + '</p>'
    })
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
    foundry.utils.setProperty(data, 'flags.' + FOLDER_ID + '.burn', { amount, burns: 0, messageId, combatId: null, round: null })
    await actor.createEmbeddedDocuments('ActiveEffect', [data])
    return true
  }

  /**
   * A Luck card's result reported to the weapon: each card's latest result counts, recorded on the actor by message id (diary decision 2026-12-06: the check's result through its callback)
   * @param {object} options
   * @param {Document} options.actor the actor that rolled
   * @param {string} options.callbackContext
   * @param {boolean} options.isSuccess
   * @param {string} options.messageId
   * @returns {Promise<boolean>} whether the context was Burn's
   */
  static async checkResult ({ actor, callbackContext, isSuccess, messageId }) {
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
    results[messageId] = { result, amount: request.amount }
    await actor.setFlag(FOLDER_ID, 'burnResults', { [messageId]: results[messageId] })
    if (result === 'failure') {
      await CoC7Burn.light(actor, request.amount, { messageId })
      return true
    }
    // A failure this card lit, turned into a success, puts that fire out; another card's failure the fire covered then lights its own (diary decision 2026-12-06: a success that puts out its fire lights another failed card's)
    const lit = actor.effects.filter(e => e.getFlag(FOLDER_ID, 'burn')?.messageId === messageId)
    if (lit.length) {
      await actor.deleteEmbeddedDocuments('ActiveEffect', lit.map(e => e.id))
      const other = Object.keys(results).find(id => id !== messageId && results[id].result === 'failure')
      if (other) {
        await CoC7Burn.light(actor, results[other].amount, { messageId: other })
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
      await actor.dealDamage(damage, { ignoreArmor: true })
    }
  }
}
