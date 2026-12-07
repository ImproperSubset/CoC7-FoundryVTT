// Live tests of a skill's own cost, CLAUDE.md's paragraph on it, with the hh-items pack's Psychometry, whose own effect spends 1D6+4 magic points on each roll
// Base numbers, from test-live/fixtures: Live Shooter, given POW 100 here for 20 magic points; Psychometry's base is 0, so each roll fails
// Dice: [faces, face]; a cost's 1D6 is rolled before the d100; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const results = await runScenarios([
  ['each roll of the skill spends its cost', async t => {
    const psychic = await t.spawn('Live Shooter', { name: 'Psychic', at: { x: 2, y: 2 }, changes: { system: { characteristics: { pow: { value: 100 } }, attribs: { mp: { value: 20 } } } } })
    const skill = await t.giveFromPack(psychic, 'CoC7.hh-items', 'hhPsychometry001')
    const mp = () => game.actors.get(psychic.id).system.attribs.mp.value
    const roll = async dice => {
      await t.dice('Test Player 1', dice)
      t.markMessages()
      await t.inPage('Test Player 1', ({ actorUuid, skillUuid }) => globalThis.liveTest.clickSheet(actorUuid, '.item[data-item-uuid="' + skillUuid + '"] .skill-name.rollable', { shiftKey: true }), { actorUuid: psychic.uuid, skillUuid: skill.uuid })
      const card = await t.newMessage(m => m.flags.CoC7?.load?.as === 'CoC7Check')
      await t.rolled('Test Player 1')
      return card
    }
    // 1D6 2, +4: 6, 20 - 6 = 14; then 1D6 1, +4: 5, 14 - 5 = 9
    const first = await roll([[6, 2], [10, 5], [10, 5]])
    const afterFirst = mp()
    const second = await roll([[6, 1], [10, 9], [10, 9]])
    return { afterFirst, afterSecond: mp(), firstSpent: first.flags.CoC7.load.costsSpent?.length ?? 0, secondSpent: second.flags.CoC7.load.costsSpent?.length ?? 0, skill: first.flags.CoC7.load.key }
  }],
  ['a weapon attack spends none of its skill cost', async t => {
    const { shooter, target } = await t.range({ shooterChanges: { system: { characteristics: { pow: { value: 100 } }, attribs: { mp: { value: 20 } } } } })
    const skill = await t.giveFromPack(shooter, 'CoC7.hh-items', 'hhPsychometry001')
    // A loaded ranged weapon of no cost of its own that attacks with Psychometry
    const [weapon] = await game.actors.get(shooter.id).createEmbeddedDocuments('Item', [{ name: 'Mind Pistol', type: 'weapon', system: { skill: { main: { id: skill.id, name: skill.name } }, range: { normal: { value: 15, damage: '1D6' } }, usesPerRound: { normal: '1', max: '1' }, bullets: 6, ammo: 6, properties: { rngd: true } } }])
    // Tens 3, units 5: 35, and no 1D6 drawn for the skill's cost
    await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon, targets: [target], attackDice: [[10, 3], [10, 5]] })
    return { mp: game.actors.get(shooter.id).system.attribs.mp.value, skill: game.actors.get(shooter.id).items.get(weapon.id).system.skill.main.id === skill.id }
  }],
  ['a skill rolled by CoC ID the actor does not have spends the cost of the skill found', async t => {
    const psychic = await t.spawn('Live Shooter', { name: 'Psychic', at: { x: 2, y: 2 }, changes: { system: { characteristics: { pow: { value: 100 } }, attribs: { mp: { value: 20 } } } } })
    await ChatMessage.implementation.create({ content: '@coc7.check[type:skill,name:i.skill.psychometry]' })
    const link = await t.newMessage(m => m.content.includes('i.skill.psychometry'))
    // The pack's Psychometry is found by its CoC ID: 1D6 3, +4: 7, 20 - 7 = 13, then the d100 55
    await t.dice('Test Player 1', [[6, 3], [10, 5], [10, 5]])
    await t.clickCard('Test Player 1', link.id, 'a.coc7-link', { shiftKey: true })
    // The player owns the base Live Shooter too, so the system asks which actor rolls
    const token = game.scenes.active.tokens.find(tk => tk.actorId === psychic.id)
    await t.inPage('Test Player 1', uuid => globalThis.liveTest.pickActor(uuid), token.uuid)
    const card = await t.newMessage(m => m.flags.CoC7?.load?.as === 'CoC7Check')
    await t.rolled('Test Player 1')
    return { mp: game.actors.get(psychic.id).system.attribs.mp.value, spent: card.flags.CoC7.load.costsSpent?.length ?? 0 }
  }],
  ['an effect left applying to the actor sets no cost', async t => {
    const psychic = await t.spawn('Live Shooter', { name: 'Psychic', at: { x: 2, y: 2 }, changes: { system: { characteristics: { pow: { value: 100 } }, attribs: { mp: { value: 20 } } } } })
    const skill = await t.giveFromPack(psychic, 'CoC7.hh-items', 'hhPsychometry001')
    // "Apply to actor" ticked on the skill's effect
    await skill.effects.getName('Drains magic points').update({ transfer: true })
    // Only the d100, 55, is drawn
    await t.dice('Test Player 1', [[10, 5], [10, 5]])
    await t.inPage('Test Player 1', ({ actorUuid, skillUuid }) => globalThis.liveTest.clickSheet(actorUuid, '.item[data-item-uuid="' + skillUuid + '"] .skill-name.rollable', { shiftKey: true }), { actorUuid: psychic.uuid, skillUuid: skill.uuid })
    const card = await t.newMessage(m => m.flags.CoC7?.load?.as === 'CoC7Check')
    await t.rolled('Test Player 1')
    return { mp: game.actors.get(psychic.id).system.attribs.mp.value, spent: card.flags.CoC7.load.costsSpent?.length ?? 0 }
  }]
], { players: ['Test Player 1'] })

test('each roll of the skill spends its cost', () => {
  const v = scenarioValue(results['each roll of the skill spends its cost'])
  assert.equal(v.afterFirst, 14)
  assert.equal(v.afterSecond, 9)
  assert.equal(v.firstSpent, 1)
  assert.equal(v.secondSpent, 1)
})

test('a weapon attack spends none of its skill cost', () => {
  const v = scenarioValue(results['a weapon attack spends none of its skill cost'])
  assert.equal(v.skill, true)
  assert.equal(v.mp, 20)
})

test('a skill rolled by CoC ID the actor does not have spends the cost of the skill found', () => {
  const v = scenarioValue(results['a skill rolled by CoC ID the actor does not have spends the cost of the skill found'])
  assert.equal(v.mp, 13)
  assert.equal(v.spent, 1)
})

test('an effect left applying to the actor sets no cost', () => {
  const v = scenarioValue(results['an effect left applying to the actor sets no cost'])
  assert.equal(v.mp, 20)
  assert.equal(v.spent, 0)
})
