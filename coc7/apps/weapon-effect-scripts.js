// Behaviour a weapon carries as world data runs from its own ActiveEffects' Effect Macro scripts, so the attack flow grows no branch for each mechanic (diary decision 2026-12-06: on-hit behaviour through Effect Macro)
export default class CoC7WeaponEffectScripts {
  /**
   * Run the Effect Macro script "When called by external methods" of each of the weapon's enabled ActiveEffects that has one, doing nothing where Effect Macro is not active
   * @param {Document} weapon
   * @param {object} context the script's this
   */
  static async callScripts (weapon, context) {
    if (typeof globalThis.effectmacro?.utils?.callMacro !== 'function') {
      return
    }
    for (const effect of weapon.effects ?? []) {
      // hasMacro first, callMacro warns where the effect has no such script
      if (effect.active && globalThis.effectmacro.utils.hasMacro(effect, 'never')) {
        // One effect's broken script stops neither the others nor the hook
        try {
          await globalThis.effectmacro.utils.callMacro(effect, 'never', context)
        } catch (err) {
          console.error(err)
        }
      }
    }
  }

  /**
   * A weapon hit whose damage was dealt: run the weapon's on-hit scripts, then announce the hit as the weaponHitCoC7 hook
   * @param {object} options
   * @param {Document} options.attacker
   * @param {Document} options.target
   * @param {Document} options.weapon
   * @param {int} options.damage damage dealt, 0 where armor took it all
   * @param {boolean} options.isCritical
   */
  static async hit ({ attacker, target, weapon, damage, isCritical }) {
    if (weapon?.type !== 'weapon') {
      return
    }
    const context = {
      event: 'hit',
      attacker,
      target,
      weapon,
      damage,
      isCritical
    }
    await CoC7WeaponEffectScripts.callScripts(weapon, context)
    Hooks.callAll('weaponHitCoC7', context)
  }

  /**
   * A weapon's attack roll fumbled, once per attack card: run the weapon's fumble scripts, then announce the fumble as the weaponFumbleCoC7 hook (diary decision 2026-12-06: a weapon's fumble through Effect Macro)
   * @param {object} options
   * @param {Document} options.attacker
   * @param {Document} options.weapon
   */
  static async fumble ({ attacker, weapon }) {
    if (weapon?.type !== 'weapon') {
      return
    }
    const context = {
      event: 'fumble',
      attacker,
      weapon
    }
    await CoC7WeaponEffectScripts.callScripts(weapon, context)
    Hooks.callAll('weaponFumbleCoC7', context)
  }
}
