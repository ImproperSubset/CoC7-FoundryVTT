import { FOLDER_ID } from '../constants.js'
import CoC7DicePool from './dice-pool.js'
import CoC7SystemSocket from './system-socket.js'
import CoC7Utilities from './utilities.js'

// The development phase rolled on chat cards: the Keeper's dialog lists each player's assigned character with its ticked skills and takes Sanity awards, and confirming posts a public message and whispers each investigator one card, a Roll button for each ticked skill and award, which its owners or the Keeper press; each roll is made whole, once, by one client that can update the card (diary decision 2026-12-11: the development phase rolled on chat cards)
export default class CoC7DevelopmentPhase {
  /**
   * The rows started on this client and not yet saved, so a doubled click or request rolls once
   */
  static #pending = new Set()

  /**
   * The cards being rolled on this client, keyed by message id, each the end of that card's queue
   */
  static #queues = new Map()

  /**
   * Is the development phase rolled on chat cards, the Game Rules setting's default
   * @returns {boolean}
   */
  static onChatCards () {
    return game.settings.get(FOLDER_ID, 'developmentPhase') === 'cards'
  }

  /**
   * Do the sheets offer upstream's development controls, its Development Phase button, clickable ticked skills and Luck recovery: only where the phase is rolled from the sheets and the Keeper's switch is on; with chat cards they show what they show with the switch off, whatever it holds, so a world that left it on shows none
   * @returns {boolean}
   */
  static sheetsOfferPhase () {
    return game.settings.get(FOLDER_ID, 'developmentEnabled') && !CoC7DevelopmentPhase.onChatCards()
  }

  /**
   * Each player's assigned character, once
   * @returns {Array<Document>}
   */
  static investigators () {
    const actors = []
    for (const user of game.users.players) {
      if (user.character && !actors.includes(user.character)) {
        actors.push(user.character)
      }
    }
    return actors
  }

  /**
   * An actor's skills ticked for development, by name
   * @param {Document} actor
   * @returns {Array<object>} [{ id, uuid, name, value }]
   */
  static ticked (actor) {
    return actor.items.filter(item => item.type === 'skill' && item.system.flags?.developement).map(item => ({ id: item.id, uuid: item.uuid, name: item.name, value: item.system.value })).sort(CoC7Utilities.sortByNameKey)
  }

  /**
   * The awards the Keeper entered: a row left empty is dropped, and a row whose formula Foundry cannot roll is refused; a constant such as 5 is a fixed award
   * @param {Array<object>} rows [{ reason, formula }]
   * @returns {object} { awards, invalid } the awards, and each refused row's formula, or its reason where it has no formula
   */
  static awards (rows) {
    const awards = []
    const invalid = []
    for (const row of rows) {
      const reason = String(row.reason ?? '').trim()
      const formula = String(row.formula ?? '').trim()
      if (reason === '' && formula === '') {
        continue
      }
      if (formula === '' || !Roll.validate(formula)) {
        invalid.push(formula || reason)
      } else {
        awards.push({ reason, formula })
      }
    }
    return { awards, invalid }
  }

  /**
   * The Keeper's dialog: each player's assigned character with its ticked skills, the Sanity awards, a plus button adding one, and the confirmation; a formula Foundry cannot roll is refused, and the dialog opened again with what was entered
   * @param {Array<object>} entered the award rows to show, [{ reason, formula }]
   */
  static async open (entered = []) {
    const actors = CoC7DevelopmentPhase.investigators()
    const content = await foundry.applications.handlebars.renderTemplate('systems/' + FOLDER_ID + '/templates/apps/development-phase.hbs', {
      investigators: actors.map(actor => ({ name: actor.name, skills: CoC7DevelopmentPhase.ticked(actor) })),
      awards: entered
    })
    const buttons = [{
      action: 'cancel',
      label: 'CoC7.Cancel',
      icon: 'fa-solid fa-ban'
    }]
    if (actors.length) {
      buttons.push({
        action: 'confirm',
        label: 'CoC7.DevelopmentPhaseConfirm',
        icon: 'fa-solid fa-check',
        default: true,
        callback: (event, button) => [...button.form.querySelectorAll('.development-award')].map(row => ({ reason: row.querySelector('input[name="reason"]').value, formula: row.querySelector('input[name="formula"]').value }))
      })
    }
    const rows = await foundry.applications.api.DialogV2.wait({
      window: {
        title: 'CoC7.DevPhase'
      },
      classes: ['development-phase-dialog'],
      position: {
        width: 480
      },
      content,
      buttons,
      rejectClose: false,
      render: (event, dialog) => {
        const element = dialog.element ?? dialog
        element.querySelector('[data-development-add-award]')?.addEventListener('click', () => {
          const row = element.querySelector('.development-award-blank').cloneNode(true)
          row.classList.replace('development-award-blank', 'development-award')
          row.hidden = false
          element.querySelector('.development-awards').append(row)
          row.querySelector('input[name="reason"]').focus()
        })
      }
    })
    if (!Array.isArray(rows)) {
      return
    }
    const { awards, invalid } = CoC7DevelopmentPhase.awards(rows)
    if (invalid.length) {
      ui.notifications.error(game.i18n.format('CoC7.DevelopmentPhaseAwardInvalid', { formula: invalid.join(', ') }))
      await CoC7DevelopmentPhase.open(rows)
      return
    }
    await CoC7DevelopmentPhase.begin(actors, awards)
  }

  /**
   * Begin the phase: the public message naming each award and its reason, then for each investigator its records of Sanity lost to each kind of monster reduced as upstream's phase reduces them, and its card
   * @param {Array<Document>} actors
   * @param {Array<object>} awards [{ reason, formula }]
   */
  static async begin (actors, awards) {
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker(),
      content: await foundry.applications.handlebars.renderTemplate('systems/' + FOLDER_ID + '/templates/chat/development-phase.hbs', {
        awards: awards.map(award => game.i18n.format('CoC7.DevelopmentPhaseAwardLine', { reason: award.reason, formula: award.formula }))
      })
    })
    for (const actor of actors) {
      const sanityLossEvents = actor.reducedSanityLossEvents()
      if (sanityLossEvents) {
        await actor.update({ 'system.sanityLossEvents': sanityLossEvents })
      }
      await CoC7DevelopmentPhase.post(actor, awards)
    }
  }

  /**
   * Whisper an investigator's card to its owners and the Keeper: a row for each ticked skill, then one for each award
   * @param {Document} actor
   * @param {Array<object>} awards [{ reason, formula }]
   */
  static async post (actor, awards) {
    const rows = [
      ...CoC7DevelopmentPhase.ticked(actor).map(skill => ({ key: 'skill.' + skill.id, kind: 'skill', uuid: skill.uuid, name: skill.name, value: skill.value, rolled: false })),
      ...awards.map((award, index) => ({ key: 'award.' + index, kind: 'award', name: award.reason, formula: award.formula, rolled: false }))
    ]
    const load = { as: 'CoC7DevelopmentCard', actorUuid: CoC7Utilities.getActorUuid(actor), rows }
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      whisper: game.users.filter(user => user.isGM || actor.testUserPermission(user, CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER)).map(user => user.id),
      content: await CoC7DevelopmentPhase.#content(actor, load),
      flags: { [FOLDER_ID]: { load } }
    })
  }

  /**
   * A row's label
   * @param {object} row
   * @returns {string}
   */
  static #label (row) {
    switch (row.kind) {
      case 'skill':
        return game.i18n.format('CoC7.DevelopmentRollSkill', { skill: row.name, value: row.value })
      case 'mastery':
        return game.i18n.format('CoC7.DevelopmentRollMastery', { skill: row.name })
      case 'award':
        return game.i18n.format('CoC7.DevelopmentRollAward', { reason: row.name, formula: row.formula })
    }
    return row.name
  }

  /**
   * A row's button, which begins with Roll as the system's other roll buttons do (diary decision 2026-12-11: the development card's results shown as the standard cards show theirs)
   * @param {object} row
   * @returns {string}
   */
  static #button (row) {
    if (row.kind === 'skill') {
      return game.i18n.format('CoC7.AskRoll', { name: row.name, value: row.value })
    }
    return game.i18n.format('CoC7.DevelopmentRoll', { roll: CoC7DevelopmentPhase.#label(row) })
  }

  /**
   * The card's content, drawn from its saved rows
   * @param {Document|null} actor
   * @param {object} load
   * @returns {Promise<string>}
   */
  static async #content (actor, load) {
    return await foundry.applications.handlebars.renderTemplate('systems/' + FOLDER_ID + '/templates/chat/development-card.hbs', {
      actorUuid: load.actorUuid,
      intro: game.i18n.format('CoC7.DevelopmentCardIntro', { name: actor?.name ?? '' }),
      rows: load.rows.map(row => ({ key: row.key, rolled: row.rolled, label: (row.rolled ? CoC7DevelopmentPhase.#label(row) : CoC7DevelopmentPhase.#button(row)) }))
    })
  }

  /**
   * Render Chat Message: the Roll buttons kept for the Keeper and the users who can update the investigator, and removed for any other
   * @param {Document} message
   * @param {HTMLElement} html
   */
  static async _onRenderMessage (message, html) {
    const actor = await CoC7Utilities.getActorFromUuid(message.flags[FOLDER_ID].load.actorUuid)
    const buttons = html.querySelectorAll('button[data-development-row]')
    if (actor && (game.user.isGM || actor.canUserModify(game.user, 'update'))) {
      buttons.forEach(button => button.addEventListener('click', event => CoC7DevelopmentPhase.request(message, event.currentTarget.dataset.developmentRow)))
    } else {
      buttons.forEach(button => button.remove())
    }
  }

  /**
   * Ask for a row's roll: a user who can update the card makes it whole, the roll, its effect on the investigator and the card's record; any other has the Keeper make it, and with no Keeper connected nothing is rolled
   * @param {Document} message
   * @param {string} key the row's
   */
  static async request (message, key) {
    if (message.canUserModify(game.user, 'update')) {
      await CoC7DevelopmentPhase.once(message.id, key)
    } else {
      CoC7SystemSocket.requestKeeperAction({ type: 'developmentRoll', messageId: message.id, key })
    }
  }

  /**
   * Roll a card's row once: a request for a row already under way on this client is dropped, and the card's record of the row rolled stops any later one
   * @param {string} messageId
   * @param {string} key
   */
  static async once (messageId, key) {
    const pending = messageId + '|' + key
    if (CoC7DevelopmentPhase.#pending.has(pending)) {
      return
    }
    CoC7DevelopmentPhase.#pending.add(pending)
    try {
      await CoC7Utilities.queued(CoC7DevelopmentPhase.#queues, messageId, () => CoC7DevelopmentPhase.#roll(messageId, key))
    } finally {
      CoC7DevelopmentPhase.#pending.delete(pending)
    }
  }

  /**
   * Roll a row not yet rolled, and save the card with it rolled and any mastery row it brings
   * @param {string} messageId
   * @param {string} key
   */
  static async #roll (messageId, key) {
    const message = game.messages.get(messageId)
    const load = message?.flags[FOLDER_ID]?.load
    if (load?.as !== 'CoC7DevelopmentCard') {
      return
    }
    const row = load.rows.find(row => row.key === key)
    const actor = await CoC7Utilities.getActorFromUuid(load.actorUuid)
    if (!row || row.rolled || !actor) {
      return
    }
    const rows = load.rows.map(other => (other.key === key ? { ...other, rolled: true } : other))
    switch (row.kind) {
      case 'skill':
        {
          const mastery = await CoC7DevelopmentPhase.#rollSkill(actor, row)
          if (mastery) {
            rows.push(mastery)
          }
        }
        break
      case 'mastery':
        await CoC7DevelopmentPhase.#rollMastery(actor, row)
        break
      case 'award':
        await CoC7DevelopmentPhase.#rollAward(actor, row)
        break
    }
    const saved = { ...load, rows }
    await message.update({
      content: await CoC7DevelopmentPhase.#content(actor, saved),
      flags: { [FOLDER_ID]: { load: saved } }
    })
  }

  /**
   * A ticked skill's development roll, the Keeper Rulebook's, p. 94, as developSkills makes it, its 2D6 Sanity for a first mastery left to a row of its own, and its result posted to everyone with its rolls
   * @param {Document} actor
   * @param {object} row
   * @returns {Promise<object|null>} the mastery row it brings
   */
  static async #rollSkill (actor, row) {
    const development = await actor.developSkills([row.uuid], false, { rollMastery: false })
    const messageRow = development.messageRows[0]
    // The tick taken off by hand since the card was sent: nothing to roll
    if (!messageRow) {
      return null
    }
    await ChatMessage.create(await actor.developSkillMessageData(messageRow, development.rolls))
    if (development.updateEmbeddedItems.length > 0) {
      await actor.updateEmbeddedDocuments('Item', development.updateEmbeddedItems)
    }
    if (messageRow.master) {
      return { key: 'mastery.' + row.key, kind: 'mastery', name: messageRow.name, value: messageRow.value + messageRow.augment, rolled: false }
    }
    return null
  }

  /**
   * A first mastery's 2D6, Keeper Rulebook p. 167, raising Sanity as the sheets' phase does, within its maximum
   * @param {Document} actor
   * @param {object} row
   */
  static async #rollMastery (actor, row) {
    await CoC7DevelopmentPhase.#adjustSanity(actor, await CoC7DicePool.rollImprovement('2D6'), roll => '<div class="coc7-upgrade-success">' + game.i18n.format('CoC7.SanGained', {
      results: roll.dice[0].values.join(' + '),
      sanGained: roll.total,
      skill: row.name,
      skillValue: row.value
    }) + '</div>')
  }

  /**
   * An award's roll, raising or lowering Sanity by its total as a plain adjustment, within 0 and the maximum: no loss taken, so no day's loss, no INT roll or insanity, and no talent or Luck offered
   * @param {Document} actor
   * @param {object} row
   */
  static async #rollAward (actor, row) {
    await CoC7DevelopmentPhase.#adjustSanity(actor, await new Roll(row.formula).evaluate(), (roll, amount) => '<div class="coc7-chat-gap">' + game.i18n.format((amount < 0 ? 'CoC7.DevelopmentAwardLowered' : 'CoC7.DevelopmentAwardRaised'), {
      name: foundry.utils.escapeHTML(actor.name),
      reason: foundry.utils.escapeHTML(row.name),
      amount: Math.abs(amount)
    }) + '</div>')
  }

  /**
   * Change Sanity by a roll's total, its fraction dropped, through setSan's plain adjustment, and post the result to everyone with its roll, its dice in Foundry's block, a constant having none (diary decision 2026-12-11: the development card's results shown as the standard cards show theirs)
   * @param {Document} actor
   * @param {Roll} roll evaluated
   * @param {Function} content given the roll and the whole points applied, the message's content
   */
  static async #adjustSanity (actor, roll, content) {
    // Sanity is whole points: a formula that divides, such as 1D6/2, has its amount rounded down (diary decision 2026-12-11: a development award rounded down to whole points)
    const amount = Math.sign(roll.total) * Math.floor(Math.abs(roll.total))
    await actor.setSan(parseInt(actor.system.attribs.san.value ?? 0, 10) + amount, { adjust: true })
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      rolls: [roll],
      content: content(roll, amount) + (roll.isDeterministic ? '' : await roll.render())
    })
  }
}
