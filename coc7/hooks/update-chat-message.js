import { FOLDER_ID } from '../constants.js'
import CoC7ConCheck from '../apps/con-check.js'

/**
 * Chat Message was updated
 * @param {documents.ChatMessage} message
 * @param {object} changed
 * @param {object} options
 * @param {string} userId
 * @returns {Promise|undefined} what the card does, which Foundry does not wait for
 */
export default function (message, changed, options, userId) {
  if (message.flags?.[FOLDER_ID]?.load?.as === 'CoC7ConCheck') {
    return CoC7ConCheck._onUpdateMessage(message, userId)
  }
}
