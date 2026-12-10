import CoC7BoutOfMadness from '../../apps/bout-of-madness.js'
import CoC7Burn from '../../apps/burn.js'
import CoC7HangingOn from '../../apps/hanging-on.js'

export default class CoC7ModelsCombatDocumentClass extends Combat {
  /**
   * A combatant's turn starts; core calls this on the active Gamemaster's client alone, after the turn is saved, and calls nothing on a step back, before Foundry 14's own expiry of the turn's effects (diary decision 2026-12-06: the turn-start burn in the Combat document) (diary decision 2026-12-10: the bout counted down in combat)
   * @param {Document} combatant
   * @param {object} context
   * @param {int} context.round
   * @param {int} context.turn
   * @param {boolean} context.skipped
   */
  async _onStartTurn (combatant, context) {
    await super._onStartTurn(combatant, context)
    await CoC7Burn.startTurn(this, combatant, context)
    await CoC7HangingOn.startTurn(this, combatant, context)
    await CoC7BoutOfMadness.startTurn(this, combatant, context)
  }

  /**
   * A combatant's turn ends; core calls this as it calls _onStartTurn, before the start of the turn that follows, and, where the turn order changes, with the combat's current round and turn (diary decision 2026-12-09: Hanging On to consciousness)
   * @param {Document} combatant
   * @param {object} context
   * @param {int} context.round
   * @param {int} context.turn
   * @param {boolean} context.skipped
   */
  async _onEndTurn (combatant, context) {
    await super._onEndTurn(combatant, context)
    await CoC7HangingOn.endTurn(this, combatant, context)
  }

  /**
   * The combat was deleted, as the Keeper's End Combat does, on every client: the active Gamemaster's removes its combatants' Hanging On and Bout of Madness where the combat had started, a combat never begun having asked nothing (diary decision 2026-12-09: a combat's end removes Hanging On) (diary decision 2026-12-09: a combat never begun leaves Hanging On) (diary decision 2026-12-10: the bout counted down in combat)
   * @param {object} options
   * @param {string} userId
   */
  _onDelete (options, userId) {
    super._onDelete(options, userId)
    if (game.user.isActiveGM && this.started) {
      CoC7HangingOn.endCombat(this)
      CoC7BoutOfMadness.endCombat(this)
    }
  }
}
