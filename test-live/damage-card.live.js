// Live tests of the damage card's figures, read from test/chat-damage.test.js and the diary decision 2026-11-30 "the damage card's figures held at zero, the roll's own render left as rolled": a damage roll below zero, which a negative damage bonus can give, states 0, with a target or none, armour counted or ignored, and Inflict pain deals 0; the card says armour absorbs the damage only where armour took a total above zero to zero or below; damage above the armour states the total less the armour
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, Fighting (Brawl) 50; Live Target and Live Armoured Target, NPCs, HP 12, armour 0 and 10
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const results = await runScenarios([
  // Source: Keeper Rulebook v1.9, p. 33, a negative damage bonus is deducted from melee damage, and p. 35, the Damage Bonus and Build table: STR + SIZ 2 to 64 gives -2; p. 108, "Armor": deduct the armour points from the damage of an attack passing through it. That a total below zero deals 0, not a negative figure, neither book states: the fork's, diary decision 2026-11-30 "the damage card's figures held at zero, the roll's own render left as rolled"
  ['a damage roll below zero states 0 and deals 0, with a target and armour ignored, and with no target', async t => {
    // The player's Weakling, STR 30 and SIZ 30, damage bonus -2, with a knife of 1D3 and the damage bonus
    const weakling = await t.spawn('Live Shooter', { name: 'Weakling', at: { x: 2, y: 2 }, changes: { system: { characteristics: { str: { value: 30 }, siz: { value: 30 } } } } })
    const target = await t.spawn('Live Armoured Target', { name: 'Plated', at: { x: 3, y: 2 } })
    const knife = await t.fist(weakling, { name: 'Knife', damage: '1D3', addb: true })
    // 30, a success against 50; Plated does not respond
    const { damageCard } = await t.melee({ page: 'Test Player 1', attacker: weakling, weapon: knife, target, attackDice: [[10, 3], [10, 10]], response: 'none', damageDice: [], rollDamage: false })
    // The Keeper sets the armour aside, then the player rolls 1D3: 1, less 2, -1
    await t.clickCard('Keeper', damageCard.id, 'button[data-action="toggleValue"][data-set="ignoreArmor"]')
    await t.waitFor(() => game.messages.get(damageCard.id).flags.CoC7.load.ignoreArmor)
    await t.dice('Test Player 1', [[3, 1]])
    await t.clickCard('Test Player 1', damageCard.id, 'button[data-action="rollDamage"]')
    await t.waitFor(() => game.messages.get(damageCard.id).rolls.length)
    await t.rolled('Test Player 1')
    // Each read once the Keeper's page has drawn the card's data as it stands
    const card = async selector => {
      await t.drawn('Keeper', damageCard.id)
      return document.querySelector('#chat .chat-message[data-message-id="' + damageCard.id + '"] ' + selector)?.textContent.trim()
    }
    const offered = await card('button[data-action="dealDamage"]')
    await t.clickCard('Keeper', damageCard.id, 'button[data-action="dealDamage"]')
    await t.waitFor(() => game.messages.get(damageCard.id).flags.CoC7.load.isDamageInflicted)
    const inflicted = await card('.coc7-faux-button')
    const hp = game.actors.get(target.id).system.attribs.hp.value
    // The player rolls the knife's damage from the sheet, with no target: 1, less 2
    await t.clickSheet('Test Player 1', weakling, 'a[data-group="primary"][data-tab="combat"]')
    const before = new Set(game.messages.map(m => m.id))
    await t.clickSheet('Test Player 1', weakling, '.item[data-item-uuid="' + knife.uuid + '"] [data-action="weapon-damage"][data-range="normal"]')
    const loose = await t.waitFor(() => game.messages.find(m => !before.has(m.id) && m.flags.CoC7?.load?.as === 'CoC7ChatDamage'))
    await t.dice('Test Player 1', [[3, 1]])
    await t.clickCard('Test Player 1', loose.id, 'button[data-action="rollDamage"]')
    await t.waitFor(() => game.messages.get(loose.id).rolls.length)
    await t.rolled('Test Player 1')
    await t.drawn('Keeper', loose.id)
    const total = document.querySelector('#chat .chat-message[data-message-id="' + loose.id + '"] .coc7-faux-button')?.textContent.trim()
    return { rolled: game.messages.get(damageCard.id).rolls[0].total, offered, inflicted, hp, looseRolled: game.messages.get(loose.id).rolls[0].total, total }
  }],
  // Source: Keeper Rulebook v1.9, p. 108, "Armor": deduct the armour points from the damage, as in the example on p. 112, 5 damage against 1 point of armour doing 4. The card's text that armour absorbs it: the system's, held to a total above zero by the same diary decision
  ['armour that takes the damage is said to absorb it, and damage above the armour deals the rest', async t => {
    const brawler = await t.spawn('Live Shooter', { name: 'Brawler', at: { x: 2, y: 2 } })
    const target = await t.spawn('Live Armoured Target', { name: 'Plated', at: { x: 3, y: 2 } })
    // A club of 1D6, against armour 10: 4, all absorbed
    const club = await t.fist(brawler, { name: 'Club', damage: '1D6' })
    const absorbed = await t.melee({ page: 'Test Player 1', attacker: brawler, weapon: club, target, attackDice: [[10, 3], [10, 10]], response: 'none', damageDice: [[6, 4]] })
    const text = async id => {
      await t.drawn('Keeper', id)
      return document.querySelector('#chat .chat-message[data-message-id="' + id + '"] button[data-action="dealDamage"]')?.textContent.trim()
    }
    const absorbedOffer = await text(absorbed.damageCard.id)
    await t.clickCard('Keeper', absorbed.damageCard.id, 'button[data-action="dealDamage"]')
    await t.waitFor(() => game.messages.get(absorbed.damageCard.id).flags.CoC7.load.isDamageInflicted)
    const hpAbsorbed = game.actors.get(target.id).system.attribs.hp.value
    // A maul of 1D6+10: 3, 13, less armour 10, 3
    const maul = await t.fist(brawler, { name: 'Maul', damage: '1D6+10' })
    const through = await t.melee({ page: 'Test Player 1', attacker: brawler, weapon: maul, target, attackDice: [[10, 3], [10, 10]], response: 'none', damageDice: [[6, 3]] })
    const throughOffer = await text(through.damageCard.id)
    await t.clickCard('Keeper', through.damageCard.id, 'button[data-action="dealDamage"]')
    await t.waitFor(() => game.messages.get(through.damageCard.id).flags.CoC7.load.isDamageInflicted)
    return { absorbedOffer, hpAbsorbed, throughOffer, hpThrough: game.actors.get(target.id).system.attribs.hp.value }
  }]
], { players: ['Test Player 1'] })

test('a damage roll below zero states 0 and deals 0, with a target and armour ignored, and with no target', () => {
  const v = scenarioValue(results['a damage roll below zero states 0 and deals 0, with a target and armour ignored, and with no target'])
  // The roll itself is 1 - 2 = -1, as rolled; every figure the card states is 0, and no hit point is lost
  assert.equal(v.rolled, -1)
  assert.equal(v.offered, 'Inflict pain (0)')
  assert.equal(v.inflicted, 'Damage inflicted: 0')
  assert.equal(v.hp, 12)
  assert.equal(v.looseRolled, -1)
  assert.equal(v.total, 'Total damage: 0')
})

test('armour that takes the damage is said to absorb it, and damage above the armour deals the rest', () => {
  const v = scenarioValue(results['armour that takes the damage is said to absorb it, and damage above the armour deals the rest'])
  assert.equal(v.absorbedOffer, 'Inflict pain (Armor absorbs total damage)')
  assert.equal(v.hpAbsorbed, 12)
  // 13 - 10 = 3; 12 - 3 = 9
  assert.equal(v.throughOffer, 'Inflict pain (3)')
  assert.equal(v.hpThrough, 9)
})
