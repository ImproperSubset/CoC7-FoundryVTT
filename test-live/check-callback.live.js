// Live tests of a check link's callback, CLAUDE.md's sentence on it: a CoC7 check link can carry callbackUuid and callbackContext; a weapon named as callbackUuid passes each report of that check's result, the first and every later update of its card, to its scripts with event 'check result', actor, callbackContext, check, isSuccess, successLevel and messageId, on a client that owns the weapon, the Keeper's where the roller does not. Burn's own callback contexts are in burn.live.js; the rules for no Keeper connected in weapon-no-keeper.live.js
// Each scenario's weapon carries a recorder script, and every page listens, so what each client ran is read from each page. A rule that a page runs nothing is read once the page that does run it has, and after a pause of a second, more than the scripts take
// Base numbers, from test-live/fixtures: Live Shooter, owned by Test Player 1, Luck 50; Live Target, an NPC
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0, then any bonus die's tens. Success levels: failure 0, regular 1, hard 2, extreme 3, critical 4; against 50, hard is 25 or less
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const results = await runScenarios([
  ['a link callback passes each report of the check to the weapon scripts on the client that owns the weapon', async t => {
    const { shooter } = await t.range()
    const gun = await t.handgun(shooter)
    // The Keeper posts a Luck check link naming the player's own pistol as its callback, with a context of the script's own
    await ChatMessage.implementation.create({ content: '@coc7.check[type:attribute,name:lck,callbackUuid:' + gun.uuid + ',callbackContext:live-own]' })
    const link = await t.newMessage(m => m.content.includes('callbackContext'))
    // The player rolls it for the shooter: 82 against 50, a failure
    await t.dice('Test Player 1', [[10, 8], [10, 2]])
    await t.clickCard('Test Player 1', link.id, 'a.coc7-link', { shiftKey: true })
    // The player owns the base Live Shooter too, so the system asks which actor rolls
    await t.pickActor('Test Player 1', game.scenes.active.tokens.find(token => token.actorId === shooter.id).uuid)
    const card = await t.newMessage(m => m.flags.CoC7?.load?.as === 'CoC7Check' && m.flags.CoC7.load.key === 'lck')
    await t.rolled('Test Player 1')
    await t.waitEvents('Test Player 1', 1, { event: 'check result' })
    // The player adds a bonus die of tens 1 to its card: 12, a hard success, reported again
    await t.addDie('Test Player 1', card.id, 1, 1)
    await t.waitEvents('Test Player 1', 2, { event: 'check result' })
    await new Promise(resolve => setTimeout(resolve, 1000))
    return { seen: await t.seen(), cardId: card.id }
  }],
  ['where the roller does not own the callback weapon, the Keeper client runs it', async t => {
    const { shooter, target } = await t.range()
    // The NPC's own pistol, which the player does not own
    const [npcGun] = await game.actors.get(target.id).createEmbeddedDocuments('Item', [{ name: 'NPC Pistol', type: 'weapon', system: { range: { normal: { value: 15, damage: '1D10' } }, properties: { rngd: true } } }])
    await t.recordEvents(npcGun)
    await ChatMessage.implementation.create({ content: '@coc7.check[type:attribute,name:lck,callbackUuid:' + npcGun.uuid + ',callbackContext:live-npc]' })
    const link = await t.newMessage(m => m.content.includes('callbackContext'))
    // The player rolls its own shooter's Luck: 82 against 50, a failure
    await t.dice('Test Player 1', [[10, 8], [10, 2]])
    await t.clickCard('Test Player 1', link.id, 'a.coc7-link', { shiftKey: true })
    await t.pickActor('Test Player 1', game.scenes.active.tokens.find(token => token.actorId === shooter.id).uuid)
    const card = await t.newMessage(m => m.flags.CoC7?.load?.as === 'CoC7Check' && m.flags.CoC7.load.key === 'lck')
    await t.rolled('Test Player 1')
    await t.waitEvents('Keeper', 1, { event: 'check result' })
    await new Promise(resolve => setTimeout(resolve, 1000))
    return { seen: await t.seen(), cardId: card.id, author: card.author.name }
  }]
], { players: ['Test Player 1'] })

/**
 * The recorder's record of a check's result
 * @param {object} options
 * @param {string} options.context
 * @param {string} options.cardId
 * @param {boolean} options.isSuccess
 * @param {int} options.successLevel
 * @returns {object}
 */
function report ({ context, cardId, isSuccess, successLevel }) {
  // check holds the check, read back as its card's id
  return { effect: 'Live test event recorder', event: 'check result', attacker: null, target: null, weapon: null, damage: null, isCritical: null, actor: 'Shooter', callbackContext: context, check: cardId, isSuccess, successLevel, messageId: cardId, card: null }
}

const NOTHING = { events: [], hooks: [] }

test('a link callback passes each report of the check to the weapon scripts on the client that owns the weapon', () => {
  const v = scenarioValue(results['a link callback passes each report of the check to the weapon scripts on the client that owns the weapon'])
  assert.deepEqual(v.seen['Test Player 1'], {
    events: [
      report({ context: 'live-own', cardId: v.cardId, isSuccess: false, successLevel: 0 }),
      report({ context: 'live-own', cardId: v.cardId, isSuccess: true, successLevel: 2 })
    ],
    hooks: []
  })
  assert.deepEqual(v.seen.Keeper, NOTHING)
})

test('where the roller does not own the callback weapon, the Keeper client runs it', () => {
  const v = scenarioValue(results['where the roller does not own the callback weapon, the Keeper client runs it'])
  assert.equal(v.author, 'Test Player 1')
  assert.deepEqual(v.seen.Keeper, { events: [report({ context: 'live-npc', cardId: v.cardId, isSuccess: false, successLevel: 0 })], hooks: [] })
  assert.deepEqual(v.seen['Test Player 1'], NOTHING)
})
