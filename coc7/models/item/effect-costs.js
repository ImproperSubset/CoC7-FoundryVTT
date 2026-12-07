export default class CoC7ModelsItemEffectCosts {
  /**
   * Costs an item's own ActiveEffects set, one empty text for each cost the spell cost picker lists; never saved, and an own property each, as Foundry merges a change into an own property and assigns over any other (diary decision 2026-12-05: weapon costs set by weapon effects)
   * @returns {object}
   */
  static empty () {
    return CONFIG.Item.dataModels.spell.availableCosts().reduce((c, e) => { c[e.value] = ''; return c }, {})
  }

  /**
   * Costs set, those left empty skipped
   * @param {object} costs
   * @returns {Array} costs, each { modify, value }
   */
  static set (costs) {
    return Object.keys(costs ?? {}).filter(k => (costs[k] ?? '').toString().trim() !== '').map(k => ({ modify: k, value: costs[k] }))
  }
}
