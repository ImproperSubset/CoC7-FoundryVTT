import { FOLDER_ID } from '../constants.js'
import CoC7DicePool from './dice-pool.js'
import CoC7SystemSocket from './system-socket.js'
import CoC7Utilities from './utilities.js'

// The development phase rolled on chat cards: the Keeper's dialog lists each player's assigned character with its ticked skills and takes Sanity awards, and confirming posts a public message and whispers each investigator one card, a Roll button for each ticked skill and award, which its owners or the Keeper press; each roll is made whole, once, by one client that can update the card (diary decision 2026-12-11: the development phase rolled on chat cards); a skill's result carries the buttons for its improvement and its mastery's Sanity, and after each row's result the card is posted again below it with the rows left (diary decision 2026-12-11: the improvement rolled by its own button and the card kept last)
export default class CoC7DevelopmentPhase {
  /**
   * The rolls started on this client and not yet saved, so a doubled click or request rolls once
   */
  static #pending = new Set()

  /**
   * The investigators whose cards and results are being rolled on this client, keyed by the actor's uuid, each the end of that investigator's queue, so two rolls that raise its Sanity or one skill each start from what the other left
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
      ...CoC7DevelopmentPhase.ticked(actor).map(skill => ({ key: 'skill.' + skill.id, kind: 'skill', uuid: skill.uuid, name: skill.name, value: skill.value })),
      ...awards.map((award, index) => ({ key: 'award.' + index, kind: 'award', name: award.reason, formula: award.formula }))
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
   * A row's button, which begins with Roll as the system's other roll buttons do (diary decision 2026-12-11: the development card's results shown as the standard cards show theirs)
   * @param {object} row
   * @returns {string}
   */
  static #button (row) {
    switch (row.kind) {
      case 'skill':
        return game.i18n.format('CoC7.AskRoll', { name: row.name, value: row.value })
      case 'mastery':
        return game.i18n.format('CoC7.DevelopmentRoll', { roll: game.i18n.format('CoC7.DevelopmentRollMastery', { skill: row.name }) })
      case 'award':
        return game.i18n.format('CoC7.DevelopmentRoll', { roll: game.i18n.format('CoC7.DevelopmentRollAward', { reason: row.name, formula: row.formula }) })
    }
    return row.name
  }

  /**
   * The card's content, a button for each of its rows
   * @param {Document|null} actor
   * @param {object} load
   * @returns {Promise<string>}
   */
  static async #content (actor, load) {
    return await foundry.applications.handlebars.renderTemplate('systems/' + FOLDER_ID + '/templates/chat/development-card.hbs', {
      actorUuid: load.actorUuid,
      intro: game.i18n.format('CoC7.DevelopmentCardIntro', { name: actor?.name ?? '' }),
      rows: load.rows.map(row => ({ key: row.key, label: CoC7DevelopmentPhase.#button(row) }))
    })
  }

  /**
   * The data of a skill's result message: what developSkillMessageData gives for the roll as far as it has gone, then the button of the roll due next, laid out as the Sanity check card lays out its own
   * @param {Document} actor
   * @param {object} load { as, actorUuid, uuid, row, due }: the skill's uuid, the skill's row as developSkills gives it with no roll in it and its dice pool as an object, and the roll due next, improvement, mastery or none
   * @param {Array} rolls the message's, the improvement's and the mastery's each marked with its reason
   * @returns {Promise<object>}
   */
  static async #resultData (actor, load, rolls) {
    const rolled = reason => rolls.find(roll => roll.options?.reason === reason)
    const data = await actor.developSkillMessageData({
      ...load.row,
      dicePool: CoC7DicePool.fromObject(load.row.dicePool),
      augmentRoll: rolled('improvement'),
      sanityRoll: rolled('mastery')
    }, rolls)
    if (load.due) {
      const label = (load.due === 'improvement' ? game.i18n.localize('CoC7.RollDevImprovement') : CoC7DevelopmentPhase.#button({ kind: 'mastery', name: load.row.name }))
      data.content += '<div class="owner-and-keeper-block coc7-card-buttons flexrow" data-actor-uuid="' + load.actorUuid + '"><button type="button" data-development-row="' + load.due + '">' + foundry.utils.escapeHTML(label) + '</button></div>'
    }
    data.flags = { [FOLDER_ID]: { load } }
    return data
  }

  /**
   * Render Chat Message: the Roll buttons of a card or a skill's result kept for the Keeper and the users who can update the investigator, and removed for any other
   * @param {Document} message
   * @param {HTMLElement} html
   */
  static async _onRenderMessage (message, html) {
    const actor = await CoC7Utilities.getActorFromUuid(message.flags[FOLDER_ID].load.actorUuid)
    const buttons = html.querySelectorAll('button[data-development-row]')
    if (actor && (game.user.isGM || actor.canUserModify(game.user, 'update'))) {
      buttons.forEach(button => button.addEventListener('click', event => CoC7DevelopmentPhase.request(message, event.currentTarget.dataset.developmentRow)))
    } else {
      buttons.forEach(button => (button.closest('.owner-and-keeper-block') ?? button).remove())
    }
  }

  /**
   * What names a card or a result however often it is posted again: the id of the message it was first posted as
   * @param {Document} message
   * @returns {string}
   */
  static #id (message) {
    return message.flags[FOLDER_ID]?.load?.id ?? message.id
  }

  /**
   * The messages in chat that are the card or result of an id, the newest last: more than one only where a client stopped between posting a card again and removing the one before
   * @param {string} id
   * @returns {Array<Document>}
   */
  static #posted (id) {
    return game.messages.filter(message => CoC7DevelopmentPhase.#id(message) === id).sort((a, b) => a.timestamp - b.timestamp)
  }

  /**
   * Ask for a roll: a user who can update the message makes it whole, the roll, its effect on the investigator and the message's record; any other has the Keeper make it, and with no Keeper connected nothing is rolled
   * @param {Document} message the card, or a skill's result
   * @param {string} key the card's row, or the result's improvement or mastery
   */
  static async request (message, key) {
    const messageId = CoC7DevelopmentPhase.#id(message)
    const { actorUuid } = message.flags[FOLDER_ID].load
    if (message.canUserModify(game.user, 'update')) {
      await CoC7DevelopmentPhase.once({ messageId, actorUuid, key })
    } else {
      CoC7SystemSocket.requestKeeperAction({ type: 'developmentRoll', messageId, actorUuid, key })
    }
  }

  /**
   * Make a roll once: a request for one already under way on this client is dropped, and what the message records stops any later one; a card posted again since the press is found by the id it was first posted as, once the rolls before it are done, the newest where the one it replaces is still there
   * @param {object} options
   * @param {string} options.messageId the id the card or result was first posted as
   * @param {string} options.actorUuid the investigator's
   * @param {string} options.key
   */
  static async once ({ messageId, actorUuid, key }) {
    const pending = messageId + '|' + key
    if (CoC7DevelopmentPhase.#pending.has(pending)) {
      return
    }
    CoC7DevelopmentPhase.#pending.add(pending)
    try {
      await CoC7Utilities.queued(CoC7DevelopmentPhase.#queues, actorUuid, async () => {
        const message = CoC7DevelopmentPhase.#posted(messageId).at(-1)
        switch (message?.flags[FOLDER_ID]?.load?.as) {
          case 'CoC7DevelopmentCard':
            await CoC7DevelopmentPhase.#rollRow(message, key)
            break
          case 'CoC7DevelopmentResult':
            await CoC7DevelopmentPhase.#rollDue(message, key)
            break
        }
      })
    } finally {
      CoC7DevelopmentPhase.#pending.delete(pending)
    }
  }

  /**
   * Roll a card's row, its result posted to everyone, then post the card again below it with the rows left, or not at all where none is
   * @param {Document} message
   * @param {string} key
   */
  static async #rollRow (message, key) {
    const load = message.flags[FOLDER_ID].load
    const row = load.rows.find(row => row.key === key)
    const actor = await CoC7Utilities.getActorFromUuid(load.actorUuid)
    // A card of an earlier release kept its rolled rows, marked rolled
    if (!row || row.rolled || !actor) {
      return
    }
    switch (row.kind) {
      case 'skill':
        await CoC7DevelopmentPhase.#rollSkill(actor, row)
        break
      case 'mastery':
        // On a card of an earlier release only
        await CoC7DevelopmentPhase.#rollMastery(actor, row)
        break
      case 'award':
        await CoC7DevelopmentPhase.#rollAward(actor, row)
        break
    }
    const left = { ...load, id: CoC7DevelopmentPhase.#id(message), rows: load.rows.filter(other => other.key !== key && !other.rolled) }
    const old = CoC7DevelopmentPhase.#posted(left.id)
    // The old card goes last, so a client stopped between the two loses no unrolled award, and with it any such stop left, whose rows may be rolled since (diary decision 2026-12-11: the new development card created before the old is deleted)
    if (left.rows.length) {
      await ChatMessage.create({
        speaker: message.speaker,
        whisper: message.whisper,
        content: await CoC7DevelopmentPhase.#content(actor, left),
        flags: { [FOLDER_ID]: { load: left } }
      })
    }
    for (const card of old) {
      await card.delete()
    }
  }

  /**
   * A ticked skill's development roll, the Keeper Rulebook's, p. 94, as developSkills makes it, its d100 alone, its tick cleared and its result posted to everyone, a success's with the button for its improvement
   * @param {Document} actor
   * @param {object} row
   */
  static async #rollSkill (actor, row) {
    const development = await actor.developSkills([row.uuid], false, { rollImprovement: false })
    const messageRow = development.messageRows[0]
    // The tick taken off by hand since the card was sent: nothing to roll
    if (!messageRow) {
      return
    }
    await ChatMessage.create(await CoC7DevelopmentPhase.#resultData(actor, {
      as: 'CoC7DevelopmentResult',
      actorUuid: CoC7Utilities.getActorUuid(actor),
      uuid: row.uuid,
      row: { ...messageRow, dicePool: messageRow.dicePool.toObject() },
      due: (messageRow.success ? 'improvement' : '')
    }, development.rolls))
    await actor.updateEmbeddedDocuments('Item', development.updateEmbeddedItems)
  }

  /**
   * Make the roll a skill's result has due, its improvement's 1D10 added to the skill as it stands now, or its first mastery's 2D6 Sanity, Keeper Rulebook p. 167, and update the same result with it, the next roll due where the improvement takes the skill to 90% for the first time
   * @param {Document} message
   * @param {string} key improvement or mastery
   */
  static async #rollDue (message, key) {
    const load = message.flags[FOLDER_ID].load
    const actor = await CoC7Utilities.getActorFromUuid(load.actorUuid)
    if (load.due !== key || !actor) {
      return
    }
    const row = { ...load.row }
    let due = ''
    let roll
    if (key === 'improvement') {
      const skill = await fromUuid(load.uuid)
      // The skill deleted since its check: nothing to raise
      if (!skill) {
        return
      }
      const improvement = await CoC7DicePool.rollSkillImprovement(skill)
      roll = improvement.roll
      row.value = skill.system.value
      row.augment = roll.total
      row.master = improvement.master
      due = (improvement.master ? 'mastery' : '')
      await actor.updateEmbeddedDocuments('Item', [{ _id: skill.id, 'system.adjustments.experience': improvement.experience }])
    } else {
      roll = await CoC7DicePool.rollImprovement('2D6')
      row.dieOne = roll.dice[0].values[0]
      row.dieTwo = roll.dice[0].values[1]
      row.sanity = roll.total
      await CoC7DevelopmentPhase.#adjustSanity(actor, roll)
    }
    roll.options.reason = key
    const { content, rolls, flags } = await CoC7DevelopmentPhase.#resultData(actor, { ...load, row, due }, [...message.rolls, roll])
    await message.update({ content, rolls, flags })
  }

  /**
   * A first mastery's 2D6, Keeper Rulebook p. 167, raising Sanity as the sheets' phase does, within its maximum
   * @param {Document} actor
   * @param {object} row
   */
  static async #rollMastery (actor, row) {
    const roll = await CoC7DicePool.rollImprovement('2D6')
    await CoC7DevelopmentPhase.#adjustSanity(actor, roll)
    await CoC7DevelopmentPhase.#postSanity(actor, roll, '<div class="coc7-upgrade-success">' + game.i18n.format('CoC7.SanGained', {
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
    const roll = await new Roll(row.formula).evaluate()
    const amount = await CoC7DevelopmentPhase.#adjustSanity(actor, roll)
    await CoC7DevelopmentPhase.#postSanity(actor, roll, '<div class="coc7-chat-gap">' + game.i18n.format((amount < 0 ? 'CoC7.DevelopmentAwardLowered' : 'CoC7.DevelopmentAwardRaised'), {
      name: foundry.utils.escapeHTML(actor.name),
      reason: foundry.utils.escapeHTML(row.name),
      amount: Math.abs(amount)
    }) + '</div>')
  }

  /**
   * Change Sanity by a roll's total, its fraction dropped, through setSan's plain adjustment
   * @param {Document} actor
   * @param {Roll} roll evaluated
   * @returns {Promise<integer>} the whole points applied
   */
  static async #adjustSanity (actor, roll) {
    // Sanity is whole points: a formula that divides, such as 1D6/2, has its amount rounded down (diary decision 2026-12-11: a development award rounded down to whole points)
    const amount = Math.sign(roll.total) * Math.floor(Math.abs(roll.total))
    await actor.setSan(parseInt(actor.system.attribs.san.value ?? 0, 10) + amount, { adjust: true })
    return amount
  }

  /**
   * Post a change of Sanity to everyone with its roll, its dice in Foundry's block, a constant having none (diary decision 2026-12-11: the development card's results shown as the standard cards show theirs)
   * @param {Document} actor
   * @param {Roll} roll evaluated
   * @param {string} line
   */
  static async #postSanity (actor, roll, line) {
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      rolls: [roll],
      content: line + (roll.isDeterministic ? '' : await roll.render())
    })
  }
}
