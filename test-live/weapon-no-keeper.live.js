// Live tests of the weapon events and costs with no Keeper connected, CLAUDE.md's sentences on them: a fumble runs the weapon's scripts and weaponFumbleCoC7 on the client that rolled it; a check link's callback runs on a client that owns the weapon, and where the roller does not own it, with no Keeper connected no script runs and the roller is told a Keeper is missing; a skill's own cost and a talent's Cost on Skill Check are spent; a weapon's attack cost is spent and a No ammunition weapon spends no round; developLuck applies the gain at most once for each card. Each scenario is set up in a Keeper's call, played in a call with Test Player 1 and no Keeper, and read in a Keeper's call
// A hit has no rule here: with no Keeper connected no hit can be dealt, the ranged card's Inflict pain button and the damage card's Deal damage being the Keeper's
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, Firearms (Handgun) 60, Luck 50, MP 10; Live Target, an NPC. t.psychic: 20 magic points, Psychometry, base 0, costing 1D6+4 a roll, and a talent costing 1 more. The hh-items Flame Pistol: a penalty die, a magic point a shot, No ammunition
// Dice: [faces, face]; a cost's die is rolled before the d100; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0, then any penalty or bonus die's tens
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runNoKeeperScenarios, scenarioValue } from './lib/scenarios.js'

// The notification requestKeeperAction shows where no Keeper is connected, by its key, as the system passes it to ui.notifications
const NO_KEEPER = 'Test Player 1: CoC7.ErrorMissingKeeperUser'

const results = await runNoKeeperScenarios([
  ['with no Keeper connected a player ranged fumble runs the scripts and the hook on the player client', {
    setup: async t => {
      const { shooter, target } = await t.range({ names: { shooter: 'Shooter A', target: 'Target A' }, row: 2 })
      const gun = await t.handgun(shooter)
      return { shooter: { id: shooter.id, uuid: shooter.uuid }, target: { id: target.id }, gun: { id: gun.id, uuid: gun.uuid } }
    },
    // 100 against 60, a fumble
    play: async (t, { shooter, target, gun }) => {
      const card = await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target], attackDice: [[10, 10], [10, 10]] })
      await t.waitEvents('Test Player 1', 1, { event: 'fumble' })
      await new Promise(resolve => setTimeout(resolve, 1000))
      return { seen: await t.seen(), cardId: card.id }
    }
  }],
  ['with no Keeper connected a link callback runs on the client that owns the weapon', {
    setup: async t => {
      const { shooter } = await t.range({ names: { shooter: 'Shooter B', target: 'Target B' }, row: 4 })
      const gun = await t.handgun(shooter)
      const link = await ChatMessage.implementation.create({ content: '@coc7.check[type:attribute,name:lck,callbackUuid:' + gun.uuid + ',callbackContext:live-alone]' })
      return { linkId: link.id, shooterId: shooter.id }
    },
    // The player rolls the shooter's Luck from the link: 82 against 50, a failure
    play: async (t, { linkId, shooterId }) => {
      await t.dice('Test Player 1', [[10, 8], [10, 2]])
      await t.clickCard('Test Player 1', linkId, 'a.coc7-link', { shiftKey: true })
      await t.pickActor('Test Player 1', game.scenes.active.tokens.find(token => token.actorId === shooterId).uuid)
      await t.waitEvents('Test Player 1', 1, { event: 'check result' })
      await t.rolled('Test Player 1')
      await new Promise(resolve => setTimeout(resolve, 1000))
      const card = game.messages.find(m => m.flags.CoC7?.load?.as === 'CoC7Check' && m.flags.CoC7.load.callbackContext === 'live-alone')
      return { seen: await t.seen(), cardId: card.id }
    }
  }],
  ['with no Keeper connected a link callback whose weapon the roller does not own runs nothing and says a Keeper is missing', {
    setup: async t => {
      const { shooter, target } = await t.range({ names: { shooter: 'Shooter C', target: 'Target C' }, row: 6 })
      // The NPC's own pistol, which the player does not own
      const [npcGun] = await game.actors.get(target.id).createEmbeddedDocuments('Item', [{ name: 'NPC Pistol', type: 'weapon', system: { range: { normal: { value: 15, damage: '1D10' } }, properties: { rngd: true } } }])
      await t.recordEvents(npcGun)
      const link = await ChatMessage.implementation.create({ content: '@coc7.check[type:attribute,name:lck,callbackUuid:' + npcGun.uuid + ',callbackContext:live-npc-alone]' })
      return { linkId: link.id, shooterId: shooter.id }
    },
    // The player rolls its shooter's Luck: 82 against 50, a failure
    play: async (t, { linkId, shooterId }) => {
      await t.dice('Test Player 1', [[10, 8], [10, 2]])
      await t.clickCard('Test Player 1', linkId, 'a.coc7-link', { shiftKey: true })
      await t.pickActor('Test Player 1', game.scenes.active.tokens.find(token => token.actorId === shooterId).uuid)
      // The callback has been asked for once it has looked for the Keeper and found none
      await t.inPage('Test Player 1', () => globalThis.liveTest.waitFor(() => globalThis.liveTest.notes.some(n => n.message === 'CoC7.ErrorMissingKeeperUser')))
      await t.rolled('Test Player 1')
      await new Promise(resolve => setTimeout(resolve, 1000))
      const card = game.messages.find(m => m.flags.CoC7?.load?.as === 'CoC7Check' && m.flags.CoC7.load.callbackContext === 'live-npc-alone')
      return { seen: await t.seen(), author: card.author.name }
    }
  }],
  ['with no Keeper connected a roll of the skill spends its cost and the talent cost', {
    setup: async t => {
      const { psychic, skill } = await t.psychic({ at: { x: 2, y: 8 } })
      return { psychic: { id: psychic.id, uuid: psychic.uuid }, skillUuid: skill.uuid }
    },
    // The player rolls Psychometry: 1D6 2, +4, and the talent's 1: 7, 20 - 7 = 13; then 55
    play: async (t, { psychic, skillUuid }) => {
      await t.dice('Test Player 1', [[6, 2], [10, 5], [10, 5]])
      await t.clickSheet('Test Player 1', psychic, '.item[data-item-uuid="' + skillUuid + '"] .skill-name.rollable', { shiftKey: true })
      await t.waitFor(() => game.messages.find(m => m.flags.CoC7?.load?.as === 'CoC7Check' && m.flags.CoC7.load.actorUuid === psychic.uuid && m.flags.CoC7.load.costsSpent?.length))
      await t.rolled('Test Player 1')
      return { mp: game.actors.get(psychic.id).system.attribs.mp.value }
    },
    check: async (t, { psychic }) => ({ mp: game.actors.get(psychic.id).system.attribs.mp.value })
  }],
  ['with no Keeper connected a Flame Pistol shot spends its magic point and no round', {
    setup: async t => {
      const { shooter, target, pistol } = await t.range({ names: { shooter: 'Shooter E', target: 'Target E' }, row: 10 })
      return { shooter: { id: shooter.id, uuid: shooter.uuid }, target: { id: target.id }, pistol: { id: pistol.id, uuid: pistol.uuid }, ammo: pistol.system.ammo }
    },
    // One shot that misses, with the pistol's penalty die: 95
    play: async (t, { shooter, target, pistol }) => {
      const card = await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: pistol, targets: [target], attackDice: [[10, 9], [10, 5], [10, 2]] })
      return { rounds: card.flags.CoC7.load.shots.map(s => s.bulletsShot) }
    },
    check: async (t, { shooter, pistol }) => ({ mp: game.actors.get(shooter.id).system.attribs.mp.value, ammo: game.actors.get(shooter.id).items.get(pistol.id).system.ammo })
  }],
  ['with no Keeper connected developLuck applies the gain to a Luck card once', {
    setup: async t => {
      const lucky = await t.spawn('Live Shooter', { name: 'Lucky', at: { x: 2, y: 12 } })
      return { lucky: { id: lucky.id, uuid: lucky.uuid } }
    },
    // The player rolls Luck from the sheet: 82 against 50, a failure; the gain is 1D10: 4; a second call draws no die
    play: async (t, { lucky }) => {
      await t.dice('Test Player 1', [[10, 8], [10, 2]])
      await t.clickSheet('Test Player 1', lucky, '.attr-luck .attribute-name.rollable', { shiftKey: true })
      const card = await t.waitFor(() => game.messages.find(m => m.flags.CoC7?.load?.as === 'CoC7Check' && m.flags.CoC7.load.actorUuid === lucky.uuid && m.flags.CoC7.load.key === 'lck'))
      await t.rolled('Test Player 1')
      await t.dice('Test Player 1', [[10, 4]])
      const first = await t.inPage('Test Player 1', id => game.CoC7.developLuck(id), card.id)
      await t.rolled('Test Player 1')
      await t.dice('Test Player 1', [])
      const second = await t.inPage('Test Player 1', id => game.CoC7.developLuck(id), card.id)
      await t.rolled('Test Player 1')
      return { first, second, cardId: card.id }
    },
    check: async (t, { lucky }) => ({ luck: game.actors.get(lucky.id).system.attribs.lck.value })
  }]
], { players: ['Test Player 1'] })

const NOTHING = { events: [], hooks: [] }

test('with no Keeper connected a player ranged fumble runs the scripts and the hook on the player client', () => {
  const v = scenarioValue(results['with no Keeper connected a player ranged fumble runs the scripts and the hook on the player client'])
  assert.equal(v.activeGM, null)
  const card = { id: v.play.cardId, as: 'CoC7ChatCombatRanged', damageDealt: false, isDamageInflicted: null, weaponRolled: true, fumbleAnnounced: null }
  assert.deepEqual(v.play.seen['Test Player 1'], {
    events: [{ effect: 'Live test event recorder', event: 'fumble', attacker: 'Shooter A', target: null, weapon: v.setup.gun.id, damage: null, isCritical: null, actor: null, callbackContext: null, check: null, isSuccess: null, successLevel: null, messageId: null, card }],
    // The mark the script set on its this: the hook was given the same object
    hooks: [{ hook: 'weaponFumbleCoC7', event: 'fumble', attacker: 'Shooter A', target: null, weapon: v.setup.gun.id, damage: null, isCritical: null, mark: 'marked' }]
  })
})

test('with no Keeper connected a link callback runs on the client that owns the weapon', () => {
  const v = scenarioValue(results['with no Keeper connected a link callback runs on the client that owns the weapon'])
  assert.equal(v.activeGM, null)
  assert.deepEqual(v.play.seen['Test Player 1'], {
    events: [{ effect: 'Live test event recorder', event: 'check result', attacker: null, target: null, weapon: null, damage: null, isCritical: null, actor: 'Shooter B', callbackContext: 'live-alone', check: v.play.cardId, isSuccess: false, successLevel: 0, messageId: v.play.cardId, card: null }],
    hooks: []
  })
})

test('with no Keeper connected a link callback whose weapon the roller does not own runs nothing and says a Keeper is missing', () => {
  const v = scenarioValue(results['with no Keeper connected a link callback whose weapon the roller does not own runs nothing and says a Keeper is missing'], { errors: [NO_KEEPER] })
  assert.equal(v.activeGM, null)
  assert.equal(v.play.author, 'Test Player 1')
  assert.deepEqual(v.play.seen['Test Player 1'], NOTHING)
})

test('with no Keeper connected a roll of the skill spends its cost and the talent cost', () => {
  const v = scenarioValue(results['with no Keeper connected a roll of the skill spends its cost and the talent cost'])
  assert.equal(v.activeGM, null)
  assert.equal(v.play.mp, 13)
  assert.equal(v.check.mp, 13)
})

test('with no Keeper connected a Flame Pistol shot spends its magic point and no round', () => {
  const v = scenarioValue(results['with no Keeper connected a Flame Pistol shot spends its magic point and no round'])
  assert.equal(v.activeGM, null)
  // No ammunition counts the shot's full round, spending none
  assert.deepEqual(v.play.rounds, [1])
  // 10 - 1
  assert.deepEqual(v.check, { mp: 9, ammo: v.setup.ammo })
})

test('with no Keeper connected developLuck applies the gain to a Luck card once', () => {
  const v = scenarioValue(results['with no Keeper connected developLuck applies the gain to a Luck card once'])
  assert.equal(v.activeGM, null)
  assert.equal(v.play.first, true)
  assert.equal(v.play.second, false)
  // 50 + 4
  assert.equal(v.check.luck, 54)
})
