import { FOLDER_ID } from '../constants.js'
import CoC7Burn from './burn.js'
import CoC7ChatCombatRanged from './chat-combat-ranged.js'
import CoC7ChatCombinedMessage from './chat-combined-message.js'
import CoC7ChatDamage from './chat-damage.js'
import CoC7ChatOpposedMessage from './chat-opposed-message.js'
import CoC7Check from './check.js'
import CoC7ConCheck from '../apps/con-check.js'
import CoC7DevelopmentPhase from './development-phase.js'
import CoC7HangingOn from './hanging-on.js'
import CoC7InvestigatorWizard from './investigator-wizard.js'
import CoC7PulpLuckSpends from './pulp-luck-spends.js'
import CoC7SanCheckCard from './san-check-card.js'
import CoC7Utilities from './utilities.js'

export default class CoC7SystemSocket {
  /**
   * Call Socket
   * @param {object} data
   * @param {string} data.type
   * @param {string|undefined} data.listener Who would perform this?
   */
  static async callSocket (data) {
    if (typeof data.listener !== 'undefined') {
      if (game.user.id === data.listener) {
        switch (data.type) {
          case 'burnLuck':
            if (typeof data.actorUuid === 'string' && typeof data.weaponUuid === 'string') {
              const actor = await fromUuid(data.actorUuid)
              const weapon = await fromUuid(data.weaponUuid)
              if (actor && weapon) {
                await CoC7Burn.requestLuck({ actor, weapon, amount: data.amount })
              }
            }
            break
          case 'characterWizard':
            CoC7InvestigatorWizard.createCharacterFromData(data.payload)
            break
          case 'chatCombinedMessageJoin':
            CoC7ChatCombinedMessage.joinGroupMessage(data.options)
            break
          case 'chatCombinedMessageNew':
            CoC7ChatCombinedMessage.newGroupMessage(data.config)
            break
          case 'chatOpposedMessageJoin':
            CoC7ChatOpposedMessage.joinGroupMessage(data.options)
            break
          case 'chatOpposedMessageNew':
            CoC7ChatOpposedMessage.newGroupMessage(data.config)
            break
          case 'developmentRoll':
            // A player's Roll on a development card or a skill's result, made whole on the Keeper's client, which can save the message (diary decision 2026-12-11: the development phase rolled on chat cards); the card may have been posted again since the press, so once finds it
            if (['messageId', 'actorUuid', 'key'].every(k => typeof data[k] === 'string')) {
              await CoC7DevelopmentPhase.once({ messageId: data.messageId, actorUuid: data.actorUuid, key: data.key })
            }
            break
          case 'gmTradeItemTo':
            if (typeof data.itemFrom === 'string' && typeof data.actorTo === 'string') {
              const actor = await fromUuid(data.actorTo)
              const item = await fromUuid(data.itemFrom)
              if (actor && item) {
                const created = await actor.createEmbeddedDocuments('Item', [item.toJSON()])
                if (created) {
                  await item.parent.deleteEmbeddedDocuments('Item', [item.id])
                }
              }
            }
            break
          case 'messagePermission':
            CoC7SystemSocket.allowUserToUpdateMessage(data)
            break
          case 'open-character':
            game.actors.get(data.payload).sheet.render({ force: true })
            break
          case 'pulpLuckSpend':
            if (['messageId', 'actorUuid', 'spend', 'offset'].every(k => typeof data[k] === 'string')) {
              const message = game.messages.get(data.messageId)
              if (message) {
                const request = { messageId: data.messageId, actorUuid: data.actorUuid, spend: data.spend, offset: data.offset }
                switch (message.flags[FOLDER_ID]?.load?.as) {
                  case 'CoC7ChatCombatRanged':
                    await CoC7PulpLuckSpends.once(request, () => CoC7ChatCombatRanged.makeLuckSpend(message, request))
                    break
                  case 'CoC7ChatDamage':
                    await CoC7PulpLuckSpends.once(request, () => CoC7ChatDamage.makeLuckSpend(message, request))
                    break
                  case 'CoC7ConCheck':
                    await CoC7PulpLuckSpends.once(request, () => CoC7ConCheck.makeLuckSpend(message, request))
                    break
                  case 'CoC7HangingOn':
                    await CoC7PulpLuckSpends.once(request, () => CoC7HangingOn.makeLuckSpend(message, request))
                    break
                }
              }
            }
            break
          case 'sanCheckBoutDuration':
            if (typeof data.messageId === 'string' && typeof data.roll === 'object' && data.roll !== null) {
              const message = game.messages.get(data.messageId)
              if (message) {
                await CoC7SanCheckCard.keeperEntersBout(message, data.roll)
              }
            }
            break
          case 'thanksUpdatedMessage':
            if (['messageId'].every(k => typeof data[k] !== 'undefined')) {
              const index = game[FOLDER_ID].messagePermissionQueue.findIndex(o => o.messageId === data.messageId)
              if (index > -1) {
                game[FOLDER_ID].messagePermissionQueue.splice(data.index, 1)
                CoC7SystemSocket.messagePermissionQueue(data.messageId)
              }
            }
            break
          case 'updateMessage':
            if (['messageId', 'updates'].every(k => typeof data[k] !== 'undefined')) {
              const message = game.messages.get(data.messageId)
              if (message) {
                await message.update(data.updates)
                switch (message.flags[FOLDER_ID]?.load?.as) {
                  case 'CoC7Check':
                    (await CoC7Check.loadFromMessage(message)).runCallback()
                    break
                  case 'CoC7ConCheck':
                    (await CoC7ConCheck.loadFromMessage(message)).runCallback()
                    break
                }
                CoC7SystemSocket.triggerSocket({
                  type: 'thanksUpdatedMessage',
                  messageId: data.messageId,
                  listener: data.from
                })
              }
            }
            break
          case 'callbackCheck':
            (await CoC7Check.loadFromMessage(game.messages.get(data.messageId))).runCallback()
            break
          case 'callbackConCheck':
            (await CoC7ConCheck.loadFromMessage(game.messages.get(data.messageId))).runCallback()
            break
        }
      }
    } else {
      switch (data.type) {
        case 'lockOpenCharacterSheets':
          CoC7Utilities.lockOpenCharacterSheets()
          break
        case 'refreshOpenDocumentSheet':
          CoC7Utilities.refreshOpenDocumentSheet(data.uuid)
          break
        case 'refreshOpenOwnerCharacterSheets':
          CoC7Utilities.refreshOpenOwnerCharacterSheets()
          break
        case 'toggleMapNotes':
          game.settings.set('core', foundry.canvas.layers.NotesLayer.TOGGLE_SETTING, data.toggle === true)
          break
      }
    }
  }

  /**
   * Process a message queue if multiple users are trying to update the same message
   * @param {string} messageId
   */
  static async messagePermissionQueue (messageId) {
    const index = game[FOLDER_ID].messagePermissionQueue.findIndex(o => o.messageId === messageId)
    if (index > -1) {
      const data = game[FOLDER_ID].messagePermissionQueue[index]
      const message = game.messages.get(data.messageId)
      if (message) {
        await message.update({
          author: data.who
        })
        game.socket.emit('system.' + FOLDER_ID, {
          type: 'updateMessage',
          listener: data.who,
          messageId: data.messageId,
          updates: data.updates,
          from: game.user.id
        })
      }
    }
  }

  /**
   * Ask keeper to perform a function
   * @param {object} data
   * @returns {boolean}
   */
  static requestKeeperAction (data) {
    if (game.user.isGM) {
      data.listener = game.user.id
      CoC7SystemSocket.callSocket(data)
      return true
    } else {
      const keeper = game.users.find(u => u.active && u.isGM)
      if (keeper) {
        data.listener = keeper.id
        game.socket.emit('system.' + FOLDER_ID, data)
        return true
      } else {
        ui.notifications.error('CoC7.ErrorMissingKeeperUser', { localize: true })
        return false
      }
    }
  }

  /**
   * Trigger the payload and also run as current user
   * @param {object} data
   * @param {string} data.type
   * @param {string|undefined} data.listener Should not be used if for a specific user
   */
  static triggerSocket (data) {
    game.socket.emit('system.' + FOLDER_ID, data)
    CoC7SystemSocket.callSocket(data)
  }

  /**
   * Allow selected User to edit Message if they Own the Actor, then pass back updates.
   * The main reason for this is to get DSN to roll the Users dice while still using the message.rolls
   * @param {object} data
   */
  static async allowUserToUpdateMessage (data) {
    if (['messageId', 'who', 'updates'].every(k => typeof data[k] !== 'undefined')) {
      const message = game.messages.get(data.messageId)
      const user = game.users.get(data.who)
      if (message && user && (await CoC7Utilities.canModifyActor({ message, user })).length) {
        const index = game[FOLDER_ID].messagePermissionQueue.findIndex(o => o.messageId === data.messageId)
        game[FOLDER_ID].messagePermissionQueue.push(data)
        if (index === -1) {
          CoC7SystemSocket.messagePermissionQueue(data.messageId)
        }
      }
    }
  }
}
