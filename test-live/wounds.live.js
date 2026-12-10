// Live tests of the wound rules a hit applies, dealt by Inflict pain on the melee damage card, and the card's line saying the kind of wound and the conditions it applied (diary decision 2026-12-09: damage equal to maximum hit points a Major Wound) (diary decision 2026-12-09: the damage card's wound line)
// The CON roll a Major Wound asks, its Unconscious following its result once the players can see it, revealed or changed by Luck (diary decision 2026-12-09: the CON card's conditions follow its shown result), and Pulp's dying hero (diary decision 2026-12-09: a dying Pulp hero falls unconscious)
// Source: Keeper Rulebook v1.9, pp. 119-120, "Wounds and Healing", under its own rules, Pulp's Ignore Major Wounds off but where a scenario says; p. 99, "Spending Luck"; Pulp Cthulhu v1.7, p. 66, "Ignore Major Wounds" and "Dying and Death"
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, Fighting (Brawl) 50, Luck 50; the target, an investigator spawned from it with CON 75 and SIZ 75, 15 hit points, as Harvey of p. 120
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
  overMax: 'damage more than the maximum hit points, 16 of 15, is death',
  hiddenCon: 'the Keeper\'s hidden CON roll after a Major Wound, failed, leaves the investigator unconscious once revealed',
  luckyCon: 'the player\'s CON roll after a Major Wound, failed then made a success with Luck, leaves the investigator conscious',
  deathLuck: 'the player\'s check for death on a dying investigator, failed then made a success with Luck, leaves the investigator alive, dying and unconscious, with no new CON roll',
  pulpDying: 'under Pulp\'s Ignore Major Wounds, a wound of half the maximum or more to zero, 8 on 8, leaves the hero dying and unconscious'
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
  [SCENARIOS.overMax, t => t.woundHit({ name: 'Harvey Dead', hp: 15, damage: '1D10+10', damageDice: [[10, 6]], conditions: ['dead'], conRoll: false })],
  // p. 120: a Major Wound asks a successful CON roll to avoid falling unconscious; the Keeper rolls it hidden, then shows it
  [SCENARIOS.hiddenCon, async t => {
    const mode = game.settings.get('core', 'messageMode')
    let hit
    try {
      // The Keeper's chat mode set to a blind roll, so the CON card the Keeper's page makes for the Major Wound is hidden from the players
      await game.settings.set('core', 'messageMode', Object.keys(CONFIG.ChatMessage.modes).find(key => key.startsWith('blind')))
      hit = await t.woundHit({ name: 'Harvey Hidden', hp: 15, damage: '1D10', damageDice: [[10, 8]], conditions: ['criticalWounds', 'prone'], conRoll: true })
    } finally {
      await game.settings.set('core', 'messageMode', mode)
    }
    const target = { id: hit.targetId }
    const blind = game.messages.get(hit.conCardId).blind
    // 95 against CON 75, a failure
    await t.rollCon('Keeper', hit.conCardId, [[10, 9], [10, 5]])
    await t.clickCard('Keeper', hit.conCardId, 'button[data-action="revealCheck"]')
    await t.waitFor(() => !game.messages.get(hit.conCardId).blind)
    await t.waitConditions(target, ['criticalWounds', 'prone', 'unconscious'])
    return { blind, ...t.conditionsOf(target), applied: game.messages.get(hit.conCardId).flags.CoC7.load.appliedCondition }
  }],
  // p. 120 as above, rolled by the player, who then spends Luck; p. 99: Luck alters the roll 1 for 1, 20 taking 95 to 75
  [SCENARIOS.luckyCon, async t => {
    const hit = await t.woundHit({ name: 'Harvey Lucky', hp: 15, damage: '1D10', damageDice: [[10, 8]], conditions: ['criticalWounds', 'prone'], conRoll: true })
    const target = { id: hit.targetId }
    await t.rollCon('Test Player 1', hit.conCardId, [[10, 9], [10, 5]])
    await t.waitConditions(target, ['criticalWounds', 'prone', 'unconscious'])
    await t.expandRoll('Test Player 1', hit.conCardId)
    await t.clickCard('Test Player 1', hit.conCardId, 'button[data-action="luck"][data-luck-spend="20"]')
    await t.waitFor(() => game.messages.get(hit.conCardId).flags.CoC7.load.dicePool.luckSpent === 20)
    await t.waitConditions(target, ['criticalWounds', 'prone'])
    return { luck: game.actors.get(target.id).system.attribs.lck.value, ...t.conditionsOf(target) }
  }],
  // p. 120, Dying: a dying character makes a CON roll, and on a failure dies; p. 99: Luck alters the roll 1 for 1, 20 taking 95 to 75, so the character lives, still dying
  [SCENARIOS.deathLuck, async t => {
    const hit = await t.woundHit({ name: 'Harvey Dying Lucky', hp: 6, damage: '1D10', damageDice: [[10, 9]], conditions: ['criticalWounds', 'dying', 'prone', 'unconscious'], conRoll: false })
    const target = { id: hit.targetId, uuid: game.actors.get(hit.targetId).uuid }
    const conCards = () => t.newMessages(m => m.flags.CoC7?.load?.as === 'CoC7ConCheck' && m.flags.CoC7.load.actorUuid === target.uuid)
    // The player clicks the sheet's check for death, which shows while the investigator is dying
    await t.clickSheet('Test Player 1', target, '[data-action="dying-check"].item-control')
    const card = await t.waitFor(() => conCards()[0])
    await t.rollCon('Test Player 1', card.id, [[10, 9], [10, 5]])
    await t.waitConditions(target, ['dead', 'prone'])
    await t.expandRoll('Test Player 1', card.id)
    await t.clickCard('Test Player 1', card.id, 'button[data-action="luck"][data-luck-spend="20"]')
    await t.waitFor(() => game.messages.get(card.id).flags.CoC7.load.dicePool.luckSpent === 20)
    await t.waitConditions(target, ['criticalWounds', 'dying', 'prone', 'unconscious'])
    // Any CON card the Major Wound set back asked would come from its hook in the player's page, which set it back, once its field is set; a flag that page then sets on the target arrives after the card, the card's template already loaded there by the player's roll
    const barrier = foundry.utils.randomID()
    await t.inPage('Test Player 1', ([id, value]) => game.actors.get(id).setFlag('CoC7', 'liveTestBarrier', value), [target.id, barrier])
    await t.waitFor(() => game.actors.get(target.id).getFlag('CoC7', 'liveTestBarrier') === barrier)
    return { stayAlive: card.flags.CoC7.load.stayAlive, luck: game.actors.get(target.id).system.attribs.lck.value, ...t.conditionsOf(target), conCards: conCards().length }
  }],
  // Pulp Cthulhu p. 66: Ignore Major Wounds, a single wound of half the maximum hit points or more that reduces them to zero, the hero is dying; Dying and Death, and automatically falls unconscious
  [SCENARIOS.pulpDying, async t => {
    await t.setting('pulpRuleIgnoreMajorWounds', true)
    return t.woundHit({ name: 'Harvey Pulp', hp: 8, damage: '1D10', damageDice: [[10, 8]], conditions: ['dying', 'unconscious'], conRoll: false })
  }]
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

/**
 * Assert what a Major Wound that takes the target to zero leaves: 0 hit points, not below, dying, unconscious and prone, with no CON roll
 * @param {string} name the scenario's
 */
function assertMajorWoundToZero (name) {
  const v = scenarioValue(results[name])
  assert.equal(v.hp, 0)
  assert.deepEqual(v.statuses, ['criticalWounds', 'dying', 'prone', 'unconscious'])
  assert.deepEqual(v.conditions, ['criticalWounds', 'dying', 'prone', 'unconscious'])
  assert.equal(v.conCards, 0)
  assert.equal(v.line, 'Major Wound. Conditions applied: Major Wound, Prone, Unconscious, Dying')
}

// 6 - 9 stops at 0
test(SCENARIOS.majorToZero, () => assertMajorWoundToZero(SCENARIOS.majorToZero))

// 15 - 15
test(SCENARIOS.equalToMax, () => assertMajorWoundToZero(SCENARIOS.equalToMax))

test(SCENARIOS.overMax, () => {
  const v = scenarioValue(results[SCENARIOS.overMax])
  assert.equal(v.hp, 0)
  assert.deepEqual(v.statuses, ['dead'])
  assert.deepEqual(v.conditions, ['dead'])
  assert.equal(v.conCards, 0)
  assert.equal(v.line, 'Death. Conditions applied: Dead')
})

test(SCENARIOS.hiddenCon, () => {
  const v = scenarioValue(results[SCENARIOS.hiddenCon])
  assert.equal(v.blind, true)
  assert.deepEqual(v.statuses, ['criticalWounds', 'prone', 'unconscious'])
  assert.deepEqual(v.conditions, ['criticalWounds', 'prone', 'unconscious'])
  assert.equal(v.applied, 'unconscious')
})

test(SCENARIOS.luckyCon, () => {
  const v = scenarioValue(results[SCENARIOS.luckyCon])
  // 50 - 20
  assert.equal(v.luck, 30)
  assert.deepEqual(v.statuses, ['criticalWounds', 'prone'])
  assert.deepEqual(v.conditions, ['criticalWounds', 'prone'])
})

test(SCENARIOS.deathLuck, () => {
  const v = scenarioValue(results[SCENARIOS.deathLuck])
  assert.equal(v.stayAlive, true)
  // 50 - 20
  assert.equal(v.luck, 30)
  assert.deepEqual(v.statuses, ['criticalWounds', 'dying', 'prone', 'unconscious'])
  assert.deepEqual(v.conditions, ['criticalWounds', 'dying', 'prone', 'unconscious'])
  // The check for death's card alone
  assert.equal(v.conCards, 1)
})

test(SCENARIOS.pulpDying, () => {
  const v = scenarioValue(results[SCENARIOS.pulpDying])
  assert.equal(v.hp, 0)
  assert.deepEqual(v.statuses, ['dying', 'unconscious'])
  assert.deepEqual(v.conditions, ['dying', 'unconscious'])
  assert.equal(v.conCards, 0)
  // Pulp has no Major Wound, so the line names the conditions alone
  assert.equal(v.line, 'Conditions applied: Unconscious, Dying')
})
