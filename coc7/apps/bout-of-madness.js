import { FOLDER_ID, STATUS_EFFECTS } from '../constants.js'
import CoC7Utilities from './utilities.js'

// Keeper Rulebook p. 157: a bout of madness played out in real time lasts 1D10 combat rounds; in a started combat it is counted down at the start of each of the investigator's turns, by the rounds left on the Bout of Madness effect's own duration, and ends at 0 or with the combat (diary decision 2026-12-10: the bout counted down in combat)
export default class CoC7BoutOfMadness {
  /**
   * The actor's Bout of Madness effects, enabled or not: Foundry 14 marks an effect expired, and so inactive, at a moment of its own
   * @param {Document|null} actor
   * @returns {Array}
   */
  static effects (actor) {
    return (actor?.effects ?? []).filter(e => e.statuses?.has(STATUS_EFFECTS.tempoInsane))
  }

  /**
   * The rounds left on a real-time Bout of Madness effect at this turn, from its duration as Foundry counts it from the round it began; null where it has no count in rounds
   * @param {Document} effect
   * @param {object} context
   * @param {int} context.round
   * @param {int} context.turn
   * @returns {int|null}
   */
  static roundsLeft (effect, context) {
    if (effect.getFlag(FOLDER_ID, 'realTime') !== true) {
      return null
    }
    effect.updateDuration(context)
    let remaining = effect.duration.remaining
    if (typeof remaining !== 'number' || !Number.isFinite(remaining)) {
      return null
    }
    /* // FoundryVTT V13 */
    if (game.release.generation < 14) {
      // Foundry 13 counts a turn as a hundredth of a round from the turn the effect began
      remaining = Math.round(remaining)
    }
    return remaining
  }

  /**
   * A combatant's turn starts, on the active Gamemaster's client: an actor in a real-time bout of madness has the rounds left whispered to its owners and the Keeper, or, with none left, the Bout of Madness removed and its end whispered; at most once a round
   * @param {Document} combat
   * @param {Document} combatant
   * @param {object} context
   * @param {int} context.round
   * @param {int} context.turn
   */
  static async startTurn (combat, combatant, context) {
    const actor = combatant?.actor
    for (const effect of CoC7BoutOfMadness.effects(actor)) {
      const remaining = CoC7BoutOfMadness.roundsLeft(effect, context)
      if (remaining === null) {
        continue
      }
      // A turn started again in the same round, by a step back and forward or a change of order, says nothing a second time
      const state = effect.getFlag(FOLDER_ID, 'boutTurn')
      if (state?.combatId === combat.id && state.round >= context.round) {
        continue
      }
      if (remaining > 0) {
        await effect.setFlag(FOLDER_ID, 'boutTurn', { combatId: combat.id, round: context.round })
        await CoC7BoutOfMadness.#whisper(actor, game.i18n.format('CoC7.BoutRoundsLeft', { rounds: remaining }))
      } else {
        await actor.conditionsUnset([STATUS_EFFECTS.tempoInsane])
        await CoC7BoutOfMadness.#whisper(actor, game.i18n.localize('CoC7.BoutEnded'))
      }
      return
    }
  }

  /**
   * A started combat ends, on the active Gamemaster's client: each combatant's bout of madness ends with it (diary decision 2026-12-10: the bout counted down in combat)
   * @param {Document} combat
   */
  static async endCombat (combat) {
    for (const actor of CoC7Utilities.combatantActors(combat)) {
      if (CoC7BoutOfMadness.effects(actor).length || actor.hasTempoInsane) {
        await actor.conditionsUnset([STATUS_EFFECTS.tempoInsane])
        await CoC7BoutOfMadness.#whisper(actor, game.i18n.localize('CoC7.BoutEnded'))
      }
    }
  }

  /**
   * Whisper a line about the actor's bout to its owners and the Keeper
   * @param {Document} actor
   * @param {string} content
   */
  static async #whisper (actor, content) {
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content,
      whisper: game.users.filter(user => user.isGM || actor.testUserPermission(user, 'OWNER')).map(user => user.id)
    })
  }
}
