// Live tests of initiative and the combat tracker's gun toggle, read from test/initiative.test.js: under the basic rule a combatant acts on DEX, DEX + 50 with a drawn gun; under the optional rule initiative is a DEX roll, its level of success with DEX / 100 to break ties, rolled with a bonus die when the gun is drawn, the better place kept, and a hidden combatant's roll is blind
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, and Live Target, an NPC, each DEX 50: Hard 25, Extreme 10, a fumble only 100, as DEX is not below 50 (Keeper Rulebook v1.9, p. 89-90)
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0, then a tens die for each bonus die
// Entered below the control: the combat, its combatants with no initiative, and a combatant hidden, are made in code; a person makes them from the canvas, which fvtt js does not draw, and they are the setup, not the rule under test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const results = await runScenarios([
  // Source: Keeper Rulebook v1.9, p. 102, characters act in DEX order, highest to lowest; p. 112, "Firearms and the DEX Order": readied firearms may shoot at DEX + 50
  ['under the basic rule a combatant acts on DEX, and on DEX + 50 with the gun drawn', async t => {
    const gunman = await t.spawn('Live Shooter', { name: 'Gunman', at: { x: 2, y: 2 } })
    const thug = await t.spawn('Live Target', { name: 'Thug', at: { x: 4, y: 2 } })
    const { combat, initiative, control } = await t.initiativeCombat([gunman, thug])
    const combatant = combat.combatants.find(c => c.actorId === gunman.id)
    // The player rolls the Gunman's initiative from the tracker, then draws the gun, then holsters it; the basic rule rolls no die
    const seen = []
    for (const action of ['rollInitiative', 'drawGun', 'drawGun']) {
      const before = initiative(combatant)
      await t.dice('Test Player 1', [])
      await control('Test Player 1', combatant, action)
      await t.waitFor(() => initiative(combatant) !== before)
      await t.rolled('Test Player 1')
      seen.push(initiative(combatant))
    }
    return seen
  }],
  // Source: Keeper Rulebook v1.9, p. 123, "Rolling for Initiative", an optional rule: a DEX roll sets the order, Extreme first, then Hard, Regular and failures; a character with a readied firearm rolls DEX with a bonus die, and one who draws a firearm re-rolls with a bonus die, keeping the previous place where the new result is worse. Holstering re-rolls without the bonus die: the system's, as the readied firearm is gone, no rulebook's
  ['under the optional rule initiative is a DEX roll, with a bonus die for a drawn gun, keeping the better place', async t => {
    await t.setting('initiativeRule', 'optional')
    const gunman = await t.spawn('Live Shooter', { name: 'Gunman', at: { x: 2, y: 2 } })
    const thug = await t.spawn('Live Target', { name: 'Thug', at: { x: 4, y: 2 } })
    const { combat, initiative, control, card, settled } = await t.initiativeCombat([gunman, thug])
    const combatant = combat.combatants.find(c => c.actorId === gunman.id)
    const seen = []
    // 62, a failure; drawn, 62 and 22 with the bonus die, 22 a Hard success; holstered, 88, a failure; drawn again, 100 and 100, a fumble, worse than the failure held
    for (const [action, dice] of [['rollInitiative', [[10, 6], [10, 2]]], ['drawGun', [[10, 6], [10, 2], [10, 2]]], ['drawGun', [[10, 8], [10, 8]]], ['drawGun', [[10, 10], [10, 10], [10, 10]]]]) {
      const before = new Set(game.messages.map(m => m.id))
      await t.dice('Test Player 1', dice)
      await control('Test Player 1', combatant, action)
      const message = await card(before)
      await t.rolled('Test Player 1')
      await settled('Test Player 1', combatant)
      seen.push({ initiative: initiative(combatant), hasGun: !!combat.combatants.get(combatant.id).getFlag('CoC7', 'hasGun'), blind: message.blind, playerReads: await t.inPage('Test Player 1', id => game.messages.get(id)?.isContentVisible ?? false, message.id) })
    }
    return seen
  }],
  // Source: the hidden combatant's blind roll is upstream's own rule (2fff9595, "Roll initiative as a blind roll for hidden combatants"), no rulebook's: a hidden combatant is one the players are not to know of
  ['under the optional rule a hidden combatant rolls initiative blind', async t => {
    await t.setting('initiativeRule', 'optional')
    const gunman = await t.spawn('Live Shooter', { name: 'Gunman', at: { x: 2, y: 2 } })
    const lurker = await t.spawn('Live Target', { name: 'Lurker', at: { x: 4, y: 2 } })
    const { combat, initiative, control, card, settled } = await t.initiativeCombat([gunman, lurker])
    const combatant = combat.combatants.find(c => c.actorId === lurker.id)
    await combatant.update({ hidden: true })
    // The Keeper draws the Lurker's gun: 31 and 51 with the bonus die, 31 a Regular success
    const before = new Set(game.messages.map(m => m.id))
    await t.dice('Keeper', [[10, 3], [10, 1], [10, 5]])
    await control('Keeper', combatant, 'drawGun')
    const message = await card(before)
    await t.rolled('Keeper')
    await settled('Keeper', combatant)
    return { initiative: initiative(combatant), blind: message.blind, playerReads: await t.inPage('Test Player 1', id => game.messages.get(id)?.isContentVisible ?? false, message.id) }
  }]
], { players: ['Test Player 1'] })

test('under the basic rule a combatant acts on DEX, and on DEX + 50 with the gun drawn', () => {
  const v = scenarioValue(results['under the basic rule a combatant acts on DEX, and on DEX + 50 with the gun drawn'])
  // DEX 50; drawn 50 + 50; holstered 50
  assert.deepEqual(v, [50, 100, 50])
})

test('under the optional rule initiative is a DEX roll, with a bonus die for a drawn gun, keeping the better place', () => {
  const v = scenarioValue(results['under the optional rule initiative is a DEX roll, with a bonus die for a drawn gun, keeping the better place'])
  // The level of success, failure 0, Hard 2, a fumble -99, with DEX 50 / 100: a failure 0.5, Hard 2.5; the fumble, worse, keeps 0.5. Each card public
  assert.deepEqual(v, [
    { initiative: 0.5, hasGun: false, blind: false, playerReads: true },
    { initiative: 2.5, hasGun: true, blind: false, playerReads: true },
    { initiative: 0.5, hasGun: false, blind: false, playerReads: true },
    { initiative: 0.5, hasGun: true, blind: false, playerReads: true }
  ])
})

test('under the optional rule a hidden combatant rolls initiative blind', () => {
  const v = scenarioValue(results['under the optional rule a hidden combatant rolls initiative blind'])
  // Regular 1 with DEX 50 / 100
  assert.deepEqual(v, { initiative: 1.5, blind: true, playerReads: false })
})
