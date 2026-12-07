import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { loadAll } from 'js-yaml'

/**
 * Read every document in a compendium source file
 * @param {string} name
 * @returns {Array}
 */
function compendium (name) {
  return loadAll(fs.readFileSync(new URL('../compendiums/' + name + '.yaml', import.meta.url), 'utf8')).filter(doc => doc)
}

test('the Unarmed weapon uses a skill that exists', () => {
  const unarmed = compendium('en-items').find(doc => doc._id === '3elxAwnv7WCUNwng') // cspell:disable-line
  assert.equal(unarmed.name, 'Unarmed')
  const skill = compendium('en-skills').find(doc => doc.type === 'skill' && doc.flags?.CoC7?.cocidFlag?.id === unarmed.system.skill.main.name)
  assert.equal(skill?.name, 'Fighting (Brawl)')
})

test('the Mnvr weapon is a no-damage Brawl maneuver without damage bonus in Hand-to-Hand Weapons', () => {
  const weapons = compendium('en-wiki-weapons')
  const mnvr = weapons.find(doc => doc.flags?.CoC7?.cocidFlag?.id === 'i.weapon.mnvr')
  assert.equal(mnvr.name, 'Mnvr')
  assert.equal(weapons.find(doc => doc._id === mnvr.folder)?.name, 'Hand-to-Hand Weapons')
  assert.equal(mnvr.system.range.normal.damage, '')
  assert.deepEqual(mnvr.system.properties, { rngd: false, mnvr: true, addb: false })
  const skill = compendium('en-skills').find(doc => doc.type === 'skill' && doc.flags?.CoC7?.cocidFlag?.id === mnvr.system.skill.main.name)
  assert.equal(skill?.name, 'Fighting (Brawl)')
})

test('Hand-to-Hand Weapons has a copy of the Unarmed weapon', () => {
  const unarmed = compendium('en-items').find(doc => doc._id === '3elxAwnv7WCUNwng') // cspell:disable-line
  const weapons = compendium('en-wiki-weapons')
  const copy = weapons.find(doc => doc.flags?.CoC7?.cocidFlag?.id === unarmed.flags.CoC7.cocidFlag.id)
  assert.equal(weapons.find(doc => doc._id === copy.folder)?.name, 'Hand-to-Hand Weapons')
  for (const key of ['name', 'type', 'img']) {
    assert.equal(copy[key], unarmed[key])
  }
  assert.equal(copy.system.skill.main.name, unarmed.system.skill.main.name)
  assert.equal(copy.system.range.normal.damage, unarmed.system.range.normal.damage)
  assert.deepEqual(copy.system.properties, unarmed.system.properties)
  assert.deepEqual(copy.flags, unarmed.flags)
})

/**
 * The hh-items pack's Flame Pistol
 * @returns {object}
 */
function flamePistol () {
  return compendium('en-hh-items').find(doc => doc.name === 'Flame Pistol')
}

test('the hh-items Flame Pistol has The Two-Headed Serpent\'s numbers, Impale, Burn and No ammunition, and a Handgun skill that exists', () => {
  const pistol = flamePistol()
  assert.equal(pistol.type, 'weapon')
  assert.equal(pistol.system.range.normal.damage, '1D10')
  assert.equal(pistol.system.range.normal.value, 15)
  assert.deepEqual(pistol.system.usesPerRound, { normal: '1', max: '3' })
  // No magazine and no rounds: No ammunition spends none, so magic points are its only limit
  assert.deepEqual([pistol.system.bullets, pistol.system.ammo], [null, 0])
  assert.deepEqual(pistol.system.properties, { rngd: true, impl: true, burn: true, noAmmo: true })
  const skill = compendium('en-skills').find(doc => doc.type === 'skill' && doc.flags?.CoC7?.cocidFlag?.id === pistol.system.skill.main.name)
  assert.equal(skill?.name, 'Firearms (Handgun)')
})

test('the hh-items Flame Pistol\'s own effects give one penalty die and cost 1 MP a shot, switched on and kept off the wielder', () => {
  const effects = flamePistol().effects
  assert.deepEqual(effects.map(e => [e.name, e.disabled, e.transfer]), [
    ['Human wielder', false, false],
    ['Draws on magic points', false, false],
    ['Flame Pistol: explodes on a fumble', false, false]
  ])
  // Foundry 13's modes: 2 Add, 5 Override
  assert.deepEqual(effects[0].changes, [{ key: 'system.bonusDice', mode: 2, value: '-1' }])
  assert.deepEqual(effects[1].changes, [{ key: 'system.attackCost.mp', mode: 5, value: '1' }])
})

/**
 * Run the Flame Pistol's fumble script as Effect Macro runs it, this the context, with the Foundry globals it uses
 * @param {object} context
 * @returns {Promise<Array>} what the script did, in order
 */
async function runFumbleScript (context) {
  const done = []
  const script = flamePistol().effects[2].flags.effectmacro.never.script
  const AsyncFunction = (async () => {}).constructor
  const Roll = class {
    /**
     * Remember the formula
     * @param {string} formula
     */
    constructor (formula) {
      this.formula = formula
    }

    /**
     * Roll 13
     * @returns {object}
     */
    async evaluate () {
      this.total = 13
      return this
    }

    /**
     * Post the roll
     * @param {object} data
     */
    async toMessage (data) {
      done.push(['roll', this.formula, this.total, data.flavor])
    }
  }
  const ChatMessage = { getSpeaker: () => ({}) }
  const game = {
    CoC7: {
      requestBurnLuck: async (request) => {
        done.push(['requestBurnLuck', request])
      }
    }
  }
  if (context.attacker) {
    context.attacker.dealDamage = async (amount, options) => {
      done.push(['dealDamage', amount, options])
    }
  }
  await new AsyncFunction('Roll', 'ChatMessage', 'game', script).call(context, Roll, ChatMessage, game)
  return done
}

test('the Flame Pistol\'s fumble script explodes for 2D10 to the wielder, armour ignored, then asks for Burn\'s Luck at 2', async () => {
  const wielder = {}
  const weapon = { name: 'Flame Pistol' }
  assert.deepEqual(await runFumbleScript({ event: 'fumble', attacker: wielder, weapon }), [
    ['roll', '2D10', 13, 'Flame Pistol explodes'],
    ['dealDamage', 13, { ignoreArmor: true }],
    // 2D10 rolls at least 1+1
    ['requestBurnLuck', { actor: wielder, weapon, amount: 2 }]
  ])
})

test('the Flame Pistol\'s fumble script does nothing on a hit or a check\'s result', async () => {
  assert.deepEqual(await runFumbleScript({ event: 'hit', attacker: {}, weapon: {} }), [])
  assert.deepEqual(await runFumbleScript({ event: 'check result', actor: {} }), [])
})

test('the hh-items Psychometry is a skill whose own effect, switched on and kept off its user, costs 1D6+4 MP a roll, under a CoC ID no system skill uses', () => {
  const psychometry = compendium('en-hh-items').find(doc => doc.name === 'Psychometry')
  assert.equal(psychometry.type, 'skill')
  assert.equal(psychometry.flags.CoC7.cocidFlag.id, 'i.skill.psychometry')
  assert.equal(compendium('en-skills').find(doc => doc.flags?.CoC7?.cocidFlag?.id === 'i.skill.psychometry'), undefined)
  assert.deepEqual(psychometry.effects.map(e => [e.name, e.disabled, e.transfer]), [['Drains magic points', false, false]])
  // Foundry 13's mode 5, Override, the only mode a skill's own cost takes
  assert.deepEqual(psychometry.effects[0].changes, [{ key: 'system.skillCost.mp', mode: 5, value: '1D6+4' }])
})
