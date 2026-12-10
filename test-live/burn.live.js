// Live tests of the Burn weapon property: every rule of .hh/docs/flame-pistol.md's section "The Burn rule", and CLAUDE.md's paragraph on Burn, setAlight and requestBurnLuck
// Base numbers, from test-live/fixtures: Live Shooter, Firearms (Handgun) 60, Luck 50, MP 10, HP 12; Live Target and Live Armoured Target, NPCs, HP 12, Luck 40, armour 0 and 10. The hh-items Flame Pistol: 1D10, Burn, one penalty die, 1 MP a shot
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0, then any penalty die's tens. A Luck roll of 82 is [10, 8], [10, 2]
// The rules for no Keeper connected are in burn-no-keeper.live.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const PLAYER = 'Test Player 1'

const results = await runScenarios([
  ['a hit rolls the target Luck at once and a failure lights Burning', async t => {
    const { shooter, target, pistol } = await t.range()
    // Attack 35 (tens 3, units 5, penalty tens 2, the worse kept), damage 4, the Keeper's client rolls the NPC's Luck: 82
    const card = await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: pistol, targets: [target], attackDice: [[10, 3], [10, 5], [10, 2]], damageDice: [[10, 4]], keeperDice: [[10, 8], [10, 2]] })
    const luck = await t.newMessage(m => m.flags.CoC7?.load?.key === 'lck')
    await t.burnResult(target, luck.id, 'failure')
    await t.rolled('Keeper')
    const dialogs = await Promise.all(['Keeper', ...t.players].map(page => t.inPage(page, () => [...foundry.applications.instances.values()].filter(a => a instanceof foundry.applications.api.DialogV2).length)))
    return {
      hp: game.actors.get(target.id).system.attribs.hp.value,
      luckCards: t.luckCards().length,
      author: luck.author.name,
      callbackUuid: luck.flags.CoC7.load.callbackUuid,
      callbackContext: luck.flags.CoC7.load.callbackContext,
      isStandby: luck.flags.CoC7.load.isStandby,
      pistolUuid: pistol.uuid,
      targetUuid: target.uuid,
      luckId: luck.id,
      fires: t.fires(target),
      burnResults: game.actors.get(target.id).getFlag('CoC7', 'burnResults'),
      dialogs,
      cardId: card.id
    }
  }],
  ['each shot that hit rolls the target Luck', async t => {
    const { shooter, target, pistol } = await t.range()
    // Two shots in one round, each with a second penalty die, which the system's ranged card adds to each shot where more than one is fired: tens 3, units 5, penalty tens 2 and 2, so 35 each; each 4 damage; each hit's Luck 21 against 40, a success
    await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: pistol, targets: [target], shots: 2, attackDice: [[10, 3], [10, 5], [10, 2], [10, 2], [10, 3], [10, 5], [10, 2], [10, 2]], damageDice: [[10, 4], [10, 4]], keeperDice: [[10, 2], [10, 1], [10, 2], [10, 1]] })
    await t.waitFor(() => t.luckCards().length === 2)
    const cards = t.luckCards()
    for (const card of cards) {
      await t.burnResult(target, card.id, 'success')
    }
    await t.rolled('Keeper')
    return {
      hp: game.actors.get(target.id).system.attribs.hp.value,
      contexts: cards.map(c => c.flags.CoC7.load.callbackContext),
      targetUuid: target.uuid,
      fires: t.fires(target)
    }
  }],
  ['a hit whose damage armour took whole still rolls', async t => {
    const { shooter, target, pistol } = await t.range({ target: 'Live Armoured Target' })
    // 4 damage against armour 10 deals none; Luck 82 fails
    await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: pistol, targets: [target], attackDice: [[10, 3], [10, 5], [10, 2]], damageDice: [[10, 4]], keeperDice: [[10, 8], [10, 2]] })
    const luck = await t.newMessage(m => m.flags.CoC7?.load?.key === 'lck')
    await t.burnResult(target, luck.id, 'failure')
    return { hp: game.actors.get(target.id).system.attribs.hp.value, fires: t.fires(target).map(f => f.burn.amount) }
  }],
  ['the first burn is the least the normal range damage rolls without the damage bonus', async t => {
    const { shooter, target, pistol } = await t.range()
    await pistol.update({ 'system.range.normal.damage': '1D6+3', 'system.properties.addb': true })
    // Damage 1D6+3 plus the shooter's damage bonus 1D4: d6 1, d4 1, so 5; the first burn the least of 1D6+3, 4, the bonus left out
    await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: pistol, targets: [target], attackDice: [[10, 3], [10, 5], [10, 2]], damageDice: [[6, 1], [4, 1]], keeperDice: [[10, 8], [10, 2]] })
    const luck = await t.newMessage(m => m.flags.CoC7?.load?.key === 'lck')
    await t.burnResult(target, luck.id, 'failure')
    return { hp: game.actors.get(target.id).system.attribs.hp.value, context: luck.flags.CoC7.load.callbackContext, targetUuid: target.uuid, amounts: t.fires(target).map(f => f.burn.amount) }
  }],
  ['only the target own roll counts', async t => {
    const { shooter, target, pistol } = await t.range()
    // The Keeper posts a Luck check link carrying Burn's context for the target; the player rolls it for the shooter: 99 against 50, a failure
    await ChatMessage.implementation.create({ content: '@coc7.check[type:attribute,name:lck,callbackUuid:' + pistol.uuid + ',callbackContext:burn-1-' + target.uuid + ']' })
    const link = await t.newMessage(m => m.content.includes('callbackContext'))
    await t.dice('Test Player 1', [[10, 9], [10, 9]])
    await t.clickCard('Test Player 1', link.id, 'a.coc7-link', { shiftKey: true })
    // The player owns the base Live Shooter too, so the system asks which actor rolls: the shooter's token
    const shooterToken = game.scenes.active.tokens.find(token => token.actorId === shooter.id)
    await t.pickActor('Test Player 1', shooterToken.uuid)
    const luck = await t.newMessage(m => m.flags.CoC7?.load?.key === 'lck')
    await t.rolled('Test Player 1')
    // The card's callback runs on the player's client, which owns the pistol; once Burn has handled it, nothing is recorded or lit for anyone
    await t.reported('Test Player 1', luck.id, 1)
    return {
      roller: game.actors.get(luck.flags.CoC7.load.actorUuid.split('.').pop())?.name ?? luck.flags.CoC7.load.actorUuid,
      targetFires: t.fires(target).length,
      shooterFires: t.fires(shooter).length,
      targetResults: game.actors.get(target.id).getFlag('CoC7', 'burnResults') ?? null,
      shooterResults: game.actors.get(shooter.id).getFlag('CoC7', 'burnResults') ?? null
    }
  }],
  ['any burning effect counts as burning, and a failure it covers never lights', async t => {
    const { target, pistol } = await t.range()
    // A fire no Burn card lit, as the token HUD's status sets it
    await game.actors.get(target.id).toggleStatusEffect('burning', { active: true })
    const { card: luck, record } = await t.burnLuckFailure(target, pistol, 3)
    const whileBurning = t.fires(target).length
    // The Keeper puts that fire out; the card's failure is reported again, a bonus die of 90 leaving it 82, and lights nothing
    await game.actors.get(target.id).toggleStatusEffect('burning', { active: false })
    await t.keeperBonusDie(luck.id, 9)
    await t.reported('Keeper', luck.id, 2)
    return { record, whileBurning, after: t.fires(target).length }
  }],
  ['a failure turned into a success puts out the fire its card lit', async t => {
    const { target, pistol } = await t.range()
    const { card: luck } = await t.burnLuckFailure(target, pistol, 1)
    const lit = t.fires(target).map(f => f.burn.messageId)
    // The same failure reported again, a bonus die of 90 leaving it 82, does nothing
    await t.keeperBonusDie(luck.id, 9)
    await t.reported('Keeper', luck.id, 2)
    const again = t.fires(target).map(f => f.id)
    // A second bonus die of 10 makes it 12 against 40, a success
    await t.keeperBonusDie(luck.id, 1)
    const record = await t.burnResult(target, luck.id, 'success')
    await t.waitFor(() => t.fires(target).length === 0)
    return { lit, luckId: luck.id, again: again.length, record, after: t.fires(target).length }
  }],
  ['a fire put out by hand is never relit', async t => {
    const { target, pistol } = await t.range()
    const { card: luck } = await t.burnLuckFailure(target, pistol, 1)
    await game.actors.get(target.id).toggleStatusEffect('burning', { active: false })
    const putOut = t.fires(target).length
    await t.keeperBonusDie(luck.id, 9)
    await t.reported('Keeper', luck.id, 2)
    return { putOut, after: t.fires(target).length }
  }],
  ['a covered failure relights when its fire card turns to a success', async t => {
    const { target, pistol } = await t.range()
    const roll = async amount => (await t.burnLuckFailure(target, pistol, amount)).card.id
    // Three failures, 82 each: A at 1 lights, B at 3 and C at 5 are covered by A
    const a = await roll(1)
    const b = await roll(3)
    const c = await roll(5)
    const covered = foundry.utils.deepClone(game.actors.get(target.id).getFlag('CoC7', 'burnResults'))
    // A bonus die of 10 makes A 12, a success: A's fire out, B lights at its own 3, C passes to B's fire
    await t.keeperBonusDie(a, 1)
    await t.burnResult(target, a, 'success')
    await t.waitFor(() => t.fires(target).some(f => f.burn?.messageId === b))
    return { a, b, c, covered, fires: t.fires(target).map(f => f.burn), after: game.actors.get(target.id).getFlag('CoC7', 'burnResults') }
  }],
  ['a failure recorded before a fire was put out by hand never relights', async t => {
    const { target, pistol } = await t.range()
    // Two failures, 82 each: A at 1 lights, B at 3 is covered by A
    const { card: { id: a } } = await t.burnLuckFailure(target, pistol, 1)
    await t.burnLuckFailure(target, pistol, 3)
    // The Keeper puts A's fire out by hand, then a bonus die of 10 makes A a success: no fire is A's to put out, so B does not relight
    await game.actors.get(target.id).toggleStatusEffect('burning', { active: false })
    await t.keeperBonusDie(a, 1)
    await t.reported('Keeper', a, 2)
    return { fires: t.fires(target).length }
  }],
  ['two reports of one card arriving together light one fire', async t => {
    const { target, pistol } = await t.range()
    // A Luck card that succeeded, 21 against 40, then the same card's failure reported twice at once, as a card updated twice in quick succession reports it; entered below the control, through the weapon's callback
    await t.dice('Keeper', [[10, 2], [10, 1]])
    await game.CoC7.requestBurnLuck({ actor: target, weapon: pistol, amount: 1 })
    const luck = await t.newMessage(m => m.flags.CoC7?.load?.key === 'lck')
    await t.burnResult(target, luck.id, 'success')
    await t.rolled('Keeper')
    const weapon = game.actors.get(pistol.parent.id).items.get(pistol.id)
    const report = () => weapon.system.updateRoll({ isRolled: true, actor: Promise.resolve(game.actors.get(target.id)), callbackContext: 'burn-1-' + target.uuid, isSuccess: false, successLevel: 0, message: { id: luck.id } })
    await Promise.all([report(), report()])
    return { fires: t.fires(target).length }
  }],
  ['the burn deals at the start of the burning turn, armour ignored, doubling', async t => {
    const { shooter, target } = await t.range({ target: 'Live Armoured Target' })
    // Round 1: the shooter's turn, then the target's: 2, armour 10 ignored, 12 - 2 = 10
    const { combat, hp } = await t.burningCombat(shooter, target, 2)
    const shooterTurn = hp()
    await combat.nextTurn()
    const first = await t.waitFor(() => hp() === 10 && hp())
    // Round 2: the shooter's turn, then the target's: 4, 10 - 4 = 6
    await combat.nextTurn()
    await combat.nextTurn()
    const second = await t.waitFor(() => hp() === 6 && hp())
    return { shooterTurn, first, second, burn: t.fires(target)[0].burn, combatId: combat.id }
  }],
  // Source: no rulebook's: the fork's Burn rule, .hh/docs/flame-pistol.md, "When it burns": the combat and round of the last burn are kept, and each later burn doubles the one before (diary decision 2026-12-06: the burn's damage)
  ['a new combat burns from its first round, the doubling carried on', async t => {
    const { shooter, target } = await t.range()
    // The first combat's round 1, the target's turn: 2, 12 - 2 = 10
    const { combat, hp } = await t.burningCombat(shooter, target, 2)
    await combat.nextTurn()
    const first = await t.waitFor(() => hp() === 10 && hp())
    // The Keeper ends it and starts another, still burning: its round 1, the target's turn: 4, 10 - 4 = 6
    await combat.delete()
    const next = await t.combat([shooter, target])
    await next.startCombat()
    await next.nextTurn()
    const second = await t.waitFor(() => hp() !== 10 && hp())
    return { first, second, burns: t.fires(target)[0].burn.burns }
  }],
  // Source: as above, "The Burn rule": a hit by a Burn weapon rolls the target's Luck; a weapon without the property rolls none
  ['a hit by a weapon without Burn rolls no Luck and lights nothing', async t => {
    const { shooter, target } = await t.range()
    const gun = await t.handgun(shooter)
    // 35, a hit, damage 4; the Keeper deals it, with a Luck roll's dice given, so a roll made all the same draws them
    await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: gun, targets: [target], attackDice: [[10, 3], [10, 5]], damageDice: [[10, 4]], keeperDice: [[10, 8], [10, 2]] })
    await t.waitFor(() => game.actors.get(target.id).system.attribs.hp.value === 8)
    // Time for a roll made all the same; the dice are put back here, not by t.rolled, which holds every face given to be drawn: here none is to be
    await new Promise(resolve => setTimeout(resolve, 1000))
    const drawn = (await t.inPage('Keeper', () => globalThis.liveTest.releaseDice())).drawn.length
    return { drawn, luckCards: t.luckCards().length, fires: t.fires(target).length }
  }],
  ['a turn burns at most once a round', async t => {
    const { shooter, target } = await t.range()
    const { combat, hp } = await t.burningCombat(shooter, target, 2)
    await combat.nextTurn()
    await t.waitFor(() => hp() === 10)
    // A step back and forward again, then a change of order that puts the target first, in the same round
    await combat.previousTurn()
    await combat.nextTurn()
    await combat.setInitiative(combat.combatants.find(c => c.actorId === shooter.id).id, 0)
    const roundOne = { hp: hp(), burns: t.fires(target)[0].burn.burns }
    // Then on to round 2, where the target's turn burns 4: with no second burn in round 1, 12 - 2 - 4 = 6, after two burns. A second burn in round 1 would deal 4 and leave 6 too, so the test reads the round-2 burn itself, after which a wrong one shows as a third burn of 8. A burn writes its flag, then deals its damage, so the hit points read are those of the first update after the round-2 flag
    const log = []
    const hooks = [
      ['updateActiveEffect', Hooks.on('updateActiveEffect', effect => effect.parent?.id === target.id && log.push({ burn: effect.getFlag('CoC7', 'burn') }))],
      ['updateActor', Hooks.on('updateActor', (actor, change) => actor.id === target.id && foundry.utils.hasProperty(change, 'system.attribs.hp.value') && log.push({ hp: actor.system.attribs.hp.value }))]
    ]
    try {
      await combat.nextRound()
      const stillFirst = await t.waitFor(() => game.combats.get(combat.id).combatant?.actorId === target.id && game.combats.get(combat.id).round === 2)
      const flagged = await t.waitFor(() => {
        const at = log.findIndex(entry => entry.burn?.round === 2)
        return at >= 0 && log.slice(at + 1).some(entry => 'hp' in entry) && { burn: log[at].burn, hp: log.slice(at + 1).find(entry => 'hp' in entry).hp }
      })
      return { roundOne, stillFirst, hp: flagged.hp, burns: flagged.burn.burns }
    } finally {
      for (const [hook, id] of hooks) {
        Hooks.off(hook, id)
      }
    }
  }],
  ['a turn core skips on Next Round still burns', async t => {
    const { shooter, target } = await t.range()
    // On the shooter's turn the Keeper goes to the next round, skipping the target's turn: 12 - 2 = 10
    const { combat, hp } = await t.burningCombat(shooter, target, 2)
    await combat.nextRound()
    const after = await t.waitFor(() => hp() === 10 && hp())
    return { after, round: game.combats.get(combat.id).round }
  }],
  ['a fire put out burns no more, and an actor in no combat does not burn', async t => {
    const { shooter, target } = await t.range()
    const bystander = await t.spawn('Live Target', { name: 'Bystander', at: { x: 7, y: 5 } })
    const witness = await t.spawn('Live Target', { name: 'Witness', at: { x: 7, y: 7 } })
    await game.CoC7.setAlight(game.actors.get(target.id), 2)
    await game.CoC7.setAlight(game.actors.get(bystander.id), 2)
    await game.CoC7.setAlight(game.actors.get(witness.id), 2)
    await game.actors.get(target.id).toggleStatusEffect('burning', { active: false })
    // The target's turn, then the witness's, still burning, whose burn shows the turns have started: 12 - 2 = 10
    const combat = await t.combat([shooter, target, witness])
    await combat.startCombat()
    await combat.nextTurn()
    await combat.nextTurn()
    const witnessed = await t.waitFor(() => game.actors.get(witness.id).system.attribs.hp.value === 10 && 10)
    return { witnessed, target: game.actors.get(target.id).system.attribs.hp.value, bystander: game.actors.get(bystander.id).system.attribs.hp.value }
  }],
  ['setAlight lights an actor not already burning', async t => {
    const { target } = await t.range()
    const first = await game.CoC7.setAlight(game.actors.get(target.id), 3)
    const second = await game.CoC7.setAlight(game.actors.get(target.id), 5)
    return { first, second, fires: t.fires(target) }
  }],
  ['requestBurnLuck rolls on the owner client, or asks the Keeper, and needs a weapon', async t => {
    const { shooter, target, pistol } = await t.range()
    // The player asks for its own shooter's Luck: rolled in the player's page, 82 against 50, a failure that lights the shooter at 2
    await t.dice('Test Player 1', [[10, 8], [10, 2]])
    const own = await t.asUser('Test Player 1', async ({ actorId, pistolId }) => {
      const actor = game.actors.get(actorId)
      return game.CoC7.requestBurnLuck({ actor, weapon: actor.items.get(pistolId), amount: 2 })
    }, { actorId: shooter.id, pistolId: pistol.id })
    const ownCard = await t.newMessage(m => m.flags.CoC7?.load?.callbackContext === 'burn-2-' + shooter.uuid)
    // The player's own investigator: the card waits for the player's Roll, posted by the player's own client (diary decision 2026-12-10: Burn's Luck on a player's investigator held for the player's Roll)
    const ownHeld = { isStandby: ownCard.flags.CoC7.load.isStandby, whisper: ownCard.whisper.length }
    await t.clickCard('Test Player 1', ownCard.id, 'button[data-action="rollCheckCard"]')
    await t.burnResult(shooter, ownCard.id, 'failure', 'Test Player 1')
    await t.rolled('Test Player 1')
    // The player asks for the Keeper's NPC's Luck: the Keeper's client rolls it, 21 against 40, a success
    await t.dice('Keeper', [[10, 2], [10, 1]])
    const asked = await t.asUser('Test Player 1', async ({ actorId, pistolId, targetUuid }) => {
      return game.CoC7.requestBurnLuck({ actor: await fromUuid(targetUuid), weapon: game.actors.get(actorId).items.get(pistolId), amount: 2 })
    }, { actorId: shooter.id, pistolId: pistol.id, targetUuid: target.uuid })
    const askedCard = await t.newMessage(m => m.flags.CoC7?.load?.callbackContext === 'burn-2-' + target.uuid)
    await t.burnResult(target, askedCard.id, 'success')
    await t.rolled('Keeper')
    // No weapon, no roll
    const none = await t.asUser('Test Player 1', async actorId => game.CoC7.requestBurnLuck({ actor: game.actors.get(actorId), weapon: null, amount: 2 }), shooter.id)
    return {
      own,
      ownHeld,
      ownAuthor: ownCard.author.name,
      shooterFires: t.fires(shooter).map(f => f.burn.amount),
      asked,
      askedAuthor: askedCard.author.name,
      none,
      luckCards: t.luckCards().length
    }
  }],
  ['an investigator Burn Luck card is public whatever the roller chat mode', async t => {
    const { shooter, target, pistol } = await t.range()
    const mode = game.settings.get('core', 'messageMode')
    const modes = Object.keys(CONFIG.ChatMessage.modes)
    try {
      // The Keeper rolls to the Gamemaster only; the player's investigator's card is public all the same, the NPC's card follows the Keeper's mode
      await game.settings.set('core', 'messageMode', 'gm')
      await t.dice('Keeper', [[10, 2], [10, 1], [10, 2], [10, 1]])
      await game.CoC7.requestBurnLuck({ actor: game.actors.get(shooter.id), weapon: pistol, amount: 1 })
      const investigator = await t.newMessage(m => m.flags.CoC7?.load?.callbackContext === 'burn-1-' + shooter.uuid)
      // Held for the player's Roll, which the Keeper can also press
      await t.clickCard('Keeper', investigator.id, 'button[data-action="rollCheckCard"]')
      await t.burnResult(shooter, investigator.id, 'success')
      await game.CoC7.requestBurnLuck({ actor: game.actors.get(target.id), weapon: pistol, amount: 1 })
      const npc = await t.newMessage(m => m.flags.CoC7?.load?.callbackContext === 'burn-1-' + target.uuid)
      await t.burnResult(target, npc.id, 'success')
      await t.rolled('Keeper')
      // Foundry shows every whispered roll as hidden; whether the player reads it is its content's visibility
      const seen = await t.asUser('Test Player 1', ids => ids.map(id => game.messages.get(id)?.isContentVisible ?? false), [investigator.id, npc.id])
      return { modes, investigatorWhisper: investigator.whisper.length, npcWhisper: npc.whisper.length, seen }
    } finally {
      await game.settings.set('core', 'messageMode', mode)
    }
  }],
  ['where the roller does not own the weapon, the Keeper client runs the result', async t => {
    const { shooter, target } = await t.range()
    // The NPC's own Flame Pistol, which the player does not own; the player rolls its own shooter's Luck with it as the callback, 82 against 50, a failure
    const npcPistol = await t.giveFromPack(game.actors.get(target.id), 'CoC7.hh-items', 'hhFlamePistol001')
    await t.recordScripts(npcPistol)
    await t.dice('Test Player 1', [[10, 8], [10, 2]])
    await t.asUser('Test Player 1', async ({ actorId, pistolUuid }) => {
      return game.CoC7.requestBurnLuck({ actor: game.actors.get(actorId), weapon: await fromUuid(pistolUuid), amount: 2 })
    }, { actorId: shooter.id, pistolUuid: npcPistol.uuid })
    const card = await t.newMessage(m => m.flags.CoC7?.load?.callbackContext === 'burn-2-' + shooter.uuid)
    // The player's own investigator's card waits for the player's Roll
    await t.clickCard('Test Player 1', card.id, 'button[data-action="rollCheckCard"]')
    const record = await t.burnResult(shooter, card.id, 'failure')
    await t.rolled('Test Player 1')
    return { author: card.author.name, record, fires: t.fires(shooter).map(f => f.burn.amount) }
  }],
  // CLAUDE.md: where a die decides something about a player's investigator, such as their Luck against Burn, the player rolls it with one button on the card, which the Keeper can also press (diary decision 2026-12-10: players roll their own investigator's dice) (diary decision 2026-12-10: Burn's Luck on a player's investigator held for the player's Roll)
  ['a hit on a player investigator holds its Luck for the player Roll, and a failure lights one fire', async t => {
    // The Keeper's cultist hits: 35, damage 4; no die is the Keeper's to draw for the investigator's Luck
    const { victim, luck } = await t.keepersHit()
    const held = {
      isStandby: luck.flags.CoC7.load.isStandby,
      whisper: luck.whisper.length,
      author: luck.author.name,
      rolls: luck.rolls.length,
      burnResults: game.actors.get(victim.id).getFlag('CoC7', 'burnResults') ?? null,
      fires: t.fires(victim).length,
      player: await t.controls('Test Player 1', luck.id, { roll: 'button[data-action="rollCheckCard"]' }),
      keeper: await t.controls('Keeper', luck.id, { roll: 'button[data-action="rollCheckCard"]' })
    }
    // The player presses Roll: 82 against Luck 50, a failure; the player's client cannot write the Keeper's card, so the Keeper's makes the player its author, the player's client saves the result, and the Keeper's, which owns the pistol, runs Burn
    await t.dice('Test Player 1', [[10, 8], [10, 2]])
    await t.clickCard('Test Player 1', luck.id, 'button[data-action="rollCheckCard"]')
    const record = await t.burnResult(victim, luck.id, 'failure')
    await t.rolled('Test Player 1')
    const saved = game.messages.get(luck.id)
    return {
      hp: game.actors.get(victim.id).system.attribs.hp.value,
      held,
      saved: { isStandby: saved.flags.CoC7.load.isStandby, rolls: t.rollsOf(saved.id), whisper: saved.whisper.length },
      record,
      luckId: luck.id,
      reports: { keeper: (await t.inPage('Keeper', () => globalThis.liveTestSeen ?? [])).filter(s => s.messageId === luck.id).length, player: (await t.inPage('Test Player 1', () => globalThis.liveTestSeen ?? [])).filter(s => s.messageId === luck.id).length },
      fires: t.fires(victim).map(f => f.burn)
    }
  }],
  ['a held Luck the player rolls as a success lights nothing', async t => {
    const { victim, luck } = await t.keepersHit()
    // 21 against Luck 50, a success
    await t.dice('Test Player 1', [[10, 2], [10, 1]])
    await t.clickCard('Test Player 1', luck.id, 'button[data-action="rollCheckCard"]')
    const record = await t.burnResult(victim, luck.id, 'success')
    await t.rolled('Test Player 1')
    return { record, rolls: t.rollsOf(luck.id), fires: t.fires(victim).length }
  }],
  ['Burn Luck rolls call the weapon scripts back with Burn context', async t => {
    // The range's pistol carries a script of its own that records each event it is called with, in the page it runs in
    const { shooter, target, pistol } = await t.range()
    await t.shoot({ page: 'Test Player 1', attacker: shooter, weapon: pistol, targets: [target], attackDice: [[10, 3], [10, 5], [10, 2]], damageDice: [[10, 4]], keeperDice: [[10, 2], [10, 1]] })
    const luck = await t.newMessage(m => m.flags.CoC7?.load?.key === 'lck')
    await t.burnResult(target, luck.id, 'success')
    await t.rolled('Keeper')
    // The hit is dealt and the NPC's Luck rolled by the Keeper's client, so the scripts run there
    await t.reported('Keeper', luck.id, 1)
    return { seen: globalThis.liveTestSeen, targetUuid: target.uuid, luckId: luck.id }
  }]
], { players: [PLAYER] })

test('a hit rolls the target Luck at once and a failure lights Burning', () => {
  const v = scenarioValue(results['a hit rolls the target Luck at once and a failure lights Burning'])
  // 12 HP - 4 damage
  assert.equal(v.hp, 8)
  assert.equal(v.luckCards, 1)
  // The NPC is the Keeper's, so the Keeper's client rolls; the roll is not held and opens no dialog
  assert.equal(v.author, 'claude')
  assert.equal(v.isStandby, false)
  assert.deepEqual(v.dialogs, [0, 0])
  assert.equal(v.callbackUuid, v.pistolUuid)
  // The least 1D10 rolls is 1
  assert.equal(v.callbackContext, 'burn-1-' + v.targetUuid)
  assert.deepEqual(v.fires, [{ id: v.fires[0]?.id, name: 'Burning', img: 'icons/svg/fire.svg', statuses: ['burning'], burn: { amount: 1, burns: 0, messageId: v.luckId, combatId: null, round: null } }])
  assert.deepEqual(v.burnResults, { [v.luckId]: { result: 'failure', amount: 1, coveredBy: null } })
})

test('each shot that hit rolls the target Luck', () => {
  const v = scenarioValue(results['each shot that hit rolls the target Luck'])
  // 12 HP - 4 - 4
  assert.equal(v.hp, 4)
  assert.deepEqual(v.contexts, ['burn-1-' + v.targetUuid, 'burn-1-' + v.targetUuid])
  assert.deepEqual(v.fires, [])
})

test('a hit whose damage armour took whole still rolls', () => {
  const v = scenarioValue(results['a hit whose damage armour took whole still rolls'])
  assert.equal(v.hp, 12)
  assert.deepEqual(v.fires, [1])
})

test('the first burn is the least the normal range damage rolls without the damage bonus', () => {
  const v = scenarioValue(results['the first burn is the least the normal range damage rolls without the damage bonus'])
  // 12 - (1 + 3 + 1)
  assert.equal(v.hp, 7)
  assert.equal(v.context, 'burn-4-' + v.targetUuid)
  assert.deepEqual(v.amounts, [4])
})

test('only the target own roll counts', () => {
  const v = scenarioValue(results['only the target own roll counts'])
  assert.equal(v.roller, 'Shooter')
  assert.equal(v.targetFires, 0)
  assert.equal(v.shooterFires, 0)
  assert.equal(v.targetResults, null)
  assert.equal(v.shooterResults, null)
})

test('any burning effect counts as burning, and a failure it covers never lights', () => {
  const v = scenarioValue(results['any burning effect counts as burning, and a failure it covers never lights'])
  // Covered by a fire no Burn card lit
  assert.deepEqual(v.record, { result: 'failure', amount: 3, coveredBy: null })
  assert.equal(v.whileBurning, 1)
  assert.equal(v.after, 0)
})

test('a failure turned into a success puts out the fire its card lit', () => {
  const v = scenarioValue(results['a failure turned into a success puts out the fire its card lit'])
  assert.deepEqual(v.lit, [v.luckId])
  assert.equal(v.again, 1)
  assert.deepEqual(v.record, { result: 'success', amount: 1, coveredBy: null })
  assert.equal(v.after, 0)
})

test('a fire put out by hand is never relit', () => {
  const v = scenarioValue(results['a fire put out by hand is never relit'])
  assert.equal(v.putOut, 0)
  assert.equal(v.after, 0)
})

test('a covered failure relights when its fire card turns to a success', () => {
  const v = scenarioValue(results['a covered failure relights when its fire card turns to a success'])
  assert.deepEqual(v.covered, {
    [v.a]: { result: 'failure', amount: 1, coveredBy: null },
    [v.b]: { result: 'failure', amount: 3, coveredBy: v.a },
    [v.c]: { result: 'failure', amount: 5, coveredBy: v.a }
  })
  assert.deepEqual(v.fires, [{ amount: 3, burns: 0, messageId: v.b, combatId: null, round: null }])
  assert.deepEqual(v.after, {
    [v.a]: { result: 'success', amount: 1, coveredBy: null },
    [v.b]: { result: 'failure', amount: 3, coveredBy: null },
    [v.c]: { result: 'failure', amount: 5, coveredBy: v.b }
  })
})

test('a failure recorded before a fire was put out by hand never relights', () => {
  const v = scenarioValue(results['a failure recorded before a fire was put out by hand never relights'])
  assert.equal(v.fires, 0)
})

test('two reports of one card arriving together light one fire', () => {
  const v = scenarioValue(results['two reports of one card arriving together light one fire'])
  assert.equal(v.fires, 1)
})

test('the burn deals at the start of the burning turn, armour ignored, doubling', () => {
  const v = scenarioValue(results['the burn deals at the start of the burning turn, armour ignored, doubling'])
  assert.equal(v.shooterTurn, 12)
  assert.equal(v.first, 10)
  assert.equal(v.second, 6)
  assert.deepEqual(v.burn, { amount: 2, burns: 2, messageId: null, combatId: v.combatId, round: 2 })
})

test('a turn burns at most once a round', () => {
  const v = scenarioValue(results['a turn burns at most once a round'])
  // Round 1 burned once, 12 - 2, through the step back and forward and the change of order
  assert.deepEqual(v.roundOne, { hp: 10, burns: 1 })
  assert.equal(v.stillFirst, true)
  // 12 - 2 in round 1 - 4 in round 2
  assert.equal(v.hp, 6)
  assert.equal(v.burns, 2)
})

test('a turn core skips on Next Round still burns', () => {
  const v = scenarioValue(results['a turn core skips on Next Round still burns'])
  assert.equal(v.round, 2)
  assert.equal(v.after, 10)
})

test('a fire put out burns no more, and an actor in no combat does not burn', () => {
  const v = scenarioValue(results['a fire put out burns no more, and an actor in no combat does not burn'])
  assert.equal(v.witnessed, 10)
  assert.equal(v.target, 12)
  assert.equal(v.bystander, 12)
})

test('setAlight lights an actor not already burning', () => {
  const v = scenarioValue(results['setAlight lights an actor not already burning'])
  assert.equal(v.first, true)
  assert.equal(v.second, false)
  assert.deepEqual(v.fires.map(f => f.burn), [{ amount: 3, burns: 0, messageId: null, combatId: null, round: null }])
})

test('requestBurnLuck rolls on the owner client, or asks the Keeper, and needs a weapon', () => {
  const v = scenarioValue(results['requestBurnLuck rolls on the owner client, or asks the Keeper, and needs a weapon'])
  assert.equal(v.own, true)
  assert.deepEqual(v.ownHeld, { isStandby: true, whisper: 0 })
  assert.equal(v.ownAuthor, 'Test Player 1')
  assert.deepEqual(v.shooterFires, [2])
  assert.equal(v.asked, true)
  assert.equal(v.askedAuthor, 'claude')
  assert.equal(v.none, false)
  assert.equal(v.luckCards, 2)
})

test('an investigator Burn Luck card is public whatever the roller chat mode', () => {
  const v = scenarioValue(results['an investigator Burn Luck card is public whatever the roller chat mode'])
  assert.ok(v.modes.includes('gm'), 'gm is a chat mode: ' + v.modes.join(', '))
  assert.equal(v.investigatorWhisper, 0)
  assert.ok(v.npcWhisper > 0)
  assert.deepEqual(v.seen, [true, false])
})

test('where the roller does not own the weapon, the Keeper client runs the result', () => {
  const v = scenarioValue(results['where the roller does not own the weapon, the Keeper client runs the result'])
  assert.equal(v.author, 'Test Player 1')
  assert.deepEqual(v.record, { result: 'failure', amount: 2, coveredBy: null })
  assert.deepEqual(v.fires, [2])
})

test('a hit on a player investigator holds its Luck for the player Roll, and a failure lights one fire', () => {
  const v = scenarioValue(results['a hit on a player investigator holds its Luck for the player Roll, and a failure lights one fire'])
  // 12 HP - 4 damage
  assert.equal(v.hp, 8)
  // Posted by the Keeper's client, public, unrolled, with nothing recorded or lit, and its Roll button shown to the player and the Keeper
  assert.deepEqual(v.held, { isStandby: true, whisper: 0, author: 'claude', rolls: 0, burnResults: null, fires: 0, player: { roll: 'open' }, keeper: { roll: 'open' } })
  // The tens die 80 and the units die 2: 82
  assert.deepEqual(v.saved, { isStandby: false, rolls: ['1dt+1d10=82'], whisper: 0 })
  assert.deepEqual(v.record, { result: 'failure', amount: 1, coveredBy: null })
  // The result reached the pistol's scripts once, on the Keeper's client, which owns it
  assert.deepEqual(v.reports, { keeper: 1, player: 0 })
  assert.deepEqual(v.fires, [{ amount: 1, burns: 0, messageId: v.luckId, combatId: null, round: null }])
})

test('a held Luck the player rolls as a success lights nothing', () => {
  const v = scenarioValue(results['a held Luck the player rolls as a success lights nothing'])
  assert.deepEqual(v.record, { result: 'success', amount: 1, coveredBy: null })
  assert.deepEqual(v.rolls, ['1dt+1d10=21'])
  assert.equal(v.fires, 0)
})

test('Burn Luck rolls call the weapon scripts back with Burn context', () => {
  const v = scenarioValue(results['Burn Luck rolls call the weapon scripts back with Burn context'])
  assert.deepEqual(v.seen, [
    { event: 'hit', callbackContext: null, messageId: null, isSuccess: null, damage: 4 },
    { event: 'check result', callbackContext: 'burn-1-' + v.targetUuid, messageId: v.luckId, isSuccess: true, damage: null }
  ])
})

test('a new combat burns from its first round, the doubling carried on', () => {
  const v = scenarioValue(results['a new combat burns from its first round, the doubling carried on'])
  // 12 - 2, then 10 - 4, the second of two burns
  assert.deepEqual([v.first, v.second, v.burns], [10, 6, 2])
})

test('a hit by a weapon without Burn rolls no Luck and lights nothing', () => {
  const v = scenarioValue(results['a hit by a weapon without Burn rolls no Luck and lights nothing'])
  assert.deepEqual(v, { drawn: 0, luckCards: 0, fires: 0 })
})
