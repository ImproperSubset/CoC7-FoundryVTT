import { documents, settings } from './foundry-stubs.js'
import { actor, savedRangedMessage } from './combat-cards.js'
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

/**
 * Load a combat card firing multiple shots at one target, its attacker holding a talent that disables the multiple shots penalty die
 * @param {string|undefined} cocids the skill CoC IDs the talent lists
 * @param {string} skillCoCID the CoC ID of the weapon's main skill
 * @param {object} options
 * @param {string} options.altSkillCoCID the CoC ID of the weapon's alternative skill, none when undefined
 * @param {boolean} options.burst whether the shots are bursts, which roll the alternative skill
 * @returns {object} the target's final pool modifier and the attacker's talents shown
 */
async function multipleShots (cocids, skillCoCID, { altSkillCoCID, burst = false } = {}) {
  documents['Actor.attacker'] = actor({ disable: ['codedMultipleShots'], cocids, skillCoCID, altSkillCoCID })
  const pistol = weapon(false)
  pistol.type = 'weapon'
  pistol.system.skill = { main: { id: 'skill' }, alternativ: { id: (typeof altSkillCoCID === 'undefined' ? '' : 'altSkill') } }
  documents['Item.weapon'] = pistol
  const card = await CoC7ChatCombatRanged.loadFromMessage(savedRangedMessage({ burst, multipleShots: true, singleShot: false, targets: [{ uuid: '', poolKeys: [], poolModifier: 0 }] }))
  const data = await card.getTemplateData()
  return { finalPoolModifier: data.targets[0].finalPoolModifier, attackerTalent: data.attackerTalent }
}

// Rapid Fire, "no penalty die for multiple handgun shots", set up with the Handgun skill listed (diary decision 2026-12-09: Disable Combat Pool Modifiers limited by skill)
// Multiple shots without the talent take one penalty die, "One penalty die for multiple shots"
for (const [cocids, skillCoCID, finalPoolModifier, attackerTalent] of [
  ['i.skill.firearms-handgun', 'i.skill.firearms-handgun', 0, ['codedMultipleShots']],
  ['i.skill.firearms-handgun', 'i.skill.firearms-rifle-shotgun', -1, []],
  ['i.skill.firearms-rifle-shotgun, i.skill.firearms-handgun', 'i.skill.firearms-handgun', 0, ['codedMultipleShots']],
  ['i.skill.firearms-*', 'i.skill.firearms-rifle-shotgun', 0, ['codedMultipleShots']],
  ['', 'i.skill.firearms-rifle-shotgun', 0, ['codedMultipleShots']],
  [undefined, 'i.skill.firearms-rifle-shotgun', 0, ['codedMultipleShots']]
]) {
  test('multiple shots with a ' + skillCoCID + ' weapon and a talent listing ' + JSON.stringify(cocids) + ' take ' + -finalPoolModifier + ' penalty dice', async () => {
    assert.deepEqual(await multipleShots(cocids, skillCoCID), { finalPoolModifier, attackerTalent })
  })
}

// A burst rolls the weapon's alternative skill, so a talent's skill list is matched against it (diary decision 2026-12-09: Disable Combat Pool Modifiers limited by skill)
for (const [cocids, burst, finalPoolModifier] of [
  ['i.skill.firearms-handgun', true, -1],
  ['i.skill.firearms-smg', true, 0],
  ['i.skill.firearms-handgun', false, 0],
  ['i.skill.firearms-smg', false, -1]
]) {
  test('multiple ' + (burst ? 'bursts' : 'single shots') + ' from a weapon of Handgun with SMG for bursts, a talent listing ' + cocids + ', take ' + -finalPoolModifier + ' penalty dice', async () => {
    assert.equal((await multipleShots(cocids, 'i.skill.firearms-handgun', { altSkillCoCID: 'i.skill.firearms-smg', burst })).finalPoolModifier, finalPoolModifier)
  })
}
