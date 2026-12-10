import { documents } from './foundry-stubs.js'
import { serverRoundTrip } from './active-effects.js'

/**
 * The chat messages the cards are, keyed by id, which game.messages finds
 */
export const messages = {}
game.messages = { get: id => messages[id] }

/**
 * A card's message as Foundry keeps it, which the users given may update, its update saved once the server has it, merging the card's saved values; registered for game.messages
 * @param {string} id
 * @param {object} load the card's saved values
 * @param {object} options
 * @param {Array} options.rolls
 * @param {string} options.content
 * @param {Array} options.updaters the ids of the users who may update it
 * @returns {object}
 */
export function cardMessage (id, load, { rolls = [], content = '', updaters = ['keeper'] } = {}) {
  const message = {
    id,
    content,
    rolls,
    flags: { CoC7: { load: structuredClone(load) } },
    canUserModify (user) {
      return updaters.includes(user.id)
    },
    toObject () {
      return structuredClone({ flags: this.flags })
    },
    async update (changes) {
      await serverRoundTrip()
      if (typeof changes.content !== 'undefined') {
        this.content = changes.content
      }
      Object.assign(this.flags.CoC7.load, structuredClone(changes.flags?.CoC7?.load ?? {}))
      for (const key in changes) {
        if (key.startsWith('flags.CoC7.load.')) {
          this.flags.CoC7.load[key.substring(16)] = structuredClone(changes[key])
        }
      }
      return this
    }
  }
  messages[id] = message
  return message
}

/**
 * The damage card of a 1D10 club hit on the target by an attacker with no damage bonus, its damage rolled, armour ignored, not yet inflicted
 * @param {object} actor the target
 * @param {int} total the damage rolled
 * @returns {object}
 */
export function damageCardMessage (actor, total) {
  documents['Actor.attacker'] = { isToken: false, img: '', name: 'Attacker', uuid: 'Actor.attacker', system: { attribs: { db: { value: '0' } } } }
  documents['Item.club'] = { name: 'Club', img: '', uuid: 'Item.club', system: { description: { value: '' }, properties: { addb: false, ahdb: false, spcl: false }, range: { normal: { damage: '1D10' } } } }
  return cardMessage('damage', {
    as: 'CoC7ChatDamage',
    actorUuids: ['Actor.attacker', actor.uuid],
    attackerUuid: 'Actor.attacker',
    cardOpen: true,
    damageRange: 'normal',
    ignoreArmor: true,
    isCritical: false,
    isDamageInflicted: false,
    isImpale: false,
    itemUuid: 'Item.club',
    resultText: '',
    rollDamage: true,
    targetArmor: '0',
    targetUuid: actor.uuid
  }, { rolls: [{ total, render: async () => '' }] })
}
