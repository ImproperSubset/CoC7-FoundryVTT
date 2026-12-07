import { documents, settings } from './foundry-stubs.js'
import { savedRangedMessage } from './combat-cards.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import CoC7ChatCombatRanged from '../coc7/apps/chat-combat-ranged.js'

settings.ddtRuleShootingWithOffHand = false
settings.disregardAmmo = false
settings.disregardUsePerRound = false
settings.displayActorOnCard = false
settings.pulpRuleLuckMalfunction = false
settings.pulpRuleProne = false

/**
 * Create a weapon with only the data the combat card reads
 * @param {boolean} shotgun
 * @returns {object}
 */
function weapon (shotgun) {
  return {
    name: (shotgun ? '20-gauge Shotgun' : '.45 Automatic'),
    img: '',
    uuid: 'Item.weapon',
    system: {
      ammo: 7,
      description: {
        value: ''
      },
      properties: {
        shotgun,
        spcl: false
      },
      range: (shotgun
        ? {
          normal: { damage: '2D6' },
          long: { damage: '1D6' },
          extreme: { damage: '1D3' }
        }
        : {
          normal: { damage: '1D10+2' },
          long: { damage: null },
          extreme: { damage: null }
        }),
      usesPerRound: {
        max: 1
      }
    }
  }
}

/**
 * Load a combat card with one target and return that target's template data
 * @param {boolean} shotgun
 * @param {string} band normal, long or extreme
 * @param {Array} poolKeys
 * @returns {object}
 */
async function target (shotgun, band, poolKeys = []) {
  documents['Actor.attacker'] = undefined
  documents['Item.weapon'] = weapon(shotgun)
  const message = savedRangedMessage({
    targets: [{
      uuid: '',
      extremeRange: band === 'extreme',
      longRange: band === 'long',
      outOfRange: false,
      poolKeys,
      poolModifier: 0
    }]
  })
  const card = await CoC7ChatCombatRanged.loadFromMessage(message)
  const data = await card.getTemplateData()
  return {
    damage: data.targets[0].damage,
    difficulty: data.targets[0].difficulty,
    finalPoolModifier: data.targets[0].finalPoolModifier
  }
}

for (const [shotgun, band, damage, difficulty] of [
  [false, 'normal', '1D10+2', 1],
  [false, 'long', '1D10+2', 2],
  [false, 'extreme', '1D10+2', 3],
  [true, 'normal', '2D6', 1],
  [true, 'long', '1D6', 1],
  [true, 'extreme', '1D3', 1]
]) {
  test((shotgun ? 'shotgun' : 'pistol') + ' at ' + band + ' range', async () => {
    assert.deepEqual(await target(shotgun, band), { damage, difficulty, finalPoolModifier: 0 })
  })
}

for (const [poolKeys, finalPoolModifier, difficulty] of [
  [['proneTargetRanged'], -1, 1],
  [['proneShooter'], 1, 1],
  [['proneShooter', 'proneTargetRanged'], 0, 1],
  [['proneTargetRanged', 'sizeSmall'], -2, 1],
  [['cover', 'proneTargetRanged', 'sizeSmall'], -2, 2]
]) {
  test('pistol at normal range with ' + poolKeys.join(', '), async () => {
    settings.pulpRuleProne = true
    assert.deepEqual(await target(false, 'normal', poolKeys), { damage: '1D10+2', difficulty, finalPoolModifier })
    settings.pulpRuleProne = false
  })
}

for (const [noAmmo, outOfAmmo] of [
  [false, true],
  [true, false]
]) {
  test('a pistol with no rounds ' + (noAmmo ? 'and No ammunition is not' : 'is') + ' out of ammunition', async () => {
    documents['Actor.attacker'] = undefined
    const pistol = weapon(false)
    pistol.system.ammo = 0
    pistol.system.properties.noAmmo = noAmmo
    documents['Item.weapon'] = pistol
    const card = await CoC7ChatCombatRanged.loadFromMessage(savedRangedMessage({ targets: [{ uuid: '', poolKeys: [], poolModifier: 0 }] }))
    const data = await card.getTemplateData()
    assert.deepEqual({ outOfAmmo: data.outOfAmmo, noAmmo: data.noAmmo }, { outOfAmmo, noAmmo })
  })
}
