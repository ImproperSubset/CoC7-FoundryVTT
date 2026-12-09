// Live tests of a Disable Combat Pool Modifiers talent limited by skill, read from the multiple shots cases in test/chat-combat-ranged.test.js: Rapid Fire, set up as on the operator's investigator with "One penalty die for multiple shots" disabled and the Handgun skill listed, takes away the multiple shots penalty die from a handgun's shots and not from a rifle's, and is listed on the card as the attacker's talent only for the handgun
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, Firearms (Handgun) 60, CoC ID i.skill.firearms-handgun; Live Target, an NPC
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0, then a tens die for each bonus or penalty die
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const NAME = 'Rapid Fire with a handgun and with a rifle: no penalty die for multiple handgun shots, one for multiple rifle shots'

const results = await runScenarios([
  // Source: Pulp Cthulhu, p. 25, "Table 5: Combat Talents", Rapid Fire, the page the operator gave, whose text in the operator's Pulp world reads "no penalty die for multiple handgun shots"; the fork's own rule for a talent limited by skill: diary decision 2026-12-09 "Disable Combat Pool Modifiers limited by skill"
  [NAME, async t => {
    const shooter = await t.spawn('Live Shooter', { name: 'Shooter', at: { x: 2, y: 2 } })
    const target = await t.spawn('Live Target', { name: 'Target', at: { x: 7, y: 2 } })
    const actor = game.actors.get(shooter.id)
    await actor.createEmbeddedDocuments('Item', [{
      name: 'Rapid Fire',
      type: 'talent',
      system: { adjustments: [{ type: 'disableCombatPool', config: { disable: 'codedMultipleShots', cocids: 'i.skill.firearms-handgun' } }] }
    }, {
      name: 'Firearms (Rifle/Shotgun)',
      type: 'skill',
      flags: { CoC7: { cocidFlag: { id: 'i.skill.firearms-rifle-shotgun', lang: 'en', priority: 10 } } },
      system: { skillName: 'Rifle/Shotgun', specialization: 'Firearms', base: '25', adjustments: { experience: 35, base: 25 }, properties: { special: true, firearm: true } }
    }])
    const pistol = await t.handgun(shooter)
    const rifleSkill = actor.items.find(i => i.name === 'Firearms (Rifle/Shotgun)')
    const [rifle] = await actor.createEmbeddedDocuments('Item', [{ name: 'Test Rifle', type: 'weapon', system: { skill: { main: { id: rifleSkill.id, name: rifleSkill.name } }, range: { normal: { value: 90, damage: '2D6+4' } }, usesPerRound: { normal: '1', max: '2' }, bullets: 5, ammo: 5, properties: { rngd: true } } }])
    const load = card => game.messages.get(card.id).flags.CoC7.load
    // The player opens a card, picks multiple shots, shoots once and rolls with the dice given
    const multipleShots = async (weapon, dice) => {
      const card = await t.openAttack({ page: 'Test Player 1', attacker: shooter, weapon, targets: [target] })
      await t.clickCard('Test Player 1', card.id, '[data-action="toggleValue"][data-set="multipleShots"]')
      await t.waitFor(() => load(card).multipleShots)
      await t.drawn('Keeper', card.id)
      const talents = [...document.querySelectorAll('#chat .chat-message[data-message-id="' + card.id + '"] a.content-link')].map(link => link.textContent.trim())
      await t.clickCard('Test Player 1', card.id, '[data-action="range-initiator-shoot"]')
      await t.waitFor(() => load(card).shots.length === 1)
      await t.dice('Test Player 1', dice)
      await t.clickCard('Test Player 1', card.id, '[data-action="range-initiator-roll"]')
      await t.waitFor(() => load(card).weaponRolled)
      await t.rolled('Test Player 1')
      const pool = load(card).shots[0].dicePool
      return { talents, penaltyCount: pool.penaltyCount, die: pool.rolledDice[0] }
    }
    // The handgun: tens 3, units 5, no penalty die
    const handgun = await multipleShots(pistol, [[10, 3], [10, 5]])
    // The rifle: tens 3, units 5, penalty tens 2
    const rifled = await multipleShots(rifle, [[10, 3], [10, 5], [10, 2]])
    return { handgun, rifle: rifled }
  }]
], { players: ['Test Player 1'] })

test(NAME, () => {
  const v = scenarioValue(results[NAME])
  assert.ok(v.handgun.talents.includes('Rapid Fire'))
  assert.deepEqual({ penaltyCount: v.handgun.penaltyCount, die: v.handgun.die }, { penaltyCount: 0, die: { rolled: true, baseDie: 3, bonusDice: [], penaltyDice: [], unitDie: 5 } })
  assert.ok(!v.rifle.talents.includes('Rapid Fire'))
  // One penalty die, the worse tens, 3, kept
  assert.deepEqual({ penaltyCount: v.rifle.penaltyCount, die: v.rifle.die }, { penaltyCount: 1, die: { rolled: true, baseDie: 3, bonusDice: [], penaltyDice: [2], unitDie: 5 } })
})
