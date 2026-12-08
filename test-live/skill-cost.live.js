// Live tests of a skill's own cost, CLAUDE.md's paragraph on it, with the hh-items pack's Psychometry, whose own effect spends 1D6+4 magic points on each roll: the cost is spent, with any talent's Cost on Skill Check, on every d100 rolled against the skill where a talent's is, which is the roll and its push, a standby card when its owner rolls it, an opposed roll, a combined roll, and a chase obstacle's check, and not a chase speed check; a skill applies no other change of its own effects; the skill sheet has an Effects tab to add one
// Base numbers, from test-live/fixtures: Live Shooter, given POW 100 here for 20 magic points; Psychometry's base is 0, so each roll fails; t.psychic's talent costs 1 magic point more on each roll of Psychometry; Live Target, an NPC, Dodge 30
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
      await t.clickSheet('Test Player 1', psychic, '.item[data-item-uuid="' + skill.uuid + '"] .skill-name.rollable', { shiftKey: true })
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
    await t.pickActor('Test Player 1', token.uuid)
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
    await t.clickSheet('Test Player 1', psychic, '.item[data-item-uuid="' + skill.uuid + '"] .skill-name.rollable', { shiftKey: true })
    const card = await t.newMessage(m => m.flags.CoC7?.load?.as === 'CoC7Check')
    await t.rolled('Test Player 1')
    return { mp: game.actors.get(psychic.id).system.attribs.mp.value, spent: card.flags.CoC7.load.costsSpent?.length ?? 0 }
  }],
  ['a talent cost is spent with the skill cost on the roll and on its push', async t => {
    const { psychic, skill, mp } = await t.psychic()
    // 1D6 2, +4, and the talent's 1: 7, 20 - 7 = 13; then 55, a failure against 0
    await t.dice('Test Player 1', [[6, 2], [10, 5], [10, 5]])
    await t.clickSheet('Test Player 1', psychic, '.item[data-item-uuid="' + skill.uuid + '"] .skill-name.rollable', { shiftKey: true })
    const card = await t.newMessage(m => m.flags.CoC7?.load?.as === 'CoC7Check')
    await t.rolled('Test Player 1')
    const rolled = mp()
    // The player pushes it: 1D6 1, +4, and the talent's 1: 6, 13 - 6 = 7; then 66
    await t.dice('Test Player 1', [[6, 1], [10, 6], [10, 6]])
    await t.expandRoll('Test Player 1', card.id)
    await t.clickCard('Test Player 1', card.id, 'button[data-action="push"]')
    await t.waitFor(() => game.messages.get(card.id).flags.CoC7.load.costsSpent?.length === 2)
    await t.rolled('Test Player 1')
    return { rolled, pushed: mp() }
  }],
  ['a standby card spends nothing until its owner rolls it', async t => {
    const setting = game.settings.get('CoC7', 'stanbyGMRolls')
    try {
      await game.settings.set('CoC7', 'stanbyGMRolls', true)
      const { psychic, skill, mp } = await t.psychic()
      // The Keeper rolls the player's skill, which stands by for its owner, drawing no die
      await t.dice('Keeper', [])
      await t.clickSheet('Keeper', psychic, '.item[data-item-uuid="' + skill.uuid + '"] .skill-name.rollable', { shiftKey: true })
      const card = await t.newMessage(m => m.flags.CoC7?.load?.as === 'CoC7Check')
      await t.rolled('Keeper')
      const standing = mp()
      // The player rolls it: 1D6 3, +4, and the talent's 1: 8, 20 - 8 = 12; then 55
      await t.dice('Test Player 1', [[6, 3], [10, 5], [10, 5]])
      await t.clickCard('Test Player 1', card.id, 'button[data-action="rollCheckCard"]')
      await t.waitFor(() => game.messages.get(card.id).flags.CoC7.load.costsSpent?.length)
      await t.rolled('Test Player 1')
      return { standing, rolled: mp() }
    } finally {
      await game.settings.set('CoC7', 'stanbyGMRolls', setting)
    }
  }],
  ['an opposed roll spends the cost of the skill rolled against', async t => {
    const { psychic, mp } = await t.psychic()
    const rival = await t.spawn('Live Target', { name: 'Rival', at: { x: 5, y: 2 } })
    await ChatMessage.implementation.create({ content: '@coc7.check[type:opposed,rolls:skill#i.skill.psychometry&&' + rival.id + '#skill#Dodge]' })
    const link = await t.newMessage(m => m.content.includes('opposed'))
    // The player clicks it for the psychic, and the Keeper's client makes the card
    await t.clickCard('Test Player 1', link.id, 'a.coc7-link')
    await t.pickActor('Test Player 1', game.scenes.active.tokens.find(token => token.actorId === psychic.id).uuid)
    const card = await t.newMessage(m => m.flags.CoC7?.load?.as === 'CoC7ChatOpposedMessage')
    // The Keeper starts the rolls, rolling the rival's Dodge, of no cost: 77
    await t.dice('Keeper', [[10, 7], [10, 7]])
    await t.clickCard('Keeper', card.id, 'button[data-action="rollNoPlayers"]')
    await t.waitFor(() => game.messages.get(card.id).flags.CoC7.load.isRolling)
    await t.rolled('Keeper')
    // The player rolls the psychic's: 1D6 4, +4, and the talent's 1: 9, 20 - 9 = 11; then 55
    await t.dice('Test Player 1', [[6, 4], [10, 5], [10, 5]])
    await t.clickCard('Test Player 1', card.id, 'button[data-action="rollActor"][data-actor-uuid="' + psychic.uuid + '"]')
    await t.waitFor(() => Object.values(game.messages.get(card.id).flags.CoC7.load.actorRolls).some(roll => roll.costsSpent?.length))
    await t.rolled('Test Player 1')
    return { psychic: mp(), rival: game.actors.get(rival.id).system.attribs.mp.value === rival.system.attribs.mp.value }
  }],
  ['a combined roll spends the costs of its skills once', async t => {
    const { psychic, mp } = await t.psychic()
    await ChatMessage.implementation.create({ content: '@coc7.check[type:combined,rolls:skill#i.skill.psychometry&&skill#i.skill.firearms-handgun]' })
    const link = await t.newMessage(m => m.content.includes('combined'))
    await t.clickCard('Test Player 1', link.id, 'a.coc7-link')
    await t.pickActor('Test Player 1', game.scenes.active.tokens.find(token => token.actorId === psychic.id).uuid)
    const card = await t.newMessage(m => m.flags.CoC7?.load?.as === 'CoC7ChatCombinedMessage')
    // One d100 against both: Psychometry's 1D6 5, +4, and the talent's 1: 10, 20 - 10 = 10; Firearms (Handgun) costs nothing; then 55
    await t.dice('Test Player 1', [[6, 5], [10, 5], [10, 5]])
    await t.clickCard('Test Player 1', card.id, 'button[data-action="rollActor"][data-actor-uuid="' + psychic.uuid + '"]')
    await t.waitFor(() => Object.values(game.messages.get(card.id).flags.CoC7.load.actorRolls).some(roll => roll.costsSpent?.length))
    await t.rolled('Test Player 1')
    return { mp: mp() }
  }],
  ['a chase obstacle check spends the cost, and a chase speed check none', async t => {
    const setting = game.settings.get('CoC7', 'stanbyGMRolls')
    const { psychic, skill, mp } = await t.psychic()
    // 40 points of experience: a speed check is rolled against the skill only where it has points
    await skill.update({ 'system.adjustments.experience': 40 })
    const runner = foundry.utils.randomID()
    const street = foundry.utils.randomID()
    const alley = foundry.utils.randomID()
    // A chase under way, the psychic at the alley, whose fog is passed with Psychometry
    const chase = await Item.implementation.create({
      name: 'Live Chase',
      type: 'chase',
      system: {
        started: true,
        showTokenMovement: false,
        locations: { list: [{ uuid: street, name: 'Street' }, { uuid: alley, name: 'Alley', active: true, obstacle: true, obstacleDetails: { hazard: true, name: 'Fog', checkName: skill.name }, participants: [runner] }] },
        participants: [{ uuid: runner, docUuid: psychic.uuid, name: psychic.name, mov: 8, active: true, speedCheck: { name: skill.name, score: 40 } }]
      }
    })
    try {
      // The Keeper opens the obstacle's card from the chase, validates the obstacle and asks for the roll
      await t.clickSheet('Keeper', chase, '.obstacle[data-location-id="' + alley + '"] [data-action="obstacle-skill-check"]')
      const card = await t.newMessage(m => m.flags.CoC7?.load?.as === 'CoC7ChatChaseObstacle')
      await t.clickCard('Keeper', card.id, 'button[data-action="defineObstacle"]')
      await t.waitFor(() => game.messages.get(card.id).flags.CoC7.load.obstacleDefined)
      await t.clickCard('Keeper', card.id, 'button[data-action="requestRoll"]')
      await t.waitFor(() => game.messages.get(card.id).flags.CoC7.load.playerActionDefined)
      // The player rolls the obstacle's Psychometry: 1D6 6, +4, and the talent's 1: 11, 20 - 11 = 9; then 55, a failure against 40
      await t.dice('Test Player 1', [[6, 6], [10, 5], [10, 5]])
      await t.clickCard('Test Player 1', card.id, 'button[data-action="rollSkillCheck"]')
      await t.waitFor(() => game.messages.get(card.id).flags.CoC7.load.costsSpent?.length)
      await t.rolled('Test Player 1')
      const obstacle = mp()
      // Before the chase starts, the Keeper asks for the psychic's speed check, Psychometry 40, which stands by for its owner with Keeper rolls on standby; the player rolls it: 33, spending no cost
      await chase.update({ 'system.started': false, 'system.locations.list': [] })
      await game.settings.set('CoC7', 'stanbyGMRolls', true)
      await t.clickSheet('Keeper', chase, 'a[data-group="primary"][data-tab="participants"]')
      await t.clickSheet('Keeper', chase, '.participant[data-uuid="' + runner + '"] [data-action="rollSpeedCheck"]')
      // The roll's dialog, rolled as it opens
      await t.click('Keeper', '.application.bonus-selection button[data-action="ok"]')
      const speed = await t.newMessage(m => m.flags.CoC7?.load?.as === 'CoC7Check')
      await t.dice('Test Player 1', [[10, 3], [10, 3]])
      await t.clickCard('Test Player 1', speed.id, 'button[data-action="rollCheckCard"]')
      await t.waitFor(() => game.messages.get(speed.id).flags.CoC7.load.dicePool.rolledDice[0].rolled)
      await t.rolled('Test Player 1')
      return { obstacle, speed: mp(), speedSpent: game.messages.get(speed.id).flags.CoC7.load.costsSpent?.length ?? 0 }
    } finally {
      await game.settings.set('CoC7', 'stanbyGMRolls', setting)
      await chase.sheet.close()
      await chase.delete()
    }
  }],
  ['a skill applies no change of its own effects but its cost', async t => {
    const { skill } = await t.psychic()
    const base = skill.system.base
    // An effect of the skill's own, not applying to the actor, overriding its base
    await skill.createEmbeddedDocuments('ActiveEffect', [{ name: 'Gifted', transfer: false, disabled: false, changes: [{ key: 'system.base', mode: CONST.ACTIVE_EFFECT_MODES.OVERRIDE, value: '90' }] }])
    const held = skill.parent.items.get(skill.id)
    return { base: held.system.base === base, value: held.system.value, effects: held.effects.size }
  }],
  ['the skill sheet has an Effects tab whose control adds an effect to the skill', async t => {
    const { skill } = await t.psychic()
    const before = skill.effects.map(e => e.id)
    // The Keeper opens the skill's sheet at its Effects tab and clicks Add
    await t.clickSheet('Keeper', skill, 'a[data-group="primary"][data-tab="activeEffects"]')
    await t.clickSheet('Keeper', skill, '.tab.activeEffects .items-header .effect-control[data-action="create"] >> nth=0')
    const made = await t.waitFor(() => skill.parent.items.get(skill.id).effects.find(e => !before.includes(e.id)))
    return { before: before.length, after: skill.parent.items.get(skill.id).effects.size, parent: made.parent.uuid === skill.uuid }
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

test('a talent cost is spent with the skill cost on the roll and on its push', () => {
  const v = scenarioValue(results['a talent cost is spent with the skill cost on the roll and on its push'])
  assert.deepEqual(v, { rolled: 13, pushed: 7 })
})

test('a standby card spends nothing until its owner rolls it', () => {
  const v = scenarioValue(results['a standby card spends nothing until its owner rolls it'])
  assert.deepEqual(v, { standing: 20, rolled: 12 })
})

test('an opposed roll spends the cost of the skill rolled against', () => {
  const v = scenarioValue(results['an opposed roll spends the cost of the skill rolled against'])
  assert.deepEqual(v, { psychic: 11, rival: true })
})

test('a combined roll spends the costs of its skills once', () => {
  const v = scenarioValue(results['a combined roll spends the costs of its skills once'])
  assert.deepEqual(v, { mp: 10 })
})

test('a chase obstacle check spends the cost, and a chase speed check none', () => {
  const v = scenarioValue(results['a chase obstacle check spends the cost, and a chase speed check none'])
  assert.deepEqual(v, { obstacle: 9, speed: 9, speedSpent: 0 })
})

test('a skill applies no change of its own effects but its cost', () => {
  const v = scenarioValue(results['a skill applies no change of its own effects but its cost'])
  // The pack's Psychometry: base 0, no other points, kept; its cost effect and the new one
  assert.deepEqual(v, { base: true, value: 0, effects: 2 })
})

test('the skill sheet has an Effects tab whose control adds an effect to the skill', () => {
  const v = scenarioValue(results['the skill sheet has an Effects tab whose control adds an effect to the skill'])
  assert.deepEqual(v, { before: 1, after: 2, parent: true })
})
