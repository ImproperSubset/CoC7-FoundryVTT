import { FOLDER_ID, STATUS_EFFECTS } from '../constants.js'
import CoC7PulpLuckSpends from './pulp-luck-spends.js'
import CoC7Utilities from './utilities.js'

// Pulp Cthulhu p. 61, Avoiding Unconsciousness: a hero who spent Luck to stay conscious holds Hanging On, a status effect with no condition field, and pays the doubled cost at the start of each of their turns in a combat or falls unconscious (diary decision 2026-12-09: Hanging On to consciousness)
export default class CoC7HangingOn {
  /**
   * The cards being paid or lapsed on this client, keyed by message id, each the end of that card's queue
   */
  static #queues = new Map()

  /**
   * The status's id
   * @returns {string}
   */
  static get STATUS () {
    return 'hangingOn'
  }

  /**
   * The actor's enabled Hanging On effect
   * @param {Document|null} actor
   * @returns {Document|undefined}
   */
  static effect (actor) {
    return actor?.effects?.find(e => e.active && e.statuses?.has(CoC7HangingOn.STATUS))
  }

  /**
   * Does the actor hold Hanging On
   * @param {Document|null} actor
   * @returns {boolean}
   */
  static isHangingOn (actor) {
    return typeof CoC7HangingOn.effect(actor) !== 'undefined'
  }

  /**
   * Is Avoid Unconsciousness's setting on, for an actor whose type has the spend
   * @param {Document|null} actor
   * @returns {boolean}
   */
  static isOn (actor) {
    return (actor?.system?.luckSpendAbilities ?? []).includes(CoC7PulpLuckSpends.SPENDS.avoidUnconsciousness.setting) && game.settings.get(FOLDER_ID, CoC7PulpLuckSpends.SPENDS.avoidUnconsciousness.setting)
  }

  /**
   * Set Hanging On on the actor where it lacks it: an effect with the system's hangingOn status, named and drawn as that status, its flags the turn start that last asked for a payment and its card, none yet
   * @param {Document} actor
   * @returns {Promise<boolean>} whether it was set
   */
  static async hold (actor) {
    if (!actor || CoC7HangingOn.isHangingOn(actor)) {
      return false
    }
    const status = CONFIG.statusEffects.find(s => s.id === CoC7HangingOn.STATUS)
    const data = {
      name: game.i18n.localize(status?.name ?? 'CoC7.HangingOn'),
      img: status?.img ?? 'systems/' + FOLDER_ID + '/assets/game-icons/lorc/hand.svg',
      statuses: [CoC7HangingOn.STATUS]
    }
    // Foundry 14's token draws an effect with no duration only where its icon is shown always (diary decision 2026-12-09: Burning shown on the token in Foundry 14)
    /* // FoundryVTT V13 */
    if (typeof CONST.ACTIVE_EFFECT_SHOW_ICON?.ALWAYS !== 'undefined') {
      data.showIcon = CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS
    }
    foundry.utils.setProperty(data, 'flags.' + FOLDER_ID + '.hangingOn', { combatId: null, round: null, messageId: null })
    await actor.createEmbeddedDocuments('ActiveEffect', [data])
    return true
  }

  /**
   * Remove the actor's Hanging On, which resets its cost on this client
   * @param {Document} actor
   * @returns {Promise<boolean>} whether it held any
   */
  static async release (actor) {
    const effects = actor.effects.filter(e => e.statuses?.has(CoC7HangingOn.STATUS))
    if (effects.length) {
      await actor.deleteEmbeddedDocuments('ActiveEffect', effects.map(e => e.id))
    }
    return effects.length > 0
  }

  /**
   * The combatant's actor where its turn events concern Hanging On: it holds Hanging On, and Avoid Unconsciousness's setting is on
   * @param {Document} combatant
   * @returns {object|null} { actor, effect, state }, state the effect's flags
   */
  static #turnHolder (combatant) {
    const actor = combatant?.actor
    const effect = CoC7HangingOn.effect(actor)
    if (!effect || !CoC7HangingOn.isOn(actor)) {
      return null
    }
    return { actor, effect, state: effect.getFlag(FOLDER_ID, 'hangingOn') ?? {} }
  }

  /**
   * A combatant's turn starts, on the active Gamemaster's client: an actor holding Hanging On, the setting on, at most once a combat round, first lapses where its last card is unpaid, a turn skipped or its end not seen; otherwise is posted the card asking the cost, which lapses at once where the actor has not the Luck for it
   * @param {Document} combat
   * @param {Document} combatant
   * @param {object} context
   * @param {int} context.round
   */
  static async startTurn (combat, combatant, { round }) {
    const held = CoC7HangingOn.#turnHolder(combatant)
    if (!held) {
      return
    }
    const { actor, effect, state } = held
    // A turn started again in the same round, by a step back and forward or a change of order, asks no second time
    if (state.combatId === combat.id && state.round >= round) {
      return
    }
    const last = game.messages.get(state.messageId ?? '')
    if (last && await CoC7HangingOn.lapse(last)) {
      return
    }
    const canPay = CoC7PulpLuckSpends.canAfford(actor, 'avoidUnconsciousness')
    const messageId = foundry.utils.randomID()
    await effect.setFlag(FOLDER_ID, 'hangingOn', { combatId: combat.id, round, messageId })
    await CoC7HangingOn.#post(actor, messageId, { combatId: combat.id, round, result: (canPay ? '' : 'lapsed') })
    if (!canPay) {
      await CoC7HangingOn.#fall(actor)
    }
  }

  /**
   * A combatant's turn ends, on the active Gamemaster's client: the card its start posted, left unpaid, lapses. A skipped turn's card lapses at the actor's next turn start instead, so a Keeper's Next Round knocks no one out unasked; and an end that leaves the combat at the same round and turn, as Foundry's when the turn order changes, lapses nothing
   * @param {Document} combat
   * @param {Document} combatant
   * @param {object} context
   * @param {int} context.round
   * @param {int} context.turn
   * @param {boolean} context.skipped
   */
  static async endTurn (combat, combatant, { round, turn, skipped }) {
    if (skipped || (combat.round === round && combat.turn === turn)) {
      return
    }
    const state = CoC7HangingOn.#turnHolder(combatant)?.state
    // A hero who began Hanging On during this turn had no card at its start
    if (!state || state.combatId !== combat.id || state.round !== round) {
      return
    }
    const message = game.messages.get(state.messageId ?? '')
    if (message) {
      await CoC7HangingOn.lapse(message)
    }
  }

  /**
   * A combat ends, on the active Gamemaster's client: each combatant's Hanging On is removed, which resets its cost, and no Unconscious is set, a fall after the fight being the Keeper's call; a turn's card left unpaid loses its button (diary decision 2026-12-09: a combat's end removes Hanging On)
   * @param {Document} combat
   */
  static async endCombat (combat) {
    const actors = new Set()
    for (const combatant of combat.combatants ?? []) {
      if (combatant.actor) {
        actors.add(combatant.actor)
      }
    }
    for (const actor of actors) {
      const due = actor.effects.filter(e => e.statuses?.has(CoC7HangingOn.STATUS)).map(e => game.messages.get(e.getFlag(FOLDER_ID, 'hangingOn')?.messageId ?? '')).filter(message => message)
      await CoC7HangingOn.release(actor)
      for (const message of due) {
        await CoC7HangingOn.#queued(message, async message => {
          await CoC7HangingOn.#save(message, {})
        })
      }
    }
  }

  /**
   * The turn's card the actor has not yet paid, the one its Hanging On last posted
   * @param {Document} actor
   * @returns {Document|null}
   */
  static due (actor) {
    const message = game.messages.get(CoC7HangingOn.effect(actor)?.getFlag(FOLDER_ID, 'hangingOn')?.messageId ?? '')
    const load = message?.flags[FOLDER_ID]?.load
    return (load?.as === 'CoC7HangingOn' && load.result === '' ? message : null)
  }

  /**
   * The sheet's Avoid Unconsciousness button: an Unconscious actor makes the spend as on a card, which sets Hanging On; an actor with a turn's card unpaid pays that card; otherwise the cost is spent and doubled, as the button always did
   * @param {Document} actor
   */
  static async sheetSpend (actor) {
    if (actor.holdsCondition(STATUS_EFFECTS.unconscious)) {
      await CoC7PulpLuckSpends.make(actor, 'avoidUnconsciousness')
      return
    }
    const message = CoC7HangingOn.due(actor)
    if (message) {
      await CoC7PulpLuckSpends.request(message, actor, { messageId: message.id, actorUuid: message.flags[FOLDER_ID].load.actorUuid, spend: 'avoidUnconsciousness', offset: '' }, request => CoC7HangingOn.makeLuckSpend(message, request))
      return
    }
    const cost = CoC7PulpLuckSpends.cost(actor, 'avoidUnconsciousness')
    if (CoC7PulpLuckSpends.canAfford(actor, 'avoidUnconsciousness') && await actor.spendLuck(cost) !== false) {
      await actor.update({ 'system.config.luckAvoidUnconsciousness': cost * 2 })
    } else {
      ui.notifications.warn('CoC7.NotEnoughLuck', { localize: true })
    }
  }

  /**
   * Lapse a turn's card left unpaid: the card records the lapse and loses its button, Hanging On is removed, which resets its cost, and Unconscious is set, with no card offering Avoid Unconsciousness on it. Made after any payment of the card under way on this client, and not where the card is paid or the actor no longer holds Hanging On
   * @param {Document} message
   * @returns {Promise<boolean>} whether the card lapsed
   */
  static async lapse (message) {
    return await CoC7HangingOn.#queued(message, async message => {
      const load = message.flags[FOLDER_ID]?.load
      if (load?.as !== 'CoC7HangingOn' || load.result !== '') {
        return false
      }
      const actor = await CoC7Utilities.getActorFromUuid(load.actorUuid)
      if (!CoC7HangingOn.isHangingOn(actor)) {
        return false
      }
      await CoC7HangingOn.#save(message, { result: 'lapsed' })
      await CoC7HangingOn.#fall(actor)
      return true
    })
  }

  /**
   * Pay a turn's card, once, on a client that can update it, made after any lapse of the card under way on this client: refused once the card records a lapse or a payment, or where the actor no longer holds Hanging On; the card saved as it stands where refused, so its button goes
   * @param {Document} message
   * @param {object} request
   * @param {string} request.actorUuid
   * @param {string} request.spend
   */
  static async makeLuckSpend (message, { actorUuid, spend }) {
    await CoC7HangingOn.#queued(message, async message => {
      const load = message.flags[FOLDER_ID]?.load
      if (load?.as !== 'CoC7HangingOn' || load.actorUuid !== actorUuid) {
        return
      }
      const actor = await CoC7Utilities.getActorFromUuid(actorUuid)
      if (spend === 'avoidUnconsciousness' && CoC7HangingOn.#offered(actor, load)) {
        const made = await CoC7PulpLuckSpends.make(actor, spend)
        if (made !== false) {
          await CoC7HangingOn.#save(message, { result: 'paid', luckSpent: (load.luckSpent ?? []).concat([made]) })
          return
        }
      }
      await CoC7HangingOn.#save(message, {})
    })
  }

  /**
   * Render Chat Message: the payment's button kept for the Keeper and the users who can update the actor
   * @param {Document} message
   * @param {HTMLElement} html
   */
  static async _onRenderMessage (message, html) {
    await CoC7PulpLuckSpends.activateButtons(message, html, request => CoC7HangingOn.makeLuckSpend(message, request))
  }

  /**
   * An Active Effect was deleted, on the client that deleted it: losing Hanging On, by its lapse, a combat's end or the Keeper's hand, resets Avoid Unconsciousness's cost, so the next knockout costs 1 Luck
   * @param {Document} effect
   */
  static async _onDeleteEffect (effect) {
    const actor = effect.parent
    if (effect.statuses?.has(CoC7HangingOn.STATUS) && typeof actor?.system?.config?.luckAvoidUnconsciousness !== 'undefined') {
      await actor.update({ 'system.config.luckAvoidUnconsciousness': 1 })
    }
  }

  /**
   * Run fn on the card as it is now saved, once every earlier payment or lapse of the card on this client has finished, so one never reads the card before the other has saved it
   * @param {Document} message
   * @param {Function} fn given the card
   * @returns {Promise<*>} what fn returns
   */
  static async #queued (message, fn) {
    return await CoC7Utilities.queued(CoC7HangingOn.#queues, message.id, () => fn(game.messages.get(message.id) ?? message))
  }

  /**
   * Is the card's payment offered: the card neither paid nor lapsed, the setting on, the actor holding Hanging On and having the Luck
   * @param {Document|null} actor
   * @param {object} load
   * @returns {boolean}
   */
  static #offered (actor, load) {
    return load.result === '' && CoC7HangingOn.isOn(actor) && CoC7HangingOn.isHangingOn(actor) && CoC7PulpLuckSpends.canAfford(actor, 'avoidUnconsciousness')
  }

  /**
   * The actor lets go: Hanging On removed and Unconscious set
   * @param {Document} actor
   */
  static async #fall (actor) {
    await CoC7HangingOn.release(actor)
    await actor.conditionsSet([STATUS_EFFECTS.unconscious])
  }

  /**
   * The card's content, drawn from its saved values and the actor as it is now
   * @param {Document|null} actor
   * @param {object} load
   * @returns {Promise<string>}
   */
  static async #content (actor, load) {
    const name = actor?.name ?? ''
    return await foundry.applications.handlebars.renderTemplate('systems/' + FOLDER_ID + '/templates/chat/hanging-on.hbs', {
      actorUuid: load.actorUuid,
      intro: game.i18n.format('CoC7.HangingOnTurn', { name, luck: load.cost }),
      lapsed: (load.result === 'lapsed' ? game.i18n.format('CoC7.HangingOnLapsed', { name }) : ''),
      luckSpends: (CoC7HangingOn.#offered(actor, load) ? [{ spend: 'avoidUnconsciousness', label: CoC7PulpLuckSpends.label(actor, 'avoidUnconsciousness') }] : []),
      luckSpentLines: CoC7PulpLuckSpends.spentLines(load.luckSpent)
    })
  }

  /**
   * Post a turn's card for the actor, public, so the player sees it whatever the Keeper's chat mode
   * @param {Document} actor
   * @param {string} messageId the id it is made with, already in the actor's Hanging On flags
   * @param {object} options
   * @param {string} options.combatId
   * @param {int} options.round
   * @param {string} options.result '' asking the cost, 'lapsed' where the actor has not the Luck for it
   */
  static async #post (actor, messageId, { combatId, round, result }) {
    const load = {
      as: 'CoC7HangingOn',
      actorUuid: CoC7Utilities.getActorUuid(actor),
      combatId,
      round,
      cost: CoC7PulpLuckSpends.cost(actor, 'avoidUnconsciousness'),
      result,
      luckSpent: []
    }
    await ChatMessage.create({
      _id: messageId,
      speaker: ChatMessage.getSpeaker({ actor }),
      content: await CoC7HangingOn.#content(actor, load),
      flags: { [FOLDER_ID]: { load } }
    }, { keepId: true })
  }

  /**
   * Save the card's values changed, and its content drawn again from them
   * @param {Document} message
   * @param {object} changes
   */
  static async #save (message, changes) {
    const load = { ...message.flags[FOLDER_ID].load, ...changes }
    const actor = await CoC7Utilities.getActorFromUuid(load.actorUuid)
    await message.update({
      content: await CoC7HangingOn.#content(actor, load),
      flags: { [FOLDER_ID]: { load } }
    })
  }
}
