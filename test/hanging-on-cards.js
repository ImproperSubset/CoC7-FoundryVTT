import { documents, settings } from './foundry-stubs.js'
import { serverRoundTrip } from './active-effects.js'
import { cardMessage, damageCardMessage } from './chat-cards.js'
import assert from 'node:assert/strict'
import CoC7ChatDamage from '../coc7/apps/chat-damage.js'
import CoC7ConCheck from '../coc7/apps/con-check.js'
import CoC7DeleteActiveEffect from '../coc7/hooks/delete-active-effect.js'
import CoC7ModelsCombatDocumentClass from '../coc7/models/combat/document-class.js'
import CoC7PulpLuckSpends from '../coc7/apps/pulp-luck-spends.js'
import CoC7SystemSocket from '../coc7/apps/system-socket.js'
import CoC7WeaponEffectScripts from '../coc7/apps/weapon-effect-scripts.js'
import { healRoll, investigator, pulpLuckSpends } from './wounded.js'

// The Hanging On tests' world and cards, shared by hanging-on.test.js and hanging-on-api.test.js
// Pulp Cthulhu v1.7 p. 61, Avoiding Unconsciousness: "spend 1 Luck point to remain conscious until the end of the current round. For each successive round thereafter ... the cost doubles—2, 4, 8, 16 ... and should be spent at the start of each round"; "As soon as their Luck points run out or if they no longer wish to spend Luck, they immediately fall unconscious"; Jake spends 1, 2 and 4, then "doesn't spend Luck points, and automatically falls unconscious". The fork asks at the start of the hero's own turn, each spend keeping the hero conscious until then (diary decision 2026-12-09: Hanging On to consciousness)
// The hero is Harvey of wounded.js, 15 maximum hit points and 50 Luck, under Pulp's Ignore Major Wounds: Pulp Cthulhu p. 66, half or more to zero leaves the hero dying and unconscious
settings.displayActorOnCard = false
settings.pulpRuleIgnoreMajorWounds = true
settings.rollMode = 'publicroll' // cspell:disable-line
export const warnings = []
globalThis.ui = { notifications: { warn: key => warnings.push(key), error: key => warnings.push(key) } }
game.combats = []
game.combat = null
game.userId = 'keeper'
export const keeper = { id: 'keeper', isGM: true, isActiveGM: true }
export const player = { id: 'player', isGM: false, isActiveGM: false }
game.user = keeper
game.users = [{ id: 'keeper', active: true, isGM: true }]
export const emitted = []
game.socket = { emit: (name, data) => emitted.push(data) }
// The key and the data it was given, as name=value
game.i18n.format = (key, data) => key + ' ' + Object.entries(data).map(([name, value]) => name + '=' + value).join(' ')
// A card's content is the data its template was given, so a test reads what the card shows
foundry.applications.handlebars.renderTemplate = async (path, data) => JSON.stringify(data)
foundry.utils.diffObject = (...objects) => objects[1]
let nextId = 0
foundry.utils.randomID = () => 'card' + (++nextId)
Hooks.call = () => {}

/**
 * Chat messages created, each the message
 */
export const created = []

globalThis.Roll = class {
  /**
   * A heal's roll
   * @param {string} formula
   */
  constructor (formula) {
    this.formula = formula
  }

  /**
   * Roll the heal, its die fixed by wounded.js's healDice
   * @returns {object}
   */
  async roll () {
    return healRoll(this.formula)
  }
}

globalThis.ChatMessage = {
  create: async (data, options = {}) => {
    await serverRoundTrip()
    const message = cardMessage((options.keepId ? data._id : 'message' + (++nextId)), data.flags?.CoC7?.load ?? {}, { rolls: data.rolls, content: data.content })
    created.push(message)
    return message
  },
  getSpeaker: () => ({})
}

/**
 * The turn's cards posted for Hanging On
 * @returns {Array}
 */
export function turnCards () {
  return created.filter(message => message.flags.CoC7?.load?.as === 'CoC7HangingOn')
}

/**
 * What a turn's card shows: its payment offered, and its lines
 * @param {object} message
 * @returns {object} { offered, spent, lapsed, intro }
 */
export function shown (message) {
  const data = JSON.parse(message.content)
  return { offered: data.luckSpends.map(row => row.spend), spent: data.luckSpentLines, lapsed: data.lapsed, intro: data.intro }
}

/**
 * A hero owned by the player, findable by its uuid, whose deleted effects call the deleteActiveEffect hook on this client, as Foundry's do
 * @param {object} options investigator's
 * @returns {object}
 */
export function hero (options = {}) {
  const actor = investigator(options)
  Object.defineProperty(actor, 'name', { value: 'Jake' })
  Object.defineProperty(actor, 'canUserModify', { value: user => user.isGM || user.id === 'player' })
  documents[actor.uuid] = actor
  const deleteEmbeddedDocuments = actor.deleteEmbeddedDocuments
  actor.deleteEmbeddedDocuments = async (type, ids) => {
    const deleted = actor.effects.filter(e => ids.includes(e.id))
    await deleteEmbeddedDocuments(type, ids)
    for (const effect of deleted) {
      await CoC7DeleteActiveEffect(effect, {}, game.userId)
    }
    // The hook's own updates, which Foundry does not wait for
    await serverRoundTrip()
  }
  return actor
}

/**
 * Does the actor hold Hanging On
 * @param {object} actor
 * @returns {boolean}
 */
export function hangingOn (actor) {
  return actor.statuses.has('hangingOn')
}

/**
 * Set up a test: Avoid Unconsciousness's setting on, the Keeper the user and connected, nothing posted, sent or warned
 * @param {object} t the test context
 */
export function setUp (t) {
  pulpLuckSpends(true)
  game.user = keeper
  game.userId = 'keeper'
  game.users = [{ id: 'keeper', active: true, isGM: true }]
  created.length = 0
  emitted.length = 0
  warnings.length = 0
  t.mock.method(CoC7ConCheck, 'create', async () => {})
  t.mock.method(CoC7WeaponEffectScripts, 'hit', async () => {})
}

/**
 * A damage card of a 1D10 hit on the hero, armour ignored, the Keeper's Inflict pain clicked
 * @param {object} actor
 * @param {int} total the damage rolled
 * @returns {Promise<object>} the damage card
 */
export async function damageCard (actor, total) {
  const message = damageCardMessage(actor, total)
  await CoC7ChatDamage._onClickEvent({ currentTarget: { dataset: { action: 'dealDamage' } } }, message)
  return message
}

/**
 * The hero knocked out by 8 on 8 on a damage card, then Avoid Unconsciousness's 1 Luck spent on the card, Pulp Cthulhu p. 61's first spend
 * @param {object} actor
 * @returns {Promise<object>} the damage card
 */
export async function knockedOutAndHangingOn (actor) {
  const message = await damageCard(actor, 8)
  await pay(message, actor, CoC7ChatDamage.makeLuckSpend)
  return message
}

/**
 * The hero knocked out and Hanging On on a damage card, in a combat whose round 1 has started at the hero's turn, posting its first turn's card
 * @param {object} actor
 * @param {string} id the combat's id
 * @returns {Promise<object>} combatWith's, and card the turn's card
 */
export async function atFirstTurn (actor, id) {
  await knockedOutAndHangingOn(actor)
  const turns = combatWith(actor, id)
  await turns.start(1)
  return { ...turns, card: turnCards().at(-1) }
}

/**
 * The player clicks a spend's button, Avoid Unconsciousness's by default, on a card the Keeper's client posted, so the player's page asks the Keeper's, which makes it
 * @param {object} message
 * @param {object} actor
 * @param {Function} make the card's own, which the player's page never calls
 * @param {string} spend
 */
export async function pay (message, actor, make = async () => assert.fail('the player cannot update the card'), spend = 'avoidUnconsciousness') {
  game.user = player
  game.userId = 'player'
  game.users = [{ id: 'keeper', active: true, isGM: true }]
  const event = {
    currentTarget: {
      dataset: { pulpLuckSpend: spend },
      closest: () => ({ dataset: { actorUuid: actor.uuid, offset: '' } })
    }
  }
  await CoC7PulpLuckSpends._onClickEvent(event, message, actor, request => make(message, request))
  game.user = keeper
  game.userId = 'keeper'
  const request = emitted.pop()
  if (request) {
    await CoC7SystemSocket.callSocket(request)
  }
}

/**
 * A combat whose one combatant is the actor, its current round and turn set as Foundry has them when it calls the turn events
 * @param {object} actor
 * @param {string} id
 * @returns {object} { combat, combatant, start, end }: start(round) and end(round, options) the turn events of the combatant's turn 0 in that round, the combat moved on as Foundry moves it first
 */
export function combatWith (actor, id = 'combat1') {
  const combat = new CoC7ModelsCombatDocumentClass()
  combat.id = id
  const combatant = { actor }
  combat.combatants = [combatant]
  return {
    combat,
    combatant,
    start: async (round, { skipped = false } = {}) => {
      combat.round = round
      combat.turn = 0
      await combat._onStartTurn(combatant, { round, turn: 0, skipped })
    },
    // The turn's end as a Next Turn makes it: the combat is on at the next turn, the other combatant's
    end: async (round, { skipped = false, at = { round, turn: 1 } } = {}) => {
      combat.round = at.round
      combat.turn = at.turn
      await combat._onEndTurn(combatant, { round, turn: 0, skipped })
    }
  }
}
