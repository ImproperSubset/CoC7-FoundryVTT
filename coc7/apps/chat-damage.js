import { FOLDER_ID, CHAT_MESSAGE_MODE } from '../constants.js'
import CoC7ActorPickerDialog from './actor-picker-dialog.js'
import CoC7ChatCombatMelee from './chat-combat-melee.js'
import CoC7ModelsItemTalentSystem from '../models/item/talent-system.js'
import CoC7DicePool from './dice-pool.js'
import CoC7PulpLuckSpends from './pulp-luck-spends.js'
import CoC7SystemSocket from './system-socket.js'
import CoC7Utilities from './utilities.js'
import CoC7WeaponEffectScripts from './weapon-effect-scripts.js'

export default class CoC7ChatDamage {
  #asyncAttacker
  #asyncItem
  #asyncTarget
  #cardOpen
  #damageRange
  #dealtDamage
  #ignoreArmor
  #isCritical
  #isDamageInflicted
  #isImpale
  #luckSpent
  #resultText
  #rollDamage
  #roundBudgetLines
  #targetArmor
  #woundConditions
  #woundLines

  /**
   * Constructor
   */
  constructor () {
    this.#cardOpen = true
    this.#damageRange = 'normal'
    this.#dealtDamage = 0
    this.#ignoreArmor = false
    this.#isCritical = false
    this.#isDamageInflicted = false
    this.#isImpale = false
    this.#luckSpent = []
    this.#resultText = ''
    this.#rollDamage = false
    this.#roundBudgetLines = []
    this.#targetArmor = '0'
    this.#woundConditions = []
    this.#woundLines = []
  }

  /**
   * Create damage message from two combat melee messages
   * @param {object} options
   * @param {string} options.attacker   Message ID
   * @param {string} options.target     Message ID
   * @param {string} options.targetUuid Actor UUID
   * @returns {object}
   */
  async #updateFromCombatMelee ({ attacker, target, targetUuid }) {
    const messageAttacker = game.messages.get(attacker)
    if (messageAttacker?.flags?.[FOLDER_ID]?.load?.as === 'CoC7ChatCombatMelee') {
      this.#isCritical = false
      this.#isImpale = false
      this.#rollDamage = false
      const attackerMessage = await CoC7ChatCombatMelee.loadFromMessage(messageAttacker)
      let targetMessage
      const attackerData = await attackerMessage.getTemplateData()
      const messageTarget = (target === '' ? false : game.messages.get(target))
      let targetData
      if (messageTarget?.flags?.[FOLDER_ID]?.load?.as === 'CoC7ChatCombatMelee') {
        targetMessage = await CoC7ChatCombatMelee.loadFromMessage(messageTarget)
        targetData = await targetMessage.getTemplateData()
      }
      let checkCritical = false
      if (targetData?.isNoResponse) {
        this.attacker = attackerData.attackerUuid
        this.item = attackerData.itemUuid
        this.target = attackerData.targetUuid
        if (attackerData.successLevel >= CoC7DicePool.successLevel.regular) {
          checkCritical = true
          this.#resultText = game.i18n.format('CoC7.WinnerRollDamage', {
            name: attackerData.attackerName
          })
          this.#rollDamage = true
        } else {
          this.#resultText = game.i18n.format('CoC7.InitiatorMissed', {
            name: attackerData.attackerName
          })
        }
      } else if (targetData?.isDodge) {
        if (attackerData.successLevel < CoC7DicePool.successLevel.regular && targetData.successLevel < CoC7DicePool.successLevel.regular) {
          this.#resultText = game.i18n.localize('CoC7.NoWinner')
        } else if (attackerData.successLevel > targetData.successLevel) {
          checkCritical = true
          this.#resultText = game.i18n.format('CoC7.WinnerRollDamage', {
            name: attackerData.attackerName
          })
          this.attacker = attackerData.attackerUuid
          this.item = attackerData.itemUuid
          this.target = attackerData.targetUuid
          this.#rollDamage = true
        } else {
          this.#resultText = game.i18n.format('CoC7.DodgeSuccess', {
            name: attackerData.targetName
          })
          this.attacker = attackerData.targetUuid
          this.item = targetData.itemUuid
          this.target = attackerData.attackerUuid
        }
      } else if (targetData?.isFightBack) {
        if (attackerData.successLevel < CoC7DicePool.successLevel.regular && targetData.successLevel < CoC7DicePool.successLevel.regular) {
          this.#resultText = game.i18n.localize('CoC7.NoWinner')
        } else if (attackerData.successLevel >= targetData.successLevel) {
          checkCritical = true
          this.#resultText = game.i18n.format('CoC7.WinnerRollDamage', {
            name: attackerData.attackerName
          })
          this.attacker = attackerData.attackerUuid
          this.item = attackerData.itemUuid
          this.target = attackerData.targetUuid
          this.#rollDamage = true
        } else {
          this.#resultText = game.i18n.format('CoC7.WinnerRollDamage', {
            name: attackerData.targetName
          })
          this.attacker = attackerData.targetUuid
          this.item = targetData.itemUuid
          this.target = attackerData.attackerUuid
          this.#rollDamage = true
        }
      } else if (targetData?.isManeuver) {
        if (attackerData.successLevel < CoC7DicePool.successLevel.regular && targetData.successLevel < CoC7DicePool.successLevel.regular) {
          this.#resultText = game.i18n.localize('CoC7.NoWinner')
        } else if (attackerData.successLevel >= targetData.successLevel) {
          checkCritical = true
          this.#resultText = game.i18n.format('CoC7.WinnerRollDamage', {
            name: attackerData.attackerName
          })
          this.attacker = attackerData.attackerUuid
          this.item = attackerData.itemUuid
          this.target = attackerData.targetUuid
          this.#rollDamage = true
        } else {
          this.#resultText = game.i18n.format('CoC7.ManeuverSuccess', {
            name: attackerData.targetName
          })
          this.attacker = attackerData.targetUuid
          this.item = targetData.itemUuid
          this.target = attackerData.attackerUuid
        }
      } else if (attackerData.isSuccess) {
        checkCritical = true
        this.#resultText = game.i18n.format('CoC7.WinnerRollDamage', {
          name: attackerData.attackerName
        })
        this.attacker = attackerData.attackerUuid
        this.item = attackerData.itemUuid
        this.target = targetUuid
        this.#rollDamage = true
      } else {
        this.#resultText = game.i18n.format('CoC7.InitiatorMissed', {
          name: attackerData.attackerName
        })
        this.attacker = attackerData.attackerUuid
        this.item = attackerData.itemUuid
      }
      if (this.#rollDamage) {
        const item = (await this.item)
        if (item?.type === 'weapon' && item.system.properties?.mnvr === true && (item.system.range?.normal?.damage ?? '') === '') {
          const winner = (await this.attacker)
          this.#resultText = game.i18n.format('CoC7.ManeuverSuccess', {
            name: (winner ? (winner.isToken ? winner.token.name : winner.name) : '')
          })
          this.#rollDamage = false
          checkCritical = false
        }
      }
      if (checkCritical && attackerData.successLevel >= CoC7DicePool.successLevel.extreme) {
        this.#isCritical = true
        const item = (await this.item)
        if (item?.system?.properties.impl ?? false) {
          this.#isImpale = true
        }
      }
      return { attackerMessage, targetMessage }
    }
    return {}
  }

  /**
   * Create damage message from two combat melee messages
   * @param {object} options
   * @param {string} options.attacker   Message ID
   * @param {string} options.target     Message ID
   * @param {string} options.targetUuid Actor UUID
   */
  static async createFromCombatMelee ({ attacker, target = '', targetUuid = '' }) {
    const check = new CoC7ChatDamage()
    const setup = await check.#updateFromCombatMelee({ attacker, target, targetUuid })
    if (typeof setup.attackerMessage !== 'undefined') {
      const targetActor = (await check.target)
      check.#targetArmor = (targetActor ? (targetActor.isToken ? targetActor.token.actor : targetActor)?.system.attribs.armor.value ?? '0' : '0')
      const chatData = await check.getChatData()
      const damageMessage = await ChatMessage.create(chatData)
      if (damageMessage) {
        setup.attackerMessage.damageMessageId = damageMessage.id
        setup.attackerMessage.updateMessage()
        if (setup.targetMessage) {
          setup.targetMessage.damageMessageId = damageMessage.id
          setup.targetMessage.updateMessage()
        }
      }
    }
  }

  /**
   * Update damage message from two combat melee messages
   * @param {object} options
   * @param {string} options.attacker   Message ID
   * @param {string} options.target     Message ID
   * @param {string} options.targetUuid Actor UUID
   */
  async updateFromCombatMelee ({ attacker, target = '', targetUuid = '' }) {
    await this.#updateFromCombatMelee({ attacker, target, targetUuid })
    this.updateMessage()
  }

  /**
   * Create damage message from two combat melee messages
   * @param {object} options
   * @param {Actor} options.attacker
   * @param {Item} options.weapon
   * @param {boolean} options.isCritical
   * @param {Actor} options.target
   */
  static async createFromActors ({ attacker, weapon, isCritical, target } = {}) {
    const check = new CoC7ChatDamage()
    check.#resultText = game.i18n.format('CoC7.WinnerRollDamage', {
      name: attacker.name
    })
    check.attacker = attacker.uuid
    check.item = weapon.uuid
    check.target = target.uuid
    check.#rollDamage = true
    check.#isCritical = isCritical
    if (isCritical) {
      const item = (await this.item)
      if (item?.system?.properties.impl ?? false) {
        check.#isImpale = true
      }
    }
    const targetActor = (await check.target)
    check.#targetArmor = (targetActor ? (targetActor.isToken ? targetActor.token.actor : targetActor).system.attribs.armor.value ?? '0' : '0')
    const chatData = await check.getChatData()
    await ChatMessage.create(chatData)
  }

  /**
   * Create damage message from weapon
   * @param {object} options
   * @param {string} options.attackerUuid
   * @param {string} options.weaponUuid
   * @param {string} options.damageRange
   * @param {boolean} options.isCritical
   */
  static async createFromWeapon ({ attackerUuid, weaponUuid, damageRange, isCritical = false } = {}) {
    const check = new CoC7ChatDamage()
    check.attacker = attackerUuid
    check.item = weaponUuid
    check.#damageRange = damageRange
    check.#rollDamage = true
    check.#isCritical = isCritical
    if (isCritical) {
      const item = (await this.item)
      if (item?.system?.properties.impl ?? false) {
        check.#isImpale = true
      }
    }
    const chatData = await check.getChatData()
    await ChatMessage.create(chatData)
  }

  /**
   * Create CoC7ChatDamage from message
   * @param {Document} message
   * @returns {CoC7ChatDamage}
   */
  static async loadFromMessage (message) {
    const keys = [
      'attackerUuid',
      'cardOpen',
      'damageRange',
      // 'itemUuid', - Optional
      'ignoreArmor',
      'isCritical',
      'isDamageInflicted',
      'isImpale',
      'resultText',
      'rollDamage'
      // 'targetArmor'
      // 'targetUuid' - Target not required
    ]
    if (message.id && message.flags[FOLDER_ID]?.load?.as === 'CoC7ChatDamage' && keys.every(k => typeof message.flags[FOLDER_ID]?.load?.[k] !== 'undefined')) {
      const check = new CoC7ChatDamage()
      check.message = message
      const load = foundry.utils.duplicate(message.flags[FOLDER_ID].load)
      check.attacker = load.attackerUuid
      check.#cardOpen = load.cardOpen
      check.#damageRange = load.damageRange
      check.#dealtDamage = load.dealtDamage ?? 0
      check.#isCritical = load.isCritical
      check.#isDamageInflicted = load.isDamageInflicted
      check.#isImpale = load.isImpale
      check.#luckSpent = load.luckSpent ?? []
      check.#ignoreArmor = load.ignoreArmor
      check.item = load.itemUuid
      check.#resultText = load.resultText
      check.#rollDamage = load.rollDamage
      check.#roundBudgetLines = load.roundBudgetLines ?? []
      check.target = load.targetUuid
      check.#targetArmor = load.targetArmor
      check.#woundConditions = load.woundConditions ?? []
      check.#woundLines = load.woundLines ?? []
      return check
    }
    ui.notifications.warn('CoC7.Errors.UnableToLoadMessage', { localize: true })
    throw new Error('CoC7.Errors.UnableToLoadMessage')
  }

  /**
   * Get attacker actor promise
   * @returns {Promise<Document>} async Actor
   */
  get attacker () {
    return this.#asyncAttacker
  }

  /**
   * Set attacker actor from document/uuid
   * @param {string} value
   */
  set attacker (value) {
    this.#asyncAttacker = (typeof value === 'string' ? fromUuid(value) : undefined)
  }

  /**
   * Get attacker item promise
   * @returns {Promise<Document>} async Actor
   */
  get item () {
    return this.#asyncItem
  }

  /**
   * Set attacker item from document/uuid
   * @param {string} value
   */
  set item (value) {
    this.#asyncItem = (typeof value === 'string' ? fromUuid(value) : undefined)
  }

  /**
   * Get target actor promise
   * @returns {Promise<Document>} async Actor
   */
  get target () {
    return this.#asyncTarget
  }

  /**
   * Set target actor from document/uuid
   * @param {string} value
   */
  set target (value) {
    this.#asyncTarget = (typeof value === 'string' ? fromUuid(value) : undefined)
  }

  /**
   * Work out the damage formula from weapon damage, damage bonus, critical, and impale
   * @returns {string}
   */
  async #damageFormula () {
    const item = (await this.item)
    const addFullDB = item?.system?.properties?.addb ?? false
    const addHalfDB = item?.system?.properties?.ahdb ?? false
    let weaponDB = ''
    let weaponDamage = item?.system?.range?.[this.#damageRange]?.damage
    if ((weaponDamage ?? '').toString().trim() === '') {
      weaponDamage = '0'
    }
    if (addFullDB || addHalfDB) {
      const attacker = (await this.attacker)
      const db = attacker.system.attribs.db.value
      if (addFullDB) {
        const formulaDb = ((db ?? '').toString().trim() === '' ? 0 : db).toString().replace(/\s+/g, '')
        weaponDB = (!formulaDb.startsWith('-') ? '+' : '') + formulaDb
      } else if (addHalfDB) {
        weaponDB = CoC7Utilities.halfDB(db)
      }
    }
    if (this.#isCritical) {
      const maxDamage = new Roll(weaponDamage + weaponDB).evaluateSync({ maximize: true }).total.toString()
      if (this.#isImpale) {
        return weaponDamage + '+' + maxDamage
      }
      return maxDamage
    }
    return weaponDamage + weaponDB
  }

  /**
   * Work out rolled damage minus armor, a negative damage bonus can take the roll below zero but no less than zero damage is inflicted
   * @returns {string|int}
   */
  async #inflictDamageText () {
    let value = 0
    if (await this.#isDamageOnlyNumbers()) {
      const roll = this.#damageRoll
      if (typeof roll !== 'undefined') {
        value = parseInt(roll.total, 10)
      } else {
        value = parseInt(await this.#damageFormula(), 10)
      }
    }
    if (!this.#ignoreArmor) {
      if (this.#isArmorFormula) {
        return game.i18n.localize('CoC7.ArmorWillFormula')
      }
      const armor = parseInt(this.#targetArmor, 10)
      if (!isNaN(armor)) {
        if (value > 0 && value - armor <= 0) {
          return game.i18n.localize('CoC7.ArmorAbsorbsDamage')
        }
        value = value - armor
      }
    }
    return Math.max(value, 0)
  }

  /**
   * The damage roll, the message's roll other than the armour's, which the card carries beside it (diary decision 2026-12-10: an armour roll carried on the card's message)
   * @returns {Roll|undefined}
   */
  get #damageRoll () {
    return (this.message?.rolls ?? []).find(r => r.options?.reason !== 'armor')
  }

  /**
   * Is armor formula
   * @returns {boolean}
   */
  get #isArmorFormula () {
    return (!this.#targetArmor.toString().match(/^\d+$/) && Roll.validate(this.#targetArmor.toString()))
  }

  /**
   * Is damage a number
   * @returns {boolean}
   */
  async #isDamageOnlyNumbers () {
    if (this.#rollDamage) {
      const roll = this.#damageRoll
      if (typeof roll !== 'undefined' || (await this.#damageFormula()).match(/^[+\-\d+]$/)) {
        return true
      }
    }
    return false
  }

  /**
   * The hit's damage was dealt, pass it to the weapon's own effects
   * @param {int} damage damage dealt
   */
  async #weaponHit (damage) {
    await CoC7WeaponEffectScripts.hit({
      attacker: (await this.attacker),
      target: (await this.target),
      weapon: (await this.item),
      damage,
      isCritical: this.#isCritical
    })
  }

  /**
   * What the hit applied to the target, which the Pulp Luck spends answer
   * @returns {object}
   */
  get #luckRecord () {
    return {
      conditions: this.#woundConditions,
      dealt: this.#dealtDamage,
      spent: this.#luckSpent
    }
  }

  /**
   * Make a Pulp Luck spend for the card's target, once, on a client that can update the card, and record it on the card so its button goes
   * @param {Document} message
   * @param {object} request
   * @param {string} request.actorUuid
   * @param {string} request.spend
   */
  static async makeLuckSpend (message, { actorUuid, spend }) {
    const check = await CoC7ChatDamage.loadFromMessage(message)
    if (!check || !check.#isDamageInflicted || CoC7Utilities.getActorUuid(await check.target) !== actorUuid) {
      return
    }
    const target = (await check.target)
    if (CoC7PulpLuckSpends.offered(target, check.#luckRecord).some(row => row.spend === spend)) {
      const made = await CoC7PulpLuckSpends.make(target, spend, { conditions: check.#woundConditions, spent: check.#luckSpent })
      if (made !== false) {
        check.#luckSpent.push(made)
      }
    }
    // Saved whatever the spend did, so a button the record no longer offers goes
    await check.updateMessage()
  }

  /**
   * Roll Armor
   * @param {string} messageId
   */
  async rollArmor (messageId) {
    const target = (await this.target)
    const newValue = document.querySelector('[data-message-id="' + messageId + '"] input[type=text]')?.value
    if (typeof newValue !== 'undefined') {
      this.#targetArmor = newValue
    }
    // Carried on the message so Dice So Nice shows it and the card shows its dice (diary decision 2026-12-10: an armour roll carried on the card's message)
    const roll = await new Roll(this.#targetArmor, target.parsedValues(), { reason: 'armor' }).roll()
    this.message.rolls.push(roll)
    this.#targetArmor = roll.total
  }

  /**
   * Roll damage
   */
  async rollDamage () {
    const formula = await this.#damageFormula()
    const roll = await new Roll(formula).roll()
    this.message.rolls.push(roll)
  }

  /**
   * Create Message Data object
   * @returns {object}
   */
  async getTemplateData () {
    const attacker = (await this.attacker)
    const target = (await this.target)
    const item = (await this.item)
    const data = {
      attackerImg: (attacker ? (attacker.isToken ? attacker.token.texture.src : (attacker instanceof TokenDocument ? attacker.texture.src : attacker.img)) : ''),
      attackerName: (attacker ? (attacker.isToken ? attacker.token.name : attacker.name) : ''),
      attackerUuid: CoC7Utilities.getActorUuid(attacker),
      cardOpen: this.#cardOpen,
      damageFormula: await this.#damageFormula(),
      displayActorOnCard: game.settings.get(FOLDER_ID, 'displayActorOnCard'),
      enrichedWeaponDescriptionSpecial: '',
      enrichedItemDescriptionValue: await foundry.applications.ux.TextEditor.implementation.enrichHTML(
        item?.system?.description?.value,
        {
          async: true,
          secrets: false
        }
      ),
      foundryGeneration: game.release.generation,
      hasWeaponSpecial: item?.system?.properties.spcl ?? false,
      ignoreArmor: this.#ignoreArmor,
      isArmorFormula: this.#isArmorFormula,
      isCritical: this.#isCritical,
      isDamageOnlyNumbers: await this.#isDamageOnlyNumbers(),
      isDamageInflicted: this.#isDamageInflicted,
      inflictDamageText: await this.#inflictDamageText(),
      isImpale: this.#isImpale,
      itemDamage: item?.name,
      itemImg: item?.img,
      itemName: item?.name,
      itemUuid: item?.uuid,
      luckSpends: (this.#isDamageInflicted ? CoC7PulpLuckSpends.offered(target, this.#luckRecord) : []),
      luckSpentLines: CoC7PulpLuckSpends.spentLines(this.#luckSpent),
      resultText: this.#resultText,
      rollDamage: this.#rollDamage,
      roundBudgetLines: this.#roundBudgetLines,
      rollHtml: await this.#damageRoll?.render(),
      targetArmor: this.#targetArmor,
      targetArmorRoll: CoC7Utilities.armorAnchor(this.message?.rolls, this.#targetArmor),
      targetImg: (target ? (target.isToken ? target.token.texture.src : (target instanceof TokenDocument ? target.texture.src : target.img)) : ''),
      targetName: (target ? (target.isToken ? target.token.name : target.name) : ''),
      targetUuid: CoC7Utilities.getActorUuid(target),
      weaponAddFullDB: item?.system?.properties?.addb ?? false,
      weaponAddHalfDB: item?.system?.properties?.ahdb ?? false,
      weaponDamage: item?.system?.range?.[this.#damageRange]?.damage,
      woundLines: this.#woundLines
    }
    if (data.hasWeaponSpecial) {
      data.enrichedWeaponDescriptionSpecial = await foundry.applications.ux.TextEditor.implementation.enrichHTML(
        item.system.description.special,
        {
          async: true,
          secrets: false
        }
      )
    }
    if (!data.targetUuid) {
      data.targetImg = 'icons/svg/mystery-man-black.svg'
      data.targetName = game.i18n.localize('CoC7.NoTarget')
    }
    if (!data.rollHtml && data.isDamageInflicted) {
      // Number only damage inflicted fake roll
      data.rollHtml = ' '
    }
    return data
  }

  /**
   * Create Chat Message object
   * @returns {object}
   */
  async getChatData () {
    const data = await this.getTemplateData()
    const chatData = {
      flags: {
        [FOLDER_ID]: {
          load: {
            as: 'CoC7ChatDamage',
            actorUuids: [data.attackerUuid, data.targetUuid],
            attackerUuid: data.attackerUuid,
            cardOpen: this.#cardOpen,
            damageRange: this.#damageRange,
            dealtDamage: this.#dealtDamage,
            ignoreArmor: this.#ignoreArmor,
            isCritical: this.#isCritical,
            isDamageInflicted: this.#isDamageInflicted,
            isImpale: this.#isImpale,
            itemUuid: data.itemUuid,
            luckSpent: this.#luckSpent,
            resultText: this.#resultText,
            rollDamage: this.#rollDamage,
            roundBudgetLines: this.#roundBudgetLines,
            targetArmor: this.#targetArmor,
            targetUuid: data.targetUuid,
            woundConditions: this.#woundConditions,
            woundLines: this.#woundLines
          }
        }
      },
      rolls: (this.message?.rolls ?? []),
      content: await foundry.applications.handlebars.renderTemplate('systems/' + FOLDER_ID + '/templates/chat/damage.hbs', data)
    }
    if (typeof this.message?.whisper === 'undefined') {
      /* // FoundryVTT V13 */
      if (game.release.generation === 13) {
        if ([CHAT_MESSAGE_MODE.GM].includes(game.settings.get('core', 'rollMode'))) {
          chatData.whisper = ChatMessage.getWhisperRecipients('GM')
        } else if (CHAT_MESSAGE_MODE.BLIND === game.settings.get('core', 'rollMode')) {
          chatData.blind = true
        }
      } else {
        if ([CHAT_MESSAGE_MODE.GM].includes(game.settings.get('core', 'messageMode'))) {
          chatData.whisper = ChatMessage.getWhisperRecipients('GM')
        } else if (CHAT_MESSAGE_MODE.BLIND === game.settings.get('core', 'messageMode')) {
          chatData.blind = true
        }
      }
    }

    return chatData
  }

  /**
   * Change Event on dice roll
   * @param {ChangeEvent} event
   * @param {Document} message
   */
  static async _onChangeEvent (event, message) {
    switch (event.target?.type) {
      case 'text':
        {
          const check = await CoC7ChatDamage.loadFromMessage(message)
          if (check) {
            const newValue = document.querySelector('[data-message-id="' + message.id + '"] input[type=text]')?.value
            if (typeof newValue !== 'undefined') {
              check.#targetArmor = newValue
            }
            check.updateMessage()
          } else {
            ui.notifications.warn('CoC7.Errors.UnparsableMessage', { localize: true })
          }
        }
        break
    }
  }

  /**
   * Click Event on dice roll
   * @param {ClickEvent} event
   * @param {Document} message
   */
  static async _onClickEvent (event, message) {
    switch (event.currentTarget?.dataset?.action) {
      case 'applyValue':
        {
          const check = await CoC7ChatDamage.loadFromMessage(message)
          if (check) {
            const damage = await check.#inflictDamageText()
            if (typeof damage !== 'string') {
              const actorUuid = await CoC7ActorPickerDialog.create({ preferTargeted: true })
              const actor = await CoC7Utilities.getActorFromUuid(actorUuid)
              if (actor) {
                const report = {}
                const damageTaken = await actor.dealDamage(damage, { taken: true, report })
                ChatMessage.create({
                  speaker: { alias: actor.name },
                  content: [game.i18n.localize('CoC7.DamageInflicted') + ': ' + damageTaken].concat(CoC7ModelsItemTalentSystem.roundBudgetLines(report), CoC7ModelsItemTalentSystem.woundLines(report)).join('<br>')
                })
              } else {
                ui.notifications.warn('CoC7.Errors.UnparsableActor', { localize: true })
              }
            } else {
              ui.notifications.warn('CoC7.Errors.UnparsableModification', { localize: true })
            }
          } else {
            ui.notifications.warn('CoC7.Errors.UnparsableMessage', { localize: true })
          }
        }
        break
      case 'dealDamage':
        {
          const check = await CoC7ChatDamage.loadFromMessage(message)
          if (check) {
            const damage = await check.#inflictDamageText()
            if (typeof damage !== 'string') {
              const targetActor = (await check.target)
              const report = {}
              const damageTaken = targetActor.dealDamage(damage, { ignoreArmor: true, taken: true, report })
              check.#isDamageInflicted = true
              await check.updateMessage()
              const dealt = await damageTaken
              // The card was saved before the damage was dealt, so a per combat round talent's part, the wound and what the hit applied, which the Pulp Luck spends answer, are added once known
              check.#roundBudgetLines = CoC7ModelsItemTalentSystem.roundBudgetLines(report)
              check.#woundLines = CoC7ModelsItemTalentSystem.woundLines(report)
              check.#woundConditions = report.conditions ?? []
              check.#dealtDamage = dealt
              if (check.#roundBudgetLines.length || check.#woundLines.length || check.#dealtDamage > 0) {
                await check.updateMessage()
              }
              await check.#weaponHit(dealt)
            } else if (damage === game.i18n.localize('CoC7.ArmorAbsorbsDamage')) {
              check.#isDamageInflicted = true
              await check.updateMessage()
              await check.#weaponHit(0)
            } else {
              ui.notifications.warn('CoC7.Errors.UnparsableModification', { localize: true })
            }
          } else {
            ui.notifications.warn('CoC7.Errors.UnparsableMessage', { localize: true })
          }
        }
        break
      case 'rollArmor':
        {
          const check = await CoC7ChatDamage.loadFromMessage(message)
          if (check) {
            await check.rollArmor(message.id)
            check.updateMessage()
          } else {
            ui.notifications.warn('CoC7.Errors.UnparsableMessage', { localize: true })
          }
        }
        break
      case 'rollDamage':
        {
          const check = await CoC7ChatDamage.loadFromMessage(message)
          if (check) {
            if (check.#isArmorFormula) {
              await check.rollArmor(message.id)
            }
            await check.rollDamage()
            check.updateMessage()
          } else {
            ui.notifications.warn('CoC7.Errors.UnparsableMessage', { localize: true })
          }
        }
        break
      case 'toggleValue':
        {
          const check = await CoC7ChatDamage.loadFromMessage(message)
          const set = event.currentTarget?.dataset?.set
          if (check && set) {
            switch (set) {
              case 'ignoreArmor':
                check.#ignoreArmor = !check.#ignoreArmor
                check.updateMessage()
                break
              case 'isCritical':
                check.#isCritical = !check.#isCritical
                if (!check.#isCritical) {
                  check.#isImpale = false
                }
                check.updateMessage()
                break
              case 'isImpale':
                check.#isImpale = !check.#isImpale
                check.updateMessage()
                break
              default:
                ui.notifications.warn('CoC7.Errors.UnparsableModification', { localize: true })
                break
            }
          } else {
            ui.notifications.warn('CoC7.Errors.UnparsableMessage', { localize: true })
          }
        }
        break
    }
  }

  /**
   * Render Chat Message
   * @param {documents.ChatMessage} message
   * @param {HTMLElement} html
   * @param {ApplicationRenderContext} context
   * @param {false|Array} allowed
   */
  static async _onRenderMessage (message, html, context, allowed) {
    html.querySelectorAll('[data-action]').forEach((element) => {
      if (game.user.isGM || allowed.includes(element.parentElement.dataset.actorUuid)) {
        element.addEventListener('click', event => CoC7ChatDamage._onClickEvent(event, message))
      }
    })
    html.querySelectorAll('input[type=text]').forEach((element) => {
      if (game.user.isGM || allowed.includes(element.parentElement.dataset.actorUuid)) {
        element.addEventListener('change', event => CoC7ChatDamage._onChangeEvent(event, message))
      }
    })
    await CoC7PulpLuckSpends.activateButtons(message, html, request => CoC7ChatDamage.makeLuckSpend(message, request))
    html.querySelectorAll('.overflowable').forEach((element) => {
      const div = document.createElement('div')
      div.id = 'temporary-measure-' + Math.floor(Math.random() * 100)
      div.style.width = 'var(--sidebar-width)'
      div.style.visibility = 'hidden'
      div.style.position = 'absolute'
      div.append(element.cloneNode(true))
      document.body.appendChild(div)
      if (div.offsetHeight > 50) {
        element.classList.add('overflowing')
        element.addEventListener('click', event => element.classList.remove('overflowing'))
      }
      document.getElementById(div.id)?.remove()
    })
  }

  /**
   * Save changes to existing Chat Message
   */
  async updateMessage () {
    if (this.message) {
      const diff = foundry.utils.diffObject(this.message.toObject(), await this.getChatData())
      if (!this.message.canUserModify(game.user, 'update')) {
        CoC7SystemSocket.requestKeeperAction({
          type: 'messagePermission',
          messageId: this.message.id,
          who: game.user.id,
          updates: diff
        })
      } else {
        await this.message.update(diff)
      }
    }
  }

  /**
   * Migrate older html
   * @param {object} options
   * @param {integer} options.offset
   * @param {object} options.updates
   * @param {object} options.deleteIds
   */
  static async migrateOlderMessages ({ offset, updates, deleteIds } = {}) {
    const message = game.messages.contents[offset]
    const div = document.createElement('div')
    div.innerHTML = message.content
    const contents = div.children[0]
    if (contents) {
      const dataSet = JSON.parse(decodeURIComponent(contents.dataset.object))
      let attackerUuid = CoC7Utilities.oldStyleToUuid(dataSet.actorKey)
      let targetUuid = (dataSet._targetKey ? CoC7Utilities.oldStyleToUuid(dataSet._targetKey) : null)
      let attacker = await fromUuid(attackerUuid)
      if (attacker?.actor) {
        attacker = attacker.actor
        attackerUuid = attacker.uuid
      }
      if (targetUuid) {
        let target = await fromUuid(targetUuid)
        if (target?.actor) {
          target = target.actor
          targetUuid = target.uuid
        }
      }
      let itemUuid = attackerUuid + '.Item.' + dataSet.itemId
      if (attacker) {
        itemUuid = (attacker.actor ?? attacker).items.get(dataSet.itemId).uuid
      }
      const update = {
        ['flags.' + FOLDER_ID + '.load.as']: 'CoC7ChatDamage',
        ['flags.' + FOLDER_ID + '.load.actorUuids']: [attackerUuid, targetUuid],
        ['flags.' + FOLDER_ID + '.load.attackerUuid']: attackerUuid,
        ['flags.' + FOLDER_ID + '.load.cardOpen']: dataSet.damageInflicted ?? false,
        ['flags.' + FOLDER_ID + '.load.damageRange']: dataSet._options?.range ?? 'normal',
        ['flags.' + FOLDER_ID + '.load.ignoreArmor']: dataSet.ignoreArmor ?? false,
        ['flags.' + FOLDER_ID + '.load.isCritical']: dataSet._options?.critical ?? false,
        ['flags.' + FOLDER_ID + '.load.isDamageInflicted']: dataSet.damageInflicted ?? false,
        ['flags.' + FOLDER_ID + '.load.isImpale']: dataSet._impale ?? false,
        ['flags.' + FOLDER_ID + '.load.itemUuid']: itemUuid,
        ['flags.' + FOLDER_ID + '.load.resultText']: '', //
        ['flags.' + FOLDER_ID + '.load.rollDamage']: true,
        ['flags.' + FOLDER_ID + '.load.targetArmor']: dataSet._armor ?? 0,
        ['flags.' + FOLDER_ID + '.load.targetUuid']: targetUuid,
        rolls: (dataSet.roll ? [Roll.fromData(dataSet.roll)] : [])
      }
      const merged = foundry.utils.mergeObject(message, update, { inplace: false })
      const check = await CoC7ChatDamage.loadFromMessage(merged)
      if (check) {
        const data = await check.getTemplateData()
        update.content = await foundry.applications.handlebars.renderTemplate('systems/' + FOLDER_ID + '/templates/chat/damage.hbs', data)
        update.flavor = check.flavor
        update._id = message.id
        updates.push(update)
      }
    }
  }

  /**
   * Migrate older html
   * @param {object} options
   * @param {integer} options.offset
   * @param {object} options.updates
   * @param {object} options.deleteIds
   */
  static async migrateOlderMeleeMessages ({ offset, updates, deleteIds } = {}) {
    const message = game.messages.contents[offset]
    const div = document.createElement('div')
    div.innerHTML = message.content
    const contents = div.children[0]
    if (contents) {
      let attackerUuid = CoC7Utilities.oldStyleToUuid(contents.dataset.actorKey)
      let targetUuid = (contents.dataset.targetKey ? CoC7Utilities.oldStyleToUuid(contents.dataset.targetKey) : null)
      let attacker = await fromUuid(attackerUuid)
      if (attacker?.actor) {
        attacker = attacker.actor
        attackerUuid = attacker.uuid
      }
      if (targetUuid) {
        let target = await fromUuid(targetUuid)
        if (target?.actor) {
          target = target.actor
          targetUuid = target.uuid
        }
      }
      const button = contents.querySelector('button[data-action="roll-melee-damage"]')
      let itemUuid = attackerUuid + '.Item.' + (button?.dataset.weapon)
      if (attacker && typeof button?.dataset.weapon === 'string') {
        itemUuid = (attacker.actor ?? attacker).items.get(button?.dataset.weapon).uuid
      }
      const update = {
        ['flags.' + FOLDER_ID + '.load.as']: 'CoC7ChatDamage',
        ['flags.' + FOLDER_ID + '.load.actorUuids']: [attackerUuid, targetUuid],
        ['flags.' + FOLDER_ID + '.load.attackerUuid']: attackerUuid,
        ['flags.' + FOLDER_ID + '.load.cardOpen']: false,
        ['flags.' + FOLDER_ID + '.load.damageRange']: 'normal',
        ['flags.' + FOLDER_ID + '.load.ignoreArmor']: false,
        ['flags.' + FOLDER_ID + '.load.isCritical']: false,
        ['flags.' + FOLDER_ID + '.load.isDamageInflicted']: false,
        ['flags.' + FOLDER_ID + '.load.isImpale']: false,
        ['flags.' + FOLDER_ID + '.load.itemUuid']: itemUuid,
        ['flags.' + FOLDER_ID + '.load.resultText']: '', //
        ['flags.' + FOLDER_ID + '.load.rollDamage']: true,
        ['flags.' + FOLDER_ID + '.load.targetArmor']: 0,
        ['flags.' + FOLDER_ID + '.load.targetUuid']: targetUuid
      }
      const merged = foundry.utils.mergeObject(message, update, { inplace: false })
      const check = await CoC7ChatDamage.loadFromMessage(merged)
      if (check) {
        const data = await check.getTemplateData()
        update.content = await foundry.applications.handlebars.renderTemplate('systems/' + FOLDER_ID + '/templates/chat/damage.hbs', data)
        update.flavor = check.flavor
        update._id = message.id
        updates.push(update)
      }
    }
  }
}
