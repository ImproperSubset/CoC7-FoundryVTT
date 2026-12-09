// Live tests of the wound rules a hit applies, dealt by Inflict pain on the melee damage card, and the card's line saying the kind of wound and the conditions it applied (diary decision 2026-12-09: damage equal to maximum hit points a Major Wound) (diary decision 2026-12-09: the damage card's wound line)
// Source: Keeper Rulebook v1.9, pp. 119-120, "Wounds and Healing", under its own rules, Pulp's Ignore Major Wounds off; Pulp's rule stays with test/wounds.test.js
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, Fighting (Brawl) 50; the target, an investigator spawned from it with CON 75 and SIZ 75, 15 hit points, as Harvey of p. 120
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const SCENARIOS = {
  regular: 'regular damage, 3 of 15, takes 3 and applies nothing',
  major: 'a Major Wound, 8 of 15, lays the target prone and asks a CON roll',
  regularToZero: 'regular damage to zero, 5 on 5, leaves the target unconscious, not dying',
  majorToZero: 'a Major Wound to zero, 9 on 6, leaves the target dying and unconscious at 0, with no CON roll',
  equalToMax: 'damage equal to the maximum hit points from full, 15 of 15, is a Major Wound and dying, not death',
  overMax: 'damage more than the maximum hit points, 16 of 15, is death'
}

const results = await runScenarios([
  // p. 119: less than half the character's maximum hit points is regular damage
  [SCENARIOS.regular, t => t.woundHit({ name: 'Harvey Regular', hp: 15, damage: '1D10', damageDice: [[10, 3]], conditions: [], conRoll: false })],
  // p. 120: Harvey has 15 hit points, damage of 8 or more is a Major Wound; the character immediately falls prone and makes a CON roll to stay conscious
  [SCENARIOS.major, t => t.woundHit({ name: 'Harvey Major', hp: 15, damage: '1D10', damageDice: [[10, 8]], conditions: ['criticalWounds', 'prone'], conRoll: true })],
  // p. 120, Zero Hit Points: on zero hit points the character is unconscious; with only regular damage taken, the character does not die
  [SCENARIOS.regularToZero, t => t.woundHit({ name: 'Harvey Knocked Out', hp: 5, damage: '1D10', damageDice: [[10, 5]], conditions: ['unconscious'], conRoll: false })],
  // p. 120: do not record negative hit points; Dying: hit points reduced to zero with a Major Wound, the character is dying and immediately falls unconscious
  [SCENARIOS.majorToZero, t => t.woundHit({ name: 'Harvey Dying', hp: 6, damage: '1D10', damageDice: [[10, 9]], conditions: ['criticalWounds', 'dying', 'prone', 'unconscious'], conRoll: false })],
  // p. 120: if an uninjured character takes a wound that is equal to their maximum hit points, this would be a major wound
  [SCENARIOS.equalToMax, t => t.woundHit({ name: 'Harvey Full', hp: 15, damage: '1D10+10', damageDice: [[10, 5]], conditions: ['criticalWounds', 'dying', 'prone', 'unconscious'], conRoll: false })],
  // p. 119: more than the character's maximum hit points, the result is death
  [SCENARIOS.overMax, t => t.woundHit({ name: 'Harvey Dead', hp: 15, damage: '1D10+10', damageDice: [[10, 6]], conditions: ['dead'], conRoll: false })]
], { players: ['Test Player 1'] })

test(SCENARIOS.regular, () => {
  const v = scenarioValue(results[SCENARIOS.regular])
  // 15 - 3
  assert.equal(v.hp, 12)
  assert.deepEqual(v.statuses, [])
  assert.deepEqual(v.conditions, [])
  assert.equal(v.conCards, 0)
  assert.equal(v.line, 'Regular damage')
})

test(SCENARIOS.major, () => {
  const v = scenarioValue(results[SCENARIOS.major])
  // 15 - 8
  assert.equal(v.hp, 7)
  assert.deepEqual(v.statuses, ['criticalWounds', 'prone'])
  assert.deepEqual(v.conditions, ['criticalWounds', 'prone'])
  assert.equal(v.conCards, 1)
  assert.equal(v.line, 'Major Wound. Conditions applied: Major Wound, Prone')
})

test(SCENARIOS.regularToZero, () => {
  const v = scenarioValue(results[SCENARIOS.regularToZero])
  assert.equal(v.hp, 0)
  assert.deepEqual(v.statuses, ['unconscious'])
  assert.deepEqual(v.conditions, ['unconscious'])
  assert.equal(v.conCards, 0)
  assert.equal(v.line, 'Regular damage. Conditions applied: Unconscious')
})

test(SCENARIOS.majorToZero, () => {
  const v = scenarioValue(results[SCENARIOS.majorToZero])
  // 6 - 9 stops at 0
  assert.equal(v.hp, 0)
  assert.deepEqual(v.statuses, ['criticalWounds', 'dying', 'prone', 'unconscious'])
  assert.deepEqual(v.conditions, ['criticalWounds', 'dying', 'prone', 'unconscious'])
  assert.equal(v.conCards, 0)
  assert.equal(v.line, 'Major Wound. Conditions applied: Major Wound, Prone, Unconscious, Dying')
})

test(SCENARIOS.equalToMax, () => {
  const v = scenarioValue(results[SCENARIOS.equalToMax])
  assert.equal(v.hp, 0)
  assert.deepEqual(v.statuses, ['criticalWounds', 'dying', 'prone', 'unconscious'])
  assert.deepEqual(v.conditions, ['criticalWounds', 'dying', 'prone', 'unconscious'])
  assert.equal(v.conCards, 0)
  assert.equal(v.line, 'Major Wound. Conditions applied: Major Wound, Prone, Unconscious, Dying')
})

test(SCENARIOS.overMax, () => {
  const v = scenarioValue(results[SCENARIOS.overMax])
  assert.equal(v.hp, 0)
  assert.deepEqual(v.statuses, ['dead'])
  assert.deepEqual(v.conditions, ['dead'])
  assert.equal(v.conCards, 0)
  assert.equal(v.line, 'Death. Conditions applied: Dead')
})
