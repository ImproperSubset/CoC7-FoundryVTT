import CoC7Burn from '../apps/burn.js'

/**
 * Weapon Hit CoC7, called on the client that dealt the hit's damage
 * @param {object} context the hit, as CoC7WeaponEffectScripts.hit gives it
 */
export default async function (context) {
  await CoC7Burn.hit(context)
}
