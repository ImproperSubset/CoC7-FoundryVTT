import { FOLDER_ID, STATUS_EFFECTS } from '../constants.js'
import CoC7HangingOn from './hanging-on.js'
import CoC7SystemSocket from './system-socket.js'
import CoC7Utilities from './utilities.js'

// Pulp Cthulhu pp. 60-61, Spending Luck: three spends offered on the card at the moment of the consequence they answer, the damage card, each damage result on the ranged card and the CON card, the sheet's buttons kept (diary decision 2026-12-09: Pulp Luck spends offered on the cards)
export default class CoC7PulpLuckSpends {
  /**
   * The spends started on this client and not yet saved, so a doubled click or request spends once
   */
  static #pending = new Set()

  /**
   * Each spend's world setting and name
   * @returns {object}
   */
  static get SPENDS () {
    return {
      avoidUnconsciousness: {
        setting: 'pulpRuleLuckUnconsciousness',
        name: 'CoC7.Settings.PulpRules.LuckUnconsciousness.Name'
      },
      heal: {
        setting: 'pulpRuleLuckHeal',
        name: 'CoC7.Settings.PulpRules.LuckHeal.Name'
      },
      avoidDeath: {
        setting: 'pulpRuleLuckAvoidDeath',
        name: 'CoC7.Settings.PulpRules.LuckAvoidDeath.Name'
      }
    }
  }

  /**
   * The actor's Luck
   * @param {Document} actor
   * @returns {int}
   */
  static luck (actor) {
    return parseInt(actor.system.attribs.lck.value ?? 0, 10) || 0
  }

  /**
   * The Luck a spend costs the actor now: Avoid Unconsciousness its doubling cost, as the sheet's button keeps it; It's Only a Scratch 20; Avoid Certain Death all the actor's Luck, 30 at least. Pulp Cthulhu pp. 60-61
   * @param {Document} actor
   * @param {string} spend
   * @returns {int}
   */
  static cost (actor, spend) {
    switch (spend) {
      case 'avoidUnconsciousness':
        return parseInt(actor.system.config?.luckAvoidUnconsciousness ?? 1, 10) || 1
      case 'heal':
        return 20
      case 'avoidDeath':
        return Math.max(30, CoC7PulpLuckSpends.luck(actor))
    }
    return Infinity
  }

  /**
   * Has the actor the Luck for the spend
   * @param {Document} actor
   * @param {string} spend
   * @returns {boolean}
   */
  static canAfford (actor, spend) {
    return CoC7PulpLuckSpends.luck(actor) >= CoC7PulpLuckSpends.cost(actor, spend)
  }

  /**
   * Is the actor below its maximum hit points, so It's Only a Scratch has hit points to give back: a hero healed to the maximum since the hit is not offered 20 Luck for nothing (diary decision 2026-12-09: It's Only a Scratch offered below maximum hit points)
   * @param {Document} actor
   * @returns {boolean}
   */
  static isHurt (actor) {
    return parseInt(actor.system.attribs.hp.value, 10) < parseInt(actor.system.attribs.hp.max, 10)
  }

  /**
   * The spends a card offers the actor for what it applied: each whose setting is on, the actor's type has, not yet made on this card or result, that answers the record, and that the actor has the Luck for. Avoid Unconsciousness answers an Unconscious the card set that still stands, It's Only a Scratch damage dealt where the card set no Dead, the actor holds none and is below its maximum hit points, Avoid Certain Death a Dead the card set that still stands
   * @param {Document|null} actor
   * @param {object} record
   * @param {Array} record.conditions the conditions the card or hit applied that the actor did not hold
   * @param {Array} record.standing those of them still standing, by default those no spend on the card lifted that the actor holds
   * @param {int} record.dealt the damage dealt to the actor
   * @param {Array} record.spent the spends made, { spend, luck, lifted } each
   * @returns {Array} the spends offered, { spend, label } each
   */
  static offered (actor, { conditions = [], standing, dealt = 0, spent = [] } = {}) {
    const offered = []
    const abilities = actor?.system?.luckSpendAbilities ?? []
    if (!abilities.length) {
      return offered
    }
    // What a spend lifted is left out by the record, since the actor's condition field may not yet show it gone (diary decision 2026-12-09: a condition a Pulp Luck spend lifted is not answered again)
    const lifted = spent.flatMap(row => row.lifted ?? [])
    standing = standing ?? conditions.filter(conditionName => !lifted.includes(conditionName) && actor.holdsCondition(conditionName))
    for (const [spend, config] of Object.entries(CoC7PulpLuckSpends.SPENDS)) {
      if (!abilities.includes(config.setting) || !game.settings.get(FOLDER_ID, config.setting) || spent.some(row => row.spend === spend)) {
        continue
      }
      let answers = false
      switch (spend) {
        case 'avoidUnconsciousness':
          answers = standing.includes(STATUS_EFFECTS.unconscious)
          break
        case 'heal':
          // Pulp Cthulhu p. 61: "may bring a hero back from the brink of death", not from death itself, which is Avoid Certain Death's (diary decision 2026-12-09: It's Only a Scratch brings a hero back from zero)
          answers = dealt > 0 && !conditions.includes(STATUS_EFFECTS.dead) && !actor.holdsCondition(STATUS_EFFECTS.dead) && CoC7PulpLuckSpends.isHurt(actor)
          break
        case 'avoidDeath':
          answers = standing.includes(STATUS_EFFECTS.dead)
          break
      }
      if (answers && CoC7PulpLuckSpends.canAfford(actor, spend)) {
        offered.push({
          spend,
          label: CoC7PulpLuckSpends.label(actor, spend)
        })
      }
    }
    return offered
  }

  /**
   * The spend's button text, the sheet's own
   * @param {Document} actor
   * @param {string} spend
   * @returns {string}
   */
  static label (actor, spend) {
    switch (spend) {
      case 'avoidUnconsciousness':
        return game.i18n.format('CoC7.UseLuckForAvoidUnconsciousness', { luck: CoC7PulpLuckSpends.cost(actor, spend) })
      case 'heal':
        return game.i18n.localize('CoC7.UseLuckForHeal')
      case 'avoidDeath':
        return game.i18n.format('CoC7.UseLuckForAvoidDeath', { luck: CoC7PulpLuckSpends.cost(actor, spend) })
    }
    return ''
  }

  /**
   * The lines a card shows for the spends made on it
   * @param {Array} spent { spend, luck, lifted } each
   * @returns {Array}
   */
  static spentLines (spent = []) {
    return spent.filter(row => typeof CoC7PulpLuckSpends.SPENDS[row.spend] !== 'undefined').map(row => game.i18n.format('CoC7.PulpLuckSpent', {
      name: game.i18n.localize(CoC7PulpLuckSpends.SPENDS[row.spend].name),
      luck: row.luck
    }))
  }

  /**
   * Make the spend on the actor: its Luck, its hit points and the conditions it answers, as Pulp Cthulhu pp. 60-61 set them. Avoid Unconsciousness removes any Unconscious, Dying staying, doubles its next cost and sets Hanging On where the actor lacks it, the hero conscious until the start of their next turn (diary decision 2026-12-09: Hanging On to consciousness), so it pays the turn's card left unpaid (diary decision 2026-12-09: a spend on another card pays the turn's card); It's Only a Scratch heals 1D6, never above the maximum, and where that lifts the actor above zero removes Dying and the Unconscious the card set, and the Hanging On that held off that Unconscious where the card's own Avoid Unconsciousness lifted it (diary decision 2026-12-09: It's Only a Scratch ends the Hanging On of its own hit); Avoid Certain Death spends all Luck, heals 1D6+1 and removes Dead alone (diary decision 2026-12-09: Avoid Certain Death removes Dead alone)
   * @param {Document} actor
   * @param {string} spend
   * @param {object} options
   * @param {Array} options.conditions the conditions the card applied
   * @param {Array} options.spent the spends the card or result already records, { spend, luck, lifted } each
   * @param {string} options.paying the id of the Hanging On turn card the spend pays, where it is one
   * @returns {Promise<object|false>} the spend as the card records it, { spend, luck, lifted }, lifted the conditions it removed; false where none was made
   */
  static async make (actor, spend, { conditions = [], spent = [], paying = '' } = {}) {
    if (!CoC7PulpLuckSpends.canAfford(actor, spend)) {
      ui.notifications.warn('CoC7.NotEnoughLuck', { localize: true })
      return false
    }
    const luck = (spend === 'avoidDeath' ? CoC7PulpLuckSpends.luck(actor) : CoC7PulpLuckSpends.cost(actor, spend))
    if (await actor.spendLuck(luck) === false) {
      ui.notifications.warn('CoC7.NotEnoughLuck', { localize: true })
      return false
    }
    let lifted = []
    switch (spend) {
      case 'avoidUnconsciousness':
        await actor.update({ 'system.config.luckAvoidUnconsciousness': luck * 2 })
        await CoC7HangingOn.hold(actor)
        // A turn's payment finds the hero conscious
        if (actor.holdsCondition(STATUS_EFFECTS.unconscious)) {
          lifted = [STATUS_EFFECTS.unconscious]
        }
        break
      case 'heal':
        {
          const hp = await CoC7PulpLuckSpends.#heal(actor, '1D6', 'CoC7.Settings.PulpRules.LuckHeal.Name')
          if (hp > 0) {
            lifted = [STATUS_EFFECTS.dying, STATUS_EFFECTS.unconscious].filter(conditionName => (conditionName === STATUS_EFFECTS.dying || conditions.includes(conditionName)) && actor.holdsCondition(conditionName))
            if (spent.some(row => row.spend === 'avoidUnconsciousness' && (row.lifted ?? []).includes(STATUS_EFFECTS.unconscious))) {
              await CoC7HangingOn.release(actor)
            }
          }
        }
        break
      case 'avoidDeath':
        await CoC7PulpLuckSpends.#heal(actor, '1D6+1', 'CoC7.Settings.PulpRules.LuckAvoidDeath.Name')
        lifted = [STATUS_EFFECTS.dead]
        break
    }
    if (lifted.length) {
      await actor.conditionsUnset(lifted)
    }
    const made = { spend, luck, lifted }
    if (spend === 'avoidUnconsciousness') {
      await CoC7HangingOn.paidElsewhere(actor, made, paying)
    }
    return made
  }

  /**
   * Heal the actor by a roll, posting the roll as the sheet's buttons do
   * @param {Document} actor
   * @param {string} formula
   * @param {string} flavor
   * @returns {Promise<int>} the hit points after
   */
  static async #heal (actor, formula, flavor) {
    const roll = await new Roll(formula, {}, { flavor: game.i18n.localize(flavor) }).roll()
    const hp = await actor.setHp(parseInt(roll.total, 10) + parseInt(actor.system.attribs.hp.value, 10))
    await roll.toMessage({ content: '', speaker: ChatMessage.getSpeaker({ actor }) })
    return hp
  }

  /**
   * Make a card's spend once: a request for a spend already under way on this client is dropped, and the card checks its own record for one already made
   * @param {object} request
   * @param {string} request.messageId
   * @param {string} request.actorUuid
   * @param {string} request.spend
   * @param {string|int} request.offset the damage result on a ranged card
   * @param {Function} make the card's own, which makes and records the spend
   */
  static async once (request, make) {
    const key = [request.messageId, request.actorUuid, request.offset, request.spend].join('|')
    if (CoC7PulpLuckSpends.#pending.has(key)) {
      return
    }
    CoC7PulpLuckSpends.#pending.add(key)
    try {
      await make()
    } finally {
      CoC7PulpLuckSpends.#pending.delete(key)
    }
  }

  /**
   * Keep a card's spend buttons for the Keeper and the users who can update the actor, and remove them for any other, a trusted viewer included (diary decision 2026-12-09: Pulp Luck spends shown to the hero's owners and the Keeper)
   * @param {Document} message
   * @param {HTMLElement} html
   * @param {Function} make the card's own, given the request, which makes and records the spend
   */
  static async activateButtons (message, html, make) {
    for (const element of html.querySelectorAll('.pulp-luck-spends')) {
      const actor = await CoC7Utilities.getActorFromUuid(element.dataset.actorUuid)
      if (actor && (game.user.isGM || actor.canUserModify(game.user, 'update'))) {
        element.querySelectorAll('button[data-pulp-luck-spend]').forEach((button) => {
          button.addEventListener('click', event => CoC7PulpLuckSpends._onClickEvent(event, message, actor, make))
        })
      } else {
        element.remove()
      }
    }
  }

  /**
   * Click on a spend button, asking for its card's spend
   * @param {ClickEvent} event
   * @param {Document} message
   * @param {Document} actor
   * @param {Function} make the card's own
   */
  static async _onClickEvent (event, message, actor, make) {
    const block = event.currentTarget?.closest('.pulp-luck-spends')
    await CoC7PulpLuckSpends.request(message, actor, {
      messageId: message.id,
      actorUuid: block?.dataset.actorUuid,
      spend: event.currentTarget?.dataset.pulpLuckSpend,
      offset: block?.dataset.offset ?? ''
    }, make)
  }

  /**
   * Ask for a card's spend: a user who can update the card makes the whole spend, Luck, hit points, conditions and the card's record together; any other has the Keeper make it, and with no Keeper connected nothing is spent, so the spend and its record never part (diary decision 2026-12-09: a Pulp Luck spend made by one client that can update the card)
   * @param {Document} message
   * @param {Document} actor
   * @param {object} request { messageId, actorUuid, spend, offset }
   * @param {Function} make the card's own
   */
  static async request (message, actor, request, make) {
    if (!CoC7PulpLuckSpends.canAfford(actor, request.spend)) {
      ui.notifications.warn('CoC7.NotEnoughLuck', { localize: true })
      return
    }
    if (message.canUserModify(game.user, 'update')) {
      await CoC7PulpLuckSpends.once(request, () => make(request))
    } else {
      CoC7SystemSocket.requestKeeperAction({
        type: 'pulpLuckSpend',
        ...request
      })
    }
  }
}
