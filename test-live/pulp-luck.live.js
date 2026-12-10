// Live tests of the Pulp Luck spends offered on the cards, CLAUDE.md's paragraph on them: Avoid Unconsciousness, It's Only a Scratch and Avoid Certain Death, each a button on the damage card, a ranged card's damage result or the CON card, clicked in the hero's player's page, the spend made by the page that can update the card (diary decision 2026-12-09: Pulp Luck spends offered on the cards) (diary decision 2026-12-09: a Pulp Luck spend made by one client that can update the card)
// Source: Pulp Cthulhu v1.7, pp. 60-61, "Spending Luck": Avoiding Unconsciousness, "Cost: 1 Luck point, doubles each round thereafter", whenever a hero fails a CON roll to remain conscious or suffers automatic unconsciousness; It's Only a Scratch!, "Cost: 20 Luck", "1D6 hit points recovery", which "may bring a hero back from the brink of death"; Avoiding Certain Death, "Cost: all Luck points, 30 points minimum", "regains 1D6+1 hit points". Pulp Cthulhu p. 66, "Ignore Major Wounds" and "Dying and Death", for the wounds that set the conditions; Keeper Rulebook v1.9, p. 120, for the death roll
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, Firearms (Handgun) 60, Fighting (Brawl) 50, Luck 50; the heroes, investigators spawned from it with CON 75 and SIZ 75, 15 hit points, as Harvey of Keeper Rulebook p. 120
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const SCENARIOS = {
  damageAvoidUnconsciousness: 'a Pulp hero a wound of half the maximum takes to zero, 8 on 8, spends 1 Luck on the damage card to avoid unconsciousness, staying dying',
  damageScratch: 'a Pulp hero dying at zero spends 20 Luck on the damage card for It\'s Only a Scratch, 1D6 of 4, and is back from the brink',
  damageAvoidDeath: 'a Pulp hero killed by 15 of 15 is offered Avoid Certain Death alone on the damage card, which spends all 50 Luck and heals 1D6+1 of 5',
  conAvoidUnconsciousness: 'a Pulp hero who fails the CON roll after a wound of half the maximum spends 1 Luck on the CON card to avoid unconsciousness',
  deathRoll: 'a dying investigator who fails the death roll spends all 50 Luck on its card to avoid certain death, healing 1D6+1 of 5',
  ranged: 'a Pulp hero shot to zero, 8 on 8, spends 1 Luck and then 20 on the Keeper\'s ranged card'
}

const results = await runScenarios([
  // Pulp Cthulhu p. 66: 8 on 8 is half the maximum or more to zero, dying and unconscious; p. 60, Avoiding Unconsciousness: 1 Luck, doubling
  [SCENARIOS.damageAvoidUnconsciousness, async t => {
    for (const key of ['pulpRuleIgnoreMajorWounds', 'pulpRuleLuckUnconsciousness', 'pulpRuleLuckHeal', 'pulpRuleLuckAvoidDeath']) {
      await t.setting(key, true)
    }
    const hit = await t.woundHit({ name: 'Hero Down', hp: 8, damage: '1D10', damageDice: [[10, 8]], conditions: ['dying', 'unconscious'], conRoll: false })
    const card = t.newMessages(m => m.flags.CoC7?.load?.as === 'CoC7ChatDamage')[0]
    const target = { id: hit.targetId }
    const offered = await t.offeredSpends('Test Player 1', card.id)
    const keeperOffered = await t.offeredSpends('Keeper', card.id)
    const maker = await t.luckSpend(card.id, 'avoidUnconsciousness')
    await t.waitConditions(target, ['dying'], { others: ['hangingOn'] })
    const actor = game.actors.get(target.id)
    return { offered, keeperOffered, maker, luck: actor.system.attribs.lck.value, nextCost: actor.system.config.luckAvoidUnconsciousness, hp: actor.system.attribs.hp.value, ...t.conditionsOf(target), after: await t.offeredSpends('Test Player 1', card.id) }
  }],
  // Pulp Cthulhu p. 61, It's Only a Scratch!: 20 Luck, 1D6 hit points, back from the brink of death
  [SCENARIOS.damageScratch, async t => {
    for (const key of ['pulpRuleIgnoreMajorWounds', 'pulpRuleLuckUnconsciousness', 'pulpRuleLuckHeal', 'pulpRuleLuckAvoidDeath']) {
      await t.setting(key, true)
    }
    const hit = await t.woundHit({ name: 'Hero Scratched', hp: 8, damage: '1D10', damageDice: [[10, 8]], conditions: ['dying', 'unconscious'], conRoll: false })
    const card = t.newMessages(m => m.flags.CoC7?.load?.as === 'CoC7ChatDamage')[0]
    const target = { id: hit.targetId }
    const maker = await t.luckSpend(card.id, 'heal', { dice: [[6, 4]] })
    await t.waitConditions(target, [])
    const actor = game.actors.get(target.id)
    return { maker, luck: actor.system.attribs.lck.value, hp: actor.system.attribs.hp.value, ...t.conditionsOf(target), after: await t.offeredSpends('Test Player 1', card.id) }
  }],
  // Pulp Cthulhu p. 66, Ignore Major Wounds: equal to the maximum kills; p. 61, Avoiding Certain Death: all Luck, 30 minimum, 1D6+1 hit points
  [SCENARIOS.damageAvoidDeath, async t => {
    for (const key of ['pulpRuleIgnoreMajorWounds', 'pulpRuleLuckUnconsciousness', 'pulpRuleLuckHeal', 'pulpRuleLuckAvoidDeath']) {
      await t.setting(key, true)
    }
    const hit = await t.woundHit({ name: 'Hero Slain', hp: 15, damage: '1D10+10', damageDice: [[10, 5]], conditions: ['dead'], conRoll: false })
    const card = t.newMessages(m => m.flags.CoC7?.load?.as === 'CoC7ChatDamage')[0]
    const target = { id: hit.targetId }
    const offered = await t.offeredSpends('Test Player 1', card.id)
    const maker = await t.luckSpend(card.id, 'avoidDeath', { dice: [[6, 4]] })
    await t.waitConditions(target, [])
    const actor = game.actors.get(target.id)
    return { offered, maker, luck: actor.system.attribs.lck.value, hp: actor.system.attribs.hp.value, ...t.conditionsOf(target), after: await t.offeredSpends('Test Player 1', card.id) }
  }],
  // Pulp Cthulhu p. 66: half the maximum or more above zero asks a CON roll; p. 60, Avoiding Unconsciousness, whenever a hero fails a CON roll to remain conscious
  [SCENARIOS.conAvoidUnconsciousness, async t => {
    for (const key of ['pulpRuleIgnoreMajorWounds', 'pulpRuleLuckUnconsciousness']) {
      await t.setting(key, true)
    }
    const hit = await t.woundHit({ name: 'Hero Reeling', hp: 15, damage: '1D10', damageDice: [[10, 8]], conditions: [], conRoll: true })
    const target = { id: hit.targetId }
    // 95 against CON 75, a failure
    await t.rollCon('Test Player 1', hit.conCardId, [[10, 9], [10, 5]])
    await t.waitConditions(target, ['unconscious'])
    const offered = await t.offeredSpends('Test Player 1', hit.conCardId)
    const maker = await t.luckSpend(hit.conCardId, 'avoidUnconsciousness')
    await t.waitConditions(target, [], { others: ['hangingOn'] })
    await t.drawn('Keeper', hit.conCardId)
    const line = [...document.querySelectorAll('#chat .chat-message[data-message-id="' + hit.conCardId + '"] div.coc7-chat-gap')].map(div => div.textContent.trim()).at(-1)
    return { offered, maker, luck: game.actors.get(target.id).system.attribs.lck.value, ...t.conditionsOf(target), line, appliedCondition: game.messages.get(hit.conCardId).flags.CoC7.load.appliedCondition }
  }],
  // Keeper Rulebook p. 120, Dying: a Major Wound to zero, then a failed CON roll is death; Pulp Cthulhu p. 61, Avoiding Certain Death: all Luck, 1D6+1 hit points
  [SCENARIOS.deathRoll, async t => {
    await t.setting('pulpRuleLuckAvoidDeath', true)
    const hit = await t.woundHit({ name: 'Hero Fading', hp: 6, damage: '1D10', damageDice: [[10, 9]], conditions: ['criticalWounds', 'dying', 'prone', 'unconscious'], conRoll: false })
    const target = { id: hit.targetId, uuid: game.actors.get(hit.targetId).uuid }
    await t.clickSheet('Test Player 1', target, '[data-action="dying-check"].item-control')
    const card = await t.waitFor(() => t.newMessages(m => m.flags.CoC7?.load?.as === 'CoC7ConCheck' && m.flags.CoC7.load.actorUuid === target.uuid)[0])
    await t.rollCon('Test Player 1', card.id, [[10, 9], [10, 5]])
    await t.waitConditions(target, ['dead', 'prone'])
    const offered = await t.offeredSpends('Test Player 1', card.id)
    const maker = await t.luckSpend(card.id, 'avoidDeath', { dice: [[6, 4]] })
    await t.waitConditions(target, ['prone'])
    const actor = game.actors.get(target.id)
    return { offered, maker, luck: actor.system.attribs.lck.value, hp: actor.system.attribs.hp.value, ...t.conditionsOf(target), cleared: game.messages.get(card.id).flags.CoC7.load.clearedConditions }
  }],
  // Pulp Cthulhu p. 66: 8 on 8 to zero, dying and unconscious; p. 60, 1 Luck; p. 61, 20 Luck and 1D6
  [SCENARIOS.ranged, async t => {
    for (const key of ['pulpRuleIgnoreMajorWounds', 'pulpRuleLuckUnconsciousness', 'pulpRuleLuckHeal', 'pulpRuleLuckAvoidDeath']) {
      await t.setting(key, true)
    }
    const { shooter, target } = await t.range({ target: 'Live Shooter', targetChanges: { system: { characteristics: { con: { value: 75 }, siz: { value: 75 } }, attribs: { hp: { value: 8 } } } }, names: { shooter: 'Gunman', target: 'Hero Shot' } })
    const gun = await t.handgun(shooter)
    // The Keeper shoots: 35, a hit against Firearms (Handgun) 60; 1D10 of 8; the Keeper deals it
    const card = await t.shoot({ page: 'Keeper', attacker: shooter, weapon: gun, targets: [target], attackDice: [[10, 3], [10, 5]], damageDice: [[10, 8]], keeperDice: [] })
    await t.rolled('Keeper')
    await t.waitConditions(target, ['dying', 'unconscious'])
    const recorded = load => load.damage[0].luckSpent
    const offered = await t.offeredSpends('Test Player 1', card.id)
    const first = await t.luckSpend(card.id, 'avoidUnconsciousness', { recorded })
    await t.waitConditions(target, ['dying'], { others: ['hangingOn'] })
    const second = await t.luckSpend(card.id, 'heal', { dice: [[6, 4]], recorded })
    await t.waitConditions(target, [])
    const actor = game.actors.get(target.id)
    return { offered, makers: [first, second], luck: actor.system.attribs.lck.value, hp: actor.system.attribs.hp.value, ...t.conditionsOf(target), after: await t.offeredSpends('Test Player 1', card.id) }
  }]
], { players: ['Test Player 1'] })

test(SCENARIOS.damageAvoidUnconsciousness, () => {
  const v = scenarioValue(results[SCENARIOS.damageAvoidUnconsciousness])
  assert.deepEqual(v.offered, ['avoidUnconsciousness', 'heal'])
  assert.deepEqual(v.keeperOffered, ['avoidUnconsciousness', 'heal'])
  // 50 - 1, the next turn's cost doubled
  assert.equal(v.luck, 49)
  assert.equal(v.nextCost, 2)
  assert.equal(v.hp, 0)
  // The spend sets Hanging On, a status with no condition field (diary decision 2026-12-09: Hanging On to consciousness)
  assert.deepEqual(v.statuses, ['dying', 'hangingOn'])
  assert.deepEqual(v.conditions, ['dying'])
  assert.deepEqual(v.after, ['heal'])
})

test(SCENARIOS.damageScratch, () => {
  const v = scenarioValue(results[SCENARIOS.damageScratch])
  // 50 - 20; 0 + 4
  assert.equal(v.luck, 30)
  assert.equal(v.hp, 4)
  assert.deepEqual(v.statuses, [])
  assert.deepEqual(v.conditions, [])
  assert.deepEqual(v.after, [])
})

test(SCENARIOS.damageAvoidDeath, () => {
  const v = scenarioValue(results[SCENARIOS.damageAvoidDeath])
  // Not It's Only a Scratch, which brings a hero back from the brink of death, not from death
  assert.deepEqual(v.offered, ['avoidDeath'])
  assert.equal(v.luck, 0)
  // 0 + 4 + 1
  assert.equal(v.hp, 5)
  assert.deepEqual(v.statuses, [])
  assert.deepEqual(v.conditions, [])
  assert.deepEqual(v.after, [])
})

test(SCENARIOS.conAvoidUnconsciousness, () => {
  const v = scenarioValue(results[SCENARIOS.conAvoidUnconsciousness])
  assert.deepEqual(v.offered, ['avoidUnconsciousness'])
  // The Keeper's page made the CON card, and handed it to the player for the player's roll, as the system hands a card to the user rolling on it, so the player's page makes the spend
  assert.equal(v.maker, 'Test Player 1')
  assert.equal(v.luck, 49)
  assert.deepEqual(v.statuses, ['hangingOn'])
  assert.deepEqual(v.conditions, [])
  assert.equal(v.line, 'Avoid Unconsciousness: 1 luck spent')
  assert.equal(v.appliedCondition, '')
})

test(SCENARIOS.deathRoll, () => {
  const v = scenarioValue(results[SCENARIOS.deathRoll])
  assert.deepEqual(v.offered, ['avoidDeath'])
  assert.equal(v.luck, 0)
  // 0 + 4 + 1
  assert.equal(v.hp, 5)
  assert.deepEqual(v.statuses, ['prone'])
  assert.deepEqual(v.conditions, ['prone'])
  assert.deepEqual(v.cleared, [])
})

test(SCENARIOS.ranged, () => {
  const v = scenarioValue(results[SCENARIOS.ranged])
  assert.deepEqual(v.offered, ['avoidUnconsciousness', 'heal'])
  // The Keeper's page made the ranged card, so the player's spends are made there
  assert.deepEqual(v.makers, ['Keeper', 'Keeper'])
  // 50 - 1 - 20; 0 + 4
  assert.equal(v.luck, 29)
  assert.equal(v.hp, 4)
  // It's Only a Scratch lifting the hero above zero ends the Hanging On that held off the Unconscious of the same hit (diary decision 2026-12-09: It's Only a Scratch ends the Hanging On of its own hit)
  assert.deepEqual(v.statuses, [])
  assert.deepEqual(v.conditions, [])
  assert.deepEqual(v.after, [])
})
