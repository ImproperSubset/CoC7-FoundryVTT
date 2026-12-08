// Live tests of the No ammunition weapon property, CLAUDE.md's paragraph on it: a ranged attack with such a weapon spends no round, counts each shot's full rounds, so a hit deals its damage with none loaded, and is never out of ammunition; the world setting "disregard ammo" shares that last part, for every weapon, and, on a card firing multiple shots, counts each burst's full rounds; a single shot or a burst fired alone counts only the rounds loaded; such a weapon shows no round count and no reload button on the actor sheets' weapon rows, and its own sheet hides the magazine field. A single shot with none loaded is in flame-pistol.live.js
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, Firearms (Handgun) 60; Live Target, an NPC
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0, then any penalty die's tens
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const results = await runScenarios([
  ['a No ammunition burst counts its full rounds with none loaded', async t => {
    const { shooter, target } = await t.range()
    const gun = await t.handgun(shooter, { ammo: 0, usesPerRound: { burst: '3' }, properties: { noAmmo: true, brst: true } })
    // A burst of 3: 35, a hit
    const card = await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target], burst: true, attackDice: [[10, 3], [10, 5]] })
    return {
      bulletsShot: card.flags.CoC7.load.shots[0].bulletsShot,
      ammo: game.actors.get(shooter.id).items.get(gun.id).system.ammo,
      offersDamage: card.content.includes('data-action="roll-range-damage"')
    }
  }],
  ['disregard ammo lets any weapon fire with none loaded, counting a burst in full only on a multiple-shot card', async t => {
    const setting = game.settings.get('CoC7', 'disregardAmmo')
    try {
      await game.settings.set('CoC7', 'disregardAmmo', true)
      const { shooter, target } = await t.range()
      const gun = await t.handgun(shooter, { ammo: 0, usesPerRound: { burst: '3' }, properties: { brst: true } })
      const ammo = () => game.actors.get(shooter.id).items.get(gun.id).system.ammo
      const rounds = card => card.flags.CoC7.load.shots.map(s => s.bulletsShot)
      // The player rolls the card's damage with the dice given: the damage the card holds for each target, as each hit's parts
      const damage = async (card, dice) => {
        await t.dice('Test Player 1', dice)
        await t.clickCard('Test Player 1', card.id, '[data-action="roll-range-damage"]')
        await t.waitFor(() => game.messages.get(card.id).flags.CoC7.load.damageRolled)
        await t.rolled('Test Player 1')
        return game.messages.get(card.id).flags.CoC7.load.damage.map(d => d.parts.map(p => p.total))
      }
      // None loaded: the card rolls all the same; 35, a hit, with no round fired, so rolling its damage draws no die and holds none
      const emptyCard = await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target], attackDice: [[10, 3], [10, 5]] })
      const empty = { rounds: rounds(emptyCard), damage: await damage(emptyCard, []) }
      // A burst with none loaded: 35
      const burst = { rounds: rounds(await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target], burst: true, attackDice: [[10, 3], [10, 5]] })) }
      // Two shots in a round, each a burst, with none loaded; each with a penalty die for firing more than one: 35 and 35
      const bursts = { rounds: rounds(await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target], shots: 2, burst: true, attackDice: [[10, 3], [10, 5], [10, 2], [10, 3], [10, 5], [10, 2]] })) }
      // One round loaded: the shot spends it, and its hit's 1D10 is 4
      await game.actors.get(shooter.id).items.get(gun.id).update({ 'system.ammo': 1 })
      const loadedCard = await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target], attackDice: [[10, 3], [10, 5]] })
      const loaded = { rounds: rounds(loadedCard), damage: await damage(loadedCard, [[10, 4]]) }
      return { empty, burst, bursts, loaded, ammoAfter: ammo() }
    } finally {
      await game.settings.set('CoC7', 'disregardAmmo', setting)
    }
  }],
  ['a No ammunition weapon shows no round count and no reload button on the actor sheets, and its sheet no magazine field', async t => {
    // Read from the sheets' rendered rows, every sheet the system registers for investigators and NPCs: the Keeper picks a sheet in its configuration, so each is opened here as that picks it
    const investigator = await t.spawn('Live Shooter', { name: 'Owner', at: { x: 2, y: 2 } })
    const npc = await t.spawn('Live Target', { name: 'Keeper NPC', at: { x: 7, y: 2 } })
    const guns = async actor => {
      // Each found by its name, as the documents made come back in no set order
      const made = await game.actors.get(actor.id).createEmbeddedDocuments('Item', [
        { name: 'Ammo Pistol', type: 'weapon', system: { range: { normal: { value: 15, damage: '1D10' } }, bullets: 6, ammo: 5, properties: { rngd: true } } },
        { name: 'Endless Pistol', type: 'weapon', system: { range: { normal: { value: 15, damage: '1D10' } }, bullets: 6, ammo: 0, properties: { rngd: true, noAmmo: true } } }
      ])
      return { loaded: made.find(item => item.name === 'Ammo Pistol'), unloaded: made.find(item => item.name === 'Endless Pistol') }
    }
    const rows = (element, weapon) => [...element.querySelectorAll('[data-item-uuid="' + weapon.uuid + '"], [data-item-id="' + weapon.id + '"]')].map(row => ({
      reload: row.querySelectorAll('.reload-weapon').length,
      count: [...row.querySelectorAll('.ammo')].map(e => e.textContent.trim()).join('')
    }))
    const sheets = {}
    for (const actor of [investigator, npc]) {
      const weapons = await guns(actor)
      // Locked, as in play: an unlocked NPC sheet shows its weapons as forms to edit
      await game.actors.get(actor.id).update({ 'system.flags.locked': true })
      const document = game.actors.get(actor.id)
      for (const [key, { cls }] of Object.entries(CONFIG.Actor.sheetClasses[document.type])) {
        const sheet = new cls({ document })
        await sheet.render({ force: true })
        await t.waitFor(() => sheet.rendered)
        sheets[key] = { loaded: rows(sheet.element, weapons.loaded), unloaded: rows(sheet.element, weapons.unloaded) }
        await sheet.close()
      }
      if (actor === investigator) {
        const magazine = {}
        for (const [name, weapon] of Object.entries(weapons)) {
          await weapon.sheet.render({ force: true })
          await t.waitFor(() => weapon.sheet.rendered)
          magazine[name] = weapon.sheet.element.querySelectorAll('input[name="system.bullets"]').length
          await weapon.sheet.close()
        }
        sheets.magazine = magazine
      }
    }
    return sheets
  }],
  // Source: Keeper Rulebook v1.9, p. 114, "Automatic Fire": a full-auto volley is the skill divided by 10, rounded down, never fewer than 3 bullets. That the weapon spends no round and is never cut short by its rounds: the fork's, diary decision 2026-12-07 "the pack's Flame Pistol needs no ammunition"
  ['a No ammunition weapon with rounds loaded spends none on a single shot or a full-auto volley, and a volley with none loaded is not cut short', async t => {
    const { shooter, target } = await t.range()
    const gun = await t.handgun(shooter, { ammo: 6, properties: { noAmmo: true, auto: true } })
    const ammo = () => game.actors.get(shooter.id).items.get(gun.id).system.ammo
    // A single shot: 35
    const single = await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target], attackDice: [[10, 3], [10, 5]] })
    const afterSingle = ammo()
    // Full auto, the player switching it on: 35
    const volley = async () => {
      const card = await t.openAttack({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target] })
      await t.clickCard('Test Player 1', card.id, '[data-action="toggleValue"][data-set="fullAuto"]')
      await t.waitFor(() => game.messages.get(card.id).flags.CoC7.load.fullAuto)
      // Fires a volley at the target, then rolls
      await t.clickCard('Test Player 1', card.id, '[data-action="range-initiator-shoot"]')
      await t.waitFor(() => game.messages.get(card.id).flags.CoC7.load.shots.length === 1)
      await t.dice('Test Player 1', [[10, 3], [10, 5]])
      await t.clickCard('Test Player 1', card.id, '[data-action="range-initiator-roll"]')
      await t.waitFor(() => game.messages.get(card.id).flags.CoC7.load.weaponRolled)
      await t.rolled('Test Player 1')
      return game.messages.get(card.id).flags.CoC7.load.shots.map(s => s.bulletsShot)
    }
    const loadedVolley = await volley()
    const afterVolley = ammo()
    await game.actors.get(shooter.id).items.get(gun.id).update({ 'system.ammo': 0 })
    const emptyVolley = await volley()
    return { single: single.flags.CoC7.load.shots.map(s => s.bulletsShot), afterSingle, loadedVolley, afterVolley, emptyVolley, afterEmpty: ammo() }
  }]
], { players: ['Test Player 1'] })

test('a No ammunition burst counts its full rounds with none loaded', () => {
  const v = scenarioValue(results['a No ammunition burst counts its full rounds with none loaded'])
  assert.deepEqual(v, { bulletsShot: 3, ammo: 0, offersDamage: true })
})

test('disregard ammo lets any weapon fire with none loaded, counting a burst in full only on a multiple-shot card', () => {
  const v = scenarioValue(results['disregard ammo lets any weapon fire with none loaded, counting a burst in full only on a multiple-shot card'])
  // Never out of ammunition: each card rolled; but no round is counted that is not loaded, so a hit with none loaded holds no damage
  assert.deepEqual(v.empty, { rounds: [0], damage: [] })
  assert.deepEqual(v.burst, { rounds: [0] })
  // But a card firing multiple shots counts each burst's full 3 rounds, as upstream built it
  assert.deepEqual(v.bursts, { rounds: [3, 3] })
  // A round loaded is spent, and its hit holds its damage
  assert.deepEqual(v.loaded, { rounds: [1], damage: [[4]] })
  assert.equal(v.ammoAfter, 0)
})

test('a No ammunition weapon shows no round count and no reload button on the actor sheets, and its sheet no magazine field', () => {
  const { magazine, ...sheets } = scenarioValue(results['a No ammunition weapon shows no round count and no reload button on the actor sheets, and its sheet no magazine field'])
  // Every investigator sheet and the NPC sheet
  assert.equal(Object.keys(sheets).length >= 5, true, JSON.stringify(Object.keys(sheets)))
  for (const [key, { loaded, unloaded }] of Object.entries(sheets)) {
    // The loaded pistol's row shows its 5 rounds and a reload button, so the row is read where they are drawn
    assert.ok(loaded.some(row => row.reload > 0 && row.count.includes('5')), key + ' loaded: ' + JSON.stringify(loaded))
    assert.ok(unloaded.length > 0, key + ' has no row for the No ammunition pistol')
    assert.deepEqual(unloaded.map(row => ({ reload: row.reload, count: row.count })), unloaded.map(() => ({ reload: 0, count: '' })), key)
  }
  assert.deepEqual(magazine, { loaded: 1, unloaded: 0 })
})

test('a No ammunition weapon with rounds loaded spends none on a single shot or a full-auto volley, and a volley with none loaded is not cut short', () => {
  const v = scenarioValue(results['a No ammunition weapon with rounds loaded spends none on a single shot or a full-auto volley, and a volley with none loaded is not cut short'])
  // Firearms (Handgun) 60: a volley of 6; 6 loaded before and after
  assert.deepEqual(v, { single: [1], afterSingle: 6, loadedVolley: [6], afterVolley: 6, emptyVolley: [6], afterEmpty: 0 })
})
