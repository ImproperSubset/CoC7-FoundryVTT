import CoC7Burn from '../../apps/burn.js'

export default class CoC7ModelsCombatDocumentClass extends Combat {
  /**
   * A combatant's turn starts; core calls this on the active Gamemaster's client alone, after the turn is saved, and calls nothing on a step back (diary decision 2026-12-06: the turn-start burn in the Combat document)
   * @param {Document} combatant
   * @param {object} context
   * @param {int} context.round
   * @param {int} context.turn
   * @param {boolean} context.skipped
   */
  async _onStartTurn (combatant, context) {
    await super._onStartTurn(combatant, context)
    await CoC7Burn.startTurn(this, combatant, context)
  }
}
