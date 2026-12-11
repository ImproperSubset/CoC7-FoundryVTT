// Live tests of the Sanity rules against the Keeper Rulebook, upstream's which the operator asked to have tested (diary decision 2026-12-09: upstream's rules the operator asks for tested live) and the fork's that bring them to the book (diary decision 2026-12-10: one Sanity loss function): the Sanity check card a creature's sheet calls for, its loss, the involuntary action, the INT roll, the bout of madness, counted down in combat, and the states of insanity, the record of Sanity lost to each kind of monster, the Mythos gained from insanity, a tome's loss and its Mythos award, a spell's Sanity cost, the Sanity a mastered skill gives, a correction typed on the sheet, and the optional Mythos Hardened
// Source: Keeper Rulebook v1.9, chapter 8, pp. 154-169, with p. 90's fumble range and p. 94's development roll; each scenario names its page. The printed page is the PDF's page less one
// Base numbers, from test-live/fixtures: each investigator is the scenario's own, from Live Shooter, owned by Test Player 1, INT 50 and, unless the scenario says, Sanity 45, Harvey's of p. 155; each creature is the scenario's own, from Live Target, given the Sanity loss and Type the scenario names, the Type the kind of monster its losses are recorded against. No investigator is rested before its first loss: the base actors' daily limit is 0, which the first loss raises to a fifth of the Sanity, 9 for 45 (diary decision 2026-12-10: the daily limit set at the first loss)
// Dice: [faces, face]; a d100 is a tens die, face n for n0 and 10 for 00, then a d10 for the units, 10 for 0
// Entered below the control: the Keeper targets the investigator's token before calling for its Sanity roll, which a person does on the canvas, which the pages do not draw (liveTest.target says how); an investigator's Cthulhu Mythos skill, a skill at 85 marked for development and a record of Sanity lost to deep ones are made with the investigator, as the sheet's edits and earlier play would leave them; the tome scenario's Language (Latin) skill and its tome, and the spell scenario's spell, are made on the investigator in the same way, as a Keeper's handout and the sheet's edits would leave them, the rule under test being the loss and not how the tome or spell came to the investigator; the combat scenarios' combat is made and started in page code, as Hanging On's live tests make theirs, the Keeper then moving and ending it by the tracker's controls
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runScenarios, scenarioValue } from './lib/scenarios.js'

const SCENARIOS = {
  failure: 'a failed Sanity roll, 83 against 45, asks an involuntary action and loses the roll right of the slash, 1D6 rolling 4',
  success: 'a successful Sanity roll, 30 against 45, asks no involuntary action and loses the number left of the slash, 1',
  fumble: 'a fumbled Sanity roll, 98 against 45, loses the most the roll right of the slash can give, 6 for 1D6, and a loss of 5 or more asks an INT roll',
  intSuccess: 'a successful INT roll after a loss of 6 is temporary insanity and a bout of madness, played out for 1D10 rounds',
  intFailure: 'a failed INT roll after a loss of 6 represses the memory, with no insanity and no status',
  summaryBout: 'a bout summarized after temporary insanity leaves the Insanity status and no Bout of Madness',
  temporaryUnderlying: 'temporary insanity outlasts its bout: a loss of 1 after the bout ends brings another bout',
  neverRested: 'an investigator never rested, 45 Sanity, loses 3 with no insanity, the day\'s limit a fifth of 45',
  correction: 'the Keeper typing an investigator\'s Sanity lower on its sheet, 42 to 35, is a correction: no loss counted in the day, and no insanity, though 7 more would reach the day\'s limit',
  fifthRoundedUp: 'an investigator of 47 Sanity loses 9, below a fifth, 9.4, and is not indefinitely insane',
  noLossInBout: 'an investigator in a bout of madness loses no Sanity to a failed Sanity roll',
  indefinite: 'losing a fifth of Sanity in one day, 3, 3 and 3 of 45, is indefinite insanity',
  restNewDay: 'a rest starts a new day: 3 and 3 of 45, a rest, then 3 more, is no indefinite insanity',
  underlying: 'an investigator in underlying indefinite insanity, after the bout, goes into another bout on a loss of 1',
  underlyingLargeLoss: 'an investigator in underlying indefinite insanity goes into another bout on a loss of 6, with no INT roll',
  permanent: 'Sanity reduced to 0 is permanent insanity',
  maximum: 'Sanity never rises above 99 less Cthulhu Mythos: with Cthulhu Mythos 10, 85 plus a 2D6 of 7 stops at 89',
  mastery: 'a skill raised to 90% or more in the development phase gives 2D6 Sanity, 7 on 45',
  awfulness: 'Harvey\'s deep ones: with 6 lost to deep ones he loses none to a failed roll, and after a development phase a failed roll loses 1',
  mythosGain: 'the first Mythos-related insanity adds 5 to Cthulhu Mythos and the next adds 1',
  tome: 'reading a Mythos tome is a single source of loss: a loss of 7 from it asks the INT roll, and the insanity offers the Cthulhu Mythos award',
  spellCost: 'a spell\'s Sanity cost of 5 is a single source of loss and asks the INT roll',
  boutCountdown: 'in a started combat a bout of 2 rounds is counted down at the investigator\'s turns, whispered, and ends by itself',
  boutCombatEnd: 'a bout ends with the combat it is counted in',
  hardened: 'with Mythos Hardened on, a hardened investigator\'s loss of 8 is halved to 4'
}

const results = await runScenarios([
  // p. 154: the number right of the slash is lost when the Sanity roll is failed; failing a Sanity roll always causes the investigator to lose self-control for a moment, for which the Keeper chooses an involuntary action; p. 155: Harvey, 45 Sanity, sees a ghoul, 0/1D6, rolls 83, a failure, and loses 4 of 1D6, 41 left; p. 155: a loss under 5 asks no INT roll
  [SCENARIOS.failure, async t => {
    const harvey = await t.investigator({ name: 'Harvey Failure' })
    const ghoul = await t.creature({ name: 'Crypt Ghoul', type: 'Ghoul', passed: '0', failed: '1D6' })
    const card = await t.sanCard(ghoul, harvey)
    await t.sanStep('Test Player 1', card.id, 'rollSanCheck', [[10, 8], [10, 3]])
    const rolled = await t.sanShown(card.id)
    await t.sanStep('Keeper', card.id, 'involuntaryActionPerformed')
    await t.sanStep('Test Player 1', card.id, 'roll-san-loss', [[6, 4]])
    await t.applySan(card.id, harvey)
    return { rolled, applied: await t.sanShown(card.id), sanity: t.sanity(harvey) }
  }],
  // p. 154: the number left of the slash is lost when the Sanity roll succeeds, and only a failure brings the involuntary action (upstream issue #1655 reads it the same); p. 155: Meet someone you know to be dead, 1/1D6+1
  [SCENARIOS.success, async t => {
    const harvey = await t.investigator({ name: 'Harvey Success' })
    const revenant = await t.creature({ name: 'Dead Friend', type: 'Revenant', passed: '1', failed: '1D6+1' })
    const card = await t.sanCard(revenant, harvey)
    await t.sanStep('Test Player 1', card.id, 'rollSanCheck', [[10, 3], [10, 10]])
    const rolled = await t.sanShown(card.id)
    await t.applySan(card.id, harvey)
    return { rolled, applied: await t.sanShown(card.id), sanity: t.sanity(harvey) }
  }],
  // p. 154: a fumbled Sanity roll loses the maximum Sanity points for that situation; p. 90, where the roll needed is below 50 a fumble is 96-100; p. 155: 5 or more lost from a single source asks an INT roll
  [SCENARIOS.fumble, async t => {
    const harvey = await t.investigator({ name: 'Harvey Fumble' })
    const ghoul = await t.creature({ name: 'Fumbled Ghoul', type: 'Ghoul', passed: '0', failed: '1D6' })
    const card = await t.sanCard(ghoul, harvey)
    await t.failSan(card.id, harvey, { sanDice: [[10, 9], [10, 8]] })
    return { applied: await t.sanShown(card.id), sanity: t.sanity(harvey) }
  }],
  // p. 155: 5 or more lost from a single source asks an INT roll; if it succeeds the investigator goes temporarily insane, which lasts 1D10 hours; p. 156: on becoming insane the investigator experiences a bout of madness; p. 157: played out in real time it lasts 1D10 combat rounds; p. 158: Harvey loses 6, makes his INT roll and becomes temporarily insane, beginning a bout of madness; Kratos's INT roll of 23; the hours rolled 7. Temporary insanity is the Insanity status until the Keeper removes it, and the Bout of Madness status begins with the bout (diary decision 2026-12-10: one Insanity status for temporary and indefinite insanity)
  [SCENARIOS.intSuccess, async t => {
    const harvey = await t.investigator({ name: 'Harvey Insane' })
    const ghoul = await t.creature({ name: 'Insane Ghoul', type: 'Ghoul', passed: '0', failed: '1D6' })
    const card = await t.sanCard(ghoul, harvey)
    await t.failSan(card.id, harvey, { sanDice: [[10, 8], [10, 3]], lossDice: [[6, 6]] })
    const applied = await t.sanShown(card.id)
    const atLoss = t.sanity(harvey)
    await t.sanStep('Test Player 1', card.id, 'roll-int-check', [[10, 2], [10, 3]])
    await t.waitConditions(harvey, ['indefInsane'])
    const hoursDue = await t.sanShown(card.id)
    await t.insaneHours(card.id, 7)
    const remembered = await t.sanShown(card.id)
    await t.sanStep('Keeper', card.id, 'enterBoutOfMadnessRealTime')
    const boutDue = await t.sanShown(card.id)
    const boutDueStatuses = t.sanity(harvey).statuses
    await t.sanStep('Test Player 1', card.id, 'roll-bout-duration', [[10, 4]])
    await t.waitFor(() => game.actors.get(harvey.id).system.conditions.tempoInsane.duration === 4)
    const bout = game.actors.get(harvey.id).system.conditions.tempoInsane
    const rolled = await t.sanShown(card.id)
    // The hours, a number that opens to its dice in the player's page; the bout's rounds show as one only once the bout is over (diary decision 2026-12-10: dice behind every result as core's inline result)
    const hours = await t.anchorDice('Test Player 1', card.id, 0)
    return { applied, atLoss, hoursDue, remembered, boutDue, boutDueStatuses, rolled, hours, bout: { realTime: bout.realTime, duration: bout.duration }, sanity: t.sanity(harvey) }
  }],
  // p. 155-156: if the INT roll is failed, the investigator has repressed the memory and does not become insane; a ghoul's loss of 6 of 45, and an INT roll of 83
  [SCENARIOS.intFailure, async t => {
    const harvey = await t.investigator({ name: 'Harvey Repressed' })
    const ghoul = await t.creature({ name: 'Forgotten Ghoul', type: 'Ghoul', passed: '0', failed: '1D6' })
    const card = await t.sanCard(ghoul, harvey)
    await t.failSan(card.id, harvey, { sanDice: [[10, 8], [10, 3]], lossDice: [[6, 6]] })
    await t.sanStep('Test Player 1', card.id, 'roll-int-check', [[10, 8], [10, 3]])
    return { repressed: await t.sanShown(card.id), sanity: t.sanity(harvey) }
  }],
  // p. 157: a bout summarized by the Keeper is over when it is told, its 1D10 hours passed off-screen, rolled 4; the temporary insanity, of 1D10 hours rolled 7, stays as the Insanity status (diary decision 2026-12-10: one Insanity status for temporary and indefinite insanity), and a summary sets no Bout of Madness (diary decision 2026-12-10: one Sanity loss function)
  [SCENARIOS.summaryBout, async t => {
    const harvey = await t.investigator({ name: 'Harvey Summary' })
    const ghoul = await t.creature({ name: 'Summary Ghoul', type: 'Ghoul', passed: '0', failed: '1D6' })
    const card = await t.temporarilyInsane(ghoul, harvey)
    await t.bout(card.id, 'Summary', 4)
    await t.waitConditions(harvey, ['indefInsane'])
    return { summarized: await t.sanShown(card.id), sanity: t.sanity(harvey) }
  }],
  // p. 158: while in underlying insanity, after the bout of madness, any further loss of Sanity points, even a single point, results in another bout of madness; underlying insanity follows temporary insanity as it does indefinite, pp. 155-156: a ghoul's loss of 6 of 45, an INT roll of 23 and 7 hours, a bout of 3 rounds played out and ended by the Keeper, then a revenant's 1 on a successful roll
  [SCENARIOS.temporaryUnderlying, async t => {
    const harvey = await t.investigator({ name: 'Harvey Temporary' })
    const ghoul = await t.creature({ name: 'Temporary Ghoul', type: 'Ghoul', passed: '0', failed: '1D6' })
    const revenant = await t.creature({ name: 'Temporary Revenant', type: 'Revenant', passed: '1', failed: '1D6+1', row: 4 })
    const first = await t.temporarilyInsane(ghoul, harvey)
    await t.bout(first.id, 'RealTime', 3)
    await t.endBout(first.id, harvey)
    const afterBout = t.sanity(harvey)
    // The bout over, its card shows the hours and the rounds each as a number that opens to its dice (diary decision 2026-12-10: dice behind every result as core's inline result)
    const anchors = [await t.anchorDice('Test Player 1', first.id, 0), await t.anchorDice('Test Player 1', first.id, 1)]
    const second = await t.sanCard(revenant, harvey)
    await t.sanStep('Test Player 1', second.id, 'rollSanCheck', [[10, 3], [10, 10]])
    await t.applySan(second.id, harvey)
    return { afterBout, anchors, second: await t.sanShown(second.id), sanity: t.sanity(harvey) }
  }],
  // p. 156: a fifth of current Sanity lost in one game day is indefinite insanity; an investigator never rested has lost nothing today, and 3 of 45 is under its fifth, 9: a ghast's 3 on a successful roll (diary decision 2026-12-10: the daily limit set at the first loss)
  [SCENARIOS.neverRested, async t => {
    const harvey = await t.investigator({ name: 'Harvey Unrested' })
    const before = t.sanity(harvey)
    const ghast = await t.creature({ name: 'First Ghast', type: 'Ghast', passed: '3', failed: '1D10' })
    const card = await t.sanCard(ghast, harvey)
    await t.sanStep('Test Player 1', card.id, 'rollSanCheck', [[10, 1], [10, 5]])
    await t.applySan(card.id, harvey)
    return { before, applied: await t.sanShown(card.id), sanity: t.sanity(harvey) }
  }],
  // The fork's own rule, CLAUDE.md's Sanity paragraph: an edit of the value on the sheet is a correction, which calls setSan alone, sets no status and counts nothing in the day's loss (diary decision 2026-12-10: one Sanity loss function), setSan counting in the day's loss only what loseSanity passes it, by the diary's review fixes for pull request #51. A ghast's 3 on a successful roll first, as in the scenario before, leaves 42, 3 lost today and the limit 9; the Keeper then types 35, 7 lower, which counted as a loss would make the day's loss 10, past the limit
  [SCENARIOS.correction, async t => {
    const harvey = await t.investigator({ name: 'Harvey Corrected' })
    const ghast = await t.creature({ name: 'Corrected Ghast', type: 'Ghast', passed: '3', failed: '1D10' })
    const card = await t.sanCard(ghast, harvey)
    await t.sanStep('Test Player 1', card.id, 'rollSanCheck', [[10, 1], [10, 5]])
    await t.applySan(card.id, harvey)
    const before = t.sanity(harvey)
    // The Keeper types 35 in the sheet's Sanity box and leaves it, which saves it
    const box = await globalThis.liveTest.showSheet(harvey.uuid) + ' input[name="system.attribs.san.value"]'
    await t.fill('Keeper', box, '35')
    await t.press('Keeper', box, 'Tab')
    await t.waitFor(() => game.actors.get(harvey.id).system.attribs.san.value !== before.san)
    return { before, sanity: t.sanity(harvey) }
  }],
  // p. 156: one-fifth (or more) of current Sanity lost in one game day is indefinite insanity; a fifth of 47 is 9.4, so a loss of 9 is below it: a gug's 9 on a successful roll, which, 5 or more, asks the INT roll (p. 155) (diary decision 2026-12-10: the daily limit a fifth rounded up)
  [SCENARIOS.fifthRoundedUp, async t => {
    const harvey = await t.investigator({ name: 'Harvey Fifth', san: 47 })
    const gug = await t.creature({ name: 'Fifth Gug', type: 'Gug', passed: '9', failed: '1D10' })
    const card = await t.sanCard(gug, harvey)
    await t.sanStep('Test Player 1', card.id, 'rollSanCheck', [[10, 1], [10, 5]])
    await t.applySan(card.id, harvey)
    return { applied: await t.sanShown(card.id), sanity: t.sanity(harvey) }
  }],
  // p. 156: the investigator cannot lose further Sanity points while experiencing a bout of madness; the bout begun as in the scenario before, then a deep one, 0/1D6, and a failed roll
  [SCENARIOS.noLossInBout, async t => {
    const harvey = await t.investigator({ name: 'Harvey Immune' })
    const ghoul = await t.creature({ name: 'Mad Ghoul', type: 'Ghoul', passed: '0', failed: '1D6' })
    const first = await t.temporarilyInsane(ghoul, harvey)
    await t.bout(first.id, 'RealTime', 4)
    await t.waitFor(() => game.actors.get(harvey.id).system.conditions.tempoInsane.duration === 4)
    const deepOne = await t.creature({ name: 'Bout Deep One', type: 'Deep One', passed: '0', failed: '1D6', row: 4 })
    const second = await t.sanCard(deepOne, harvey)
    await t.failSan(second.id, harvey, { sanDice: [[10, 8], [10, 3]] })
    return { second: await t.sanShown(second.id), sanity: t.sanity(harvey) }
  }],
  // p. 156: on losing a fifth or more of current Sanity points in one game day, the investigator becomes indefinitely insane: of 45, 3 and 3 are under a fifth and 3 more makes it; the losses are numbers left of the slash, lost on successful rolls, so no INT roll and no involuntary action comes between. A fifth of the Sanity at the day's start, before the loss and after it agree at each loss: 3 is under 9, 9 and 8.4; 6 under 9, 8.4 and 7.8; 9 reaches 9, 7.8 and 7.2
  [SCENARIOS.indefinite, async t => {
    const harvey = await t.investigator({ name: 'Harvey Indefinite' })
    const ghast = await t.creature({ name: 'Day Ghast', type: 'Ghast', passed: '3', failed: '1D10' })
    const ghoul = await t.creature({ name: 'Day Ghoul', type: 'Ghoul', passed: '3', failed: '1D6', row: 4 })
    const shown = []
    for (const creature of [ghast, ghast, ghoul]) {
      const card = await t.sanCard(creature, harvey)
      await t.sanStep('Test Player 1', card.id, 'rollSanCheck', [[10, 1], [10, 5]])
      await t.applySan(card.id, harvey)
      shown.push(await t.sanShown(card.id))
      shown.at(-1).statuses = t.sanity(harvey).statuses
    }
    return { shown, sanity: t.sanity(harvey) }
  }],
  // p. 156: a game day usually lasts until the investigator can rest and recover their wits: 3 and 3 of 45, a rest, then 3 of 39, under a fifth of it before the loss and after, 7.8 and 7.2
  [SCENARIOS.restNewDay, async t => {
    const harvey = await t.investigator({ name: 'Harvey Rested' })
    const ghast = await t.creature({ name: 'Night Ghast', type: 'Ghast', passed: '3', failed: '1D10' })
    const ghoul = await t.creature({ name: 'Morning Ghoul', type: 'Ghoul', passed: '3', failed: '1D6', row: 4 })
    for (const creature of [ghast, ghast, 'rest', ghoul]) {
      if (creature === 'rest') {
        await t.rest([harvey])
        continue
      }
      const card = await t.sanCard(creature, harvey)
      await t.sanStep('Test Player 1', card.id, 'rollSanCheck', [[10, 1], [10, 5]])
      await t.applySan(card.id, harvey)
    }
    const last = t.newMessages(m => m.flags.CoC7?.load?.as === 'CoC7SanCheckCard').sort((a, b) => a.timestamp - b.timestamp).at(-1)
    return { last: await t.sanShown(last.id), sanity: t.sanity(harvey) }
  }],
  // p. 158: while in underlying insanity, after the bout of madness, any further loss of Sanity points, even a single point, results in another bout of madness; the insanity is indefinite, p. 156, from a dimensional shambler, 0/1D10, rolling 9 of 45; the bout played out in real time and ended by the Keeper, a rest, then a ghoul's loss of 1
  [SCENARIOS.underlying, async t => {
    const harvey = await t.investigator({ name: 'Harvey Underlying' })
    const shambler = await t.creature({ name: 'Shambler', type: 'Dimensional Shambler', passed: '0', failed: '1D10' })
    const ghoul = await t.creature({ name: 'Later Ghoul', type: 'Ghoul', passed: '0', failed: '1D6', row: 4 })
    const first = await t.sanCard(shambler, harvey)
    await t.failSan(first.id, harvey, { sanDice: [[10, 8], [10, 3]], lossDice: [[10, 9]] })
    const insane = await t.sanShown(first.id)
    await t.bout(first.id, 'RealTime', 3)
    await t.endBout(first.id, harvey)
    const afterBout = t.sanity(harvey)
    await t.rest([harvey])
    const second = await t.sanCard(ghoul, harvey)
    await t.failSan(second.id, harvey, { sanDice: [[10, 8], [10, 3]], lossDice: [[6, 1]] })
    return { insane, afterBout, second: await t.sanShown(second.id), sanity: t.sanity(harvey) }
  }],
  // p. 158: while in underlying insanity any further loss of Sanity points results in another bout of madness, so a loss of 5 or more asks no INT roll, whose result would change nothing (diary decision 2026-12-11: an investigator already insane asked no INT roll); the insanity is indefinite, p. 156, from a dimensional shambler, 0/1D10, rolling 9 of 45; the bout played out and ended, a rest, whose fifth of 36 is 8, then a ghoul's loss of 6, below it
  [SCENARIOS.underlyingLargeLoss, async t => {
    const harvey = await t.investigator({ name: 'Harvey Underlying Six' })
    const shambler = await t.creature({ name: 'Six Shambler', type: 'Dimensional Shambler', passed: '0', failed: '1D10' })
    const ghoul = await t.creature({ name: 'Six Ghoul', type: 'Ghoul', passed: '0', failed: '1D6', row: 4 })
    const first = await t.sanCard(shambler, harvey)
    await t.failSan(first.id, harvey, { sanDice: [[10, 8], [10, 3]], lossDice: [[10, 9]] })
    await t.bout(first.id, 'RealTime', 3)
    await t.endBout(first.id, harvey)
    await t.rest([harvey])
    const second = await t.sanCard(ghoul, harvey)
    await t.failSan(second.id, harvey, { sanDice: [[10, 8], [10, 3]], lossDice: [[6, 6]] })
    return { second: await t.sanShown(second.id), sanity: t.sanity(harvey) }
  }],
  // p. 156: when Sanity points are reduced to zero the investigator is permanently and incurably insane; an investigator of 3 Sanity fails a ghoul's roll and loses 5 of 1D6
  [SCENARIOS.permanent, async t => {
    const harvey = await t.investigator({ name: 'Harvey Lost', san: 3 })
    const ghoul = await t.creature({ name: 'Last Ghoul', type: 'Ghoul', passed: '0', failed: '1D6' })
    const card = await t.sanCard(ghoul, harvey)
    await t.failSan(card.id, harvey, { sanDice: [[10, 8], [10, 3]], lossDice: [[6, 5]] })
    return { applied: await t.sanShown(card.id), sanity: t.sanity(harvey) }
  }],
  // p. 155: maximum Sanity points equal 99 minus Cthulhu Mythos; p. 169: current Sanity points can never increase above maximum Sanity; the gain is p. 167's, as in the next scenario, rolled 96 for a skill at 85, 7 of 1D10 and 3 and 4 of 2D6
  [SCENARIOS.maximum, async t => {
    const harvey = await t.investigator({ name: 'Harvey Maximum', san: 85, cthulhuMythos: 10 })
    const before = t.sanity(harvey)
    await t.skill(harvey, { name: 'Library Use', value: 85, developement: true })
    await t.developmentPhase(harvey, [[10, 9], [10, 6], [10, 7], [6, 3], [6, 4]])
    return { before, sanity: t.sanity(harvey) }
  }],
  // p. 167: award 2D6 Sanity points when a character increases a skill to 90%; p. 94, a skill improves where the development roll is over it, by 1D10; Library Use at 85, rolled 96, raised 7 to 92, gives 3 and 4 of 2D6
  [SCENARIOS.mastery, async t => {
    const harvey = await t.investigator({ name: 'Harvey Master' })
    const skill = await t.skill(harvey, { name: 'Library Use', value: 85, developement: true })
    await t.developmentPhase(harvey, [[10, 9], [10, 6], [10, 7], [6, 3], [6, 4]])
    return { skill: game.actors.get(harvey.id).items.get(skill.id).system.value, sanity: t.sanity(harvey) }
  }],
  // p. 169, Getting Used to the Awfulness: Harvey has lost 6 to deep ones, 0/1D6, and cannot lose more through seeing deep ones at present; with his next experience rolls the limit is reduced by 1 to 5, and if he then meets a deep one and fails his roll he loses 1. The 6 is recorded on him as earlier play leaves it; the second loss is no more than the 1 left, so nothing is rolled for it
  [SCENARIOS.awfulness, async t => {
    const harvey = await t.investigator({ name: 'Harvey Accustomed', system: { sanityLossEvents: [{ type: 'Deep One', totalLoss: 6, immunity: false }] } })
    const deepOne = await t.creature({ name: 'Familiar Deep One', type: 'Deep One', passed: '0', failed: '1D6' })
    const first = await t.sanCard(deepOne, harvey)
    await t.failSan(first.id, harvey, { sanDice: [[10, 8], [10, 3]] })
    const immune = { card: await t.sanShown(first.id), sanity: t.sanity(harvey) }
    await t.developmentPhase(harvey, [])
    const developed = t.sanity(harvey)
    const second = await t.sanCard(deepOne, harvey)
    await t.failSan(second.id, harvey, { sanDice: [[10, 8], [10, 3]] })
    return { immune, developed, second: await t.sanShown(second.id), sanity: t.sanity(harvey) }
  }],
  // pp. 163-164: each time an investigator reels from Mythos-induced trauma, such as seeing a Mythos monster; p. 164: the first instance of Mythos-related insanity always adds 5 points to Cthulhu Mythos, further episodes each add 1; Harvey's 3 rises to 8 at his first, as p. 164's nightgaunt, and his maximum Sanity to 91. The first insanity is a loss of 6 of 45 and an INT roll of 23, temporary insanity of 7 hours; its bout played out and ended, and a rest, before the second, a loss of 5 in underlying insanity, which p. 158 makes a bout with no INT roll and no hours (diary decision 2026-12-11: an investigator already insane asked no INT roll)
  [SCENARIOS.mythosGain, async t => {
    const harvey = await t.investigator({ name: 'Harvey Mythos', cthulhuMythos: 3 })
    const nightgaunt = await t.creature({ name: 'Nightgaunt', type: 'Nightgaunt', passed: '0', failed: '1D6' })
    const deepOne = await t.creature({ name: 'Mythos Deep One', type: 'Deep One', passed: '0', failed: '1D6', row: 4 })
    const mythos = () => game.actors.get(harvey.id).cthulhuMythosSkill.system.value
    const first = await t.temporarilyInsane(nightgaunt, harvey)
    await t.sanStep('Keeper', first.id, 'cthulhuMythosAwarded')
    await t.waitFor(() => mythos() === 8)
    const afterFirst = { mythos: mythos(), sanity: t.sanity(harvey) }
    await t.bout(first.id, 'RealTime', 2)
    await t.endBout(first.id, harvey)
    await t.rest([harvey])
    const second = await t.sanCard(deepOne, harvey)
    await t.failSan(second.id, harvey, { sanDice: [[10, 8], [10, 3]], lossDice: [[6, 5]] })
    const secondShown = await t.sanShown(second.id)
    await t.sanStep('Keeper', second.id, 'cthulhuMythosAwarded')
    await t.waitFor(() => mythos() === 9)
    return { afterFirst, second: secondShown, mythos: mythos(), sanity: t.sanity(harvey) }
  }],
  // p. 155: 5 or more lost from a single source of Sanity loss, such as a Sanity roll or reading a tome, asks an INT roll; the player reads the tome with Language (Latin) 60, rolling 20, and its loss of 1D10 rolls 7; the INT roll of 23 and 7 hours. p. 164: insanity from a Mythos tome is Mythos-related, which offers the Cthulhu Mythos award (diary decision 2026-12-10: the Mythos award for a tome's insanity)
  [SCENARIOS.tome, async t => {
    const harvey = await t.investigator({ name: 'Harvey Reader' })
    await t.skill(harvey, { name: 'Language (Latin)', value: 60, system: { skillName: 'Latin', specialization: 'Language', properties: { special: true } } })
    const [tome] = await game.actors.get(harvey.id).createEmbeddedDocuments('Item', [{ name: 'Cultes des Goules', type: 'book', system: { language: 'Language (Latin)', sanityLoss: '1D10', type: { mythos: true } } }])
    const card = await t.readTome(harvey, tome, [[10, 2], [10, 10]])
    await t.sanStep('Test Player 1', card.id, 'roll-san-loss', [[10, 7]])
    await t.applySan(card.id, harvey)
    const applied = await t.sanShown(card.id)
    await t.sanStep('Test Player 1', card.id, 'roll-int-check', [[10, 2], [10, 3]])
    await t.insaneHours(card.id, 7)
    return { applied, insane: await t.sanShown(card.id), sanity: t.sanity(harvey) }
  }],
  // p. 155: the INT roll follows 5 or more lost from a single source; Chapter 9, Casting Spells: casting a Mythos spell costs Sanity, a source like any other. Test Player 1 casts a spell of 5 Sanity from its sheet (diary decision 2026-12-10: one Sanity loss function)
  [SCENARIOS.spellCost, async t => {
    const harvey = await t.investigator({ name: 'Harvey Caster' })
    const [spell] = await game.actors.get(harvey.id).createEmbeddedDocuments('Item', [{ name: 'Wither Bloom', type: 'spell', system: { costList: [{ type: 'casterCost', if: '', config: { modify: 'san', value: '5' } }] } }])
    const before = new Set(game.messages.map(m => m.id))
    await t.clickSheet('Test Player 1', spell, 'button[data-action="castSpell"]:not([data-property])')
    await t.waitFor(() => game.messages.find(m => !before.has(m.id) && m.flavor === 'Wither Bloom'))
    await t.inPage('Test Player 1', () => globalThis.liveTest.closeSheets())
    const cards = game.messages.filter(m => !before.has(m.id) && m.flags.CoC7?.load?.as === 'CoC7SanCheckCard')
    return { cards: await Promise.all(cards.map(card => t.sanShown(card.id))), sanity: t.sanity(harvey) }
  }],
  // p. 157: a bout played out in real time lasts 1D10 combat rounds, rolled 2; the fork counts it down at each of the investigator's turn starts in a started combat, whispering the rounds left to its owners and the Keeper, and ends it at 0 (diary decision 2026-12-10: the bout counted down in combat). A ghoul's loss of 6 of 45 and an INT roll of 23 and 7 hours, the bout begun on the ghoul's turn, the first of round 1
  [SCENARIOS.boutCountdown, async t => {
    const { harvey, card, combat, whispers } = await t.boutCombat('Harvey Counted')
    await t.bout(card.id, 'RealTime', 2)
    await t.waitConditions(harvey, ['indefInsane', 'tempoInsane'])
    const turns = []
    // Harvey's turns of rounds 1, 2 and 3, each after the ghoul's
    for (const round of [1, 2, 3]) {
      await t.nextTurn(combat)
      await t.waitFor(() => whispers().length === round)
      turns.push({ round: combat.round, combatant: combat.combatant.actorId === harvey.id ? 'Harvey' : 'other', whisper: whispers().at(-1), ...t.conditionsOf(harvey) })
      if (round < 3) {
        await t.nextTurn(combat)
      }
    }
    await t.waitConditions(harvey, ['indefInsane'])
    return { turns, sanity: t.sanity(harvey) }
  }],
  // The bout counted in a combat ends with it, its rounds left being moments (diary decision 2026-12-10: the bout counted down in combat): the same bout, of 1D10 rolled 5, and the Keeper's End Combat at Harvey's first turn
  [SCENARIOS.boutCombatEnd, async t => {
    const { harvey, card, combat, whispers } = await t.boutCombat('Harvey Ended')
    await t.bout(card.id, 'RealTime', 5)
    await t.waitConditions(harvey, ['indefInsane', 'tempoInsane'])
    await t.nextTurn(combat)
    await t.waitFor(() => whispers().length === 1)
    await t.endCombat(combat)
    await t.waitFor(() => whispers().length === 2)
    await t.waitConditions(harvey, ['indefInsane'])
    return { whispers: whispers(), sanity: t.sanity(harvey) }
  }],
  // p. 169, the optional Mythos Hardened: once Cthulhu Mythos rises above Sanity all Sanity loss is halved; Cthulhu Mythos 40 over Sanity 30, the rule on in the Game Rules, the Keeper ticks the investigator's Mythos Hardened; a ghoul of 0/1D10 rolling 8 takes 4
  [SCENARIOS.hardened, async t => {
    await t.gameRule('allowMythosHardened', true)
    const harvey = await t.investigator({ name: 'Harvey Hardened', san: 30, cthulhuMythos: 40 })
    await t.clickSheet('Keeper', harvey, 'a[data-group="primary"][data-tab="keeper"]')
    await t.clickSheet('Keeper', harvey, '[data-action="toggle-flag"][data-toggle-flag="mythosHardened"]')
    await t.waitFor(() => game.actors.get(harvey.id).system.flags.mythosHardened)
    await globalThis.liveTest.closeSheets()
    const ghoul = await t.creature({ name: 'Old Ghoul', type: 'Ghoul', passed: '0', failed: '1D10' })
    const card = await t.sanCard(ghoul, harvey)
    await t.failSan(card.id, harvey, { sanDice: [[10, 8], [10, 3]], lossDice: [[10, 8]] })
    return { applied: await t.sanShown(card.id), sanity: t.sanity(harvey) }
  }]
], { players: ['Test Player 1'] })

const BOUT = 'You experience a bout of madness'
const SELF_CONTROL = 'You lost self-control for a moment.'
const BOUT_CONTROLS = ['enterBoutOfMadnessRealTime', 'enterBoutOfMadnessSummary']
const MYTHOS_CONTROLS = ['cthulhuMythosAwarded', 'noMythosGained']
const KEEPER_AND_OWNER = ['Test Player 1', 'claude']

/**
 * Asserts a Sanity check card whose loss in underlying insanity brought a bout of madness, offering the Keeper its controls and no INT roll, p. 158
 * @param {object} card the card as the Keeper's page shows it
 * @param {integer} loss the loss the card shows
 */
function assertBoutOnLoss (card, loss) {
  assert.equal(card.load.sanLossFinal, loss)
  assert.equal(card.load.hasInsanity, true)
  assert.ok(card.tags.includes(BOUT))
  assert.ok(BOUT_CONTROLS.every(action => card.actions.includes(action)))
  assert.ok(!card.actions.includes('roll-int-check'))
}

test(SCENARIOS.failure, () => {
  const v = scenarioValue(results[SCENARIOS.failure])
  // The Keeper is asked for the involuntary action, and the card then says self-control was lost
  assert.ok(v.rolled.actions.includes('involuntaryActionPerformed'))
  assert.ok(v.applied.tags.includes(SELF_CONTROL))
  assert.equal(v.applied.load.rolledSanLoss, 4)
  // 45 - 4
  assert.equal(v.sanity.san, 41)
  assert.ok(!v.applied.actions.includes('roll-int-check'))
  assert.equal(v.applied.load.hasInsanity, false)
  assert.deepEqual(v.sanity.statuses, [])
})

test(SCENARIOS.success, () => {
  const v = scenarioValue(results[SCENARIOS.success])
  assert.ok(!v.rolled.actions.includes('involuntaryActionPerformed'))
  assert.ok(!v.applied.tags.includes(SELF_CONTROL))
  assert.equal(v.applied.load.sanLossFinal, 1)
  // 45 - 1
  assert.equal(v.sanity.san, 44)
})

test(SCENARIOS.fumble, () => {
  const v = scenarioValue(results[SCENARIOS.fumble])
  // The most of 1D6, with no loss die drawn
  assert.equal(v.applied.load.rolledSanLoss, 6)
  // 45 - 6
  assert.equal(v.sanity.san, 39)
  assert.ok(v.applied.actions.includes('roll-int-check'))
})

test(SCENARIOS.intSuccess, () => {
  const v = scenarioValue(results[SCENARIOS.intSuccess])
  assert.ok(v.applied.actions.includes('roll-int-check'))
  // No status before the INT roll
  assert.deepEqual(v.atLoss.statuses, [])
  // The hours are the player's to roll, with a button (diary decision 2026-12-10: players roll their own investigator's dice)
  assert.ok(v.hoursDue.actions.includes('roll-insane-hours'))
  assert.equal(v.hoursDue.load.insaneHours, 0)
  assert.equal(v.remembered.load.temporaryInsane, true)
  assert.equal(v.remembered.load.memoryRepressed, false)
  // 1D10 hours, rolled 7, a roll carried on the card for Dice So Nice
  assert.equal(v.remembered.load.insaneHours, 7)
  assert.ok(v.remembered.rolls.includes('1d10=7'))
  assert.ok(!v.remembered.actions.includes('roll-insane-hours'))
  assert.ok(v.remembered.tags.includes('You become temporarily insane for 7 hour(s).'))
  assert.ok(v.remembered.tags.includes(BOUT))
  assert.ok(BOUT_CONTROLS.every(action => v.remembered.actions.includes(action)))
  // The Keeper's choice of a real-time bout leaves its length to the player, and no Bout of Madness yet
  assert.ok(v.boutDue.actions.includes('roll-bout-duration'))
  assert.ok(BOUT_CONTROLS.every(action => !v.boutDue.actions.includes(action)))
  assert.deepEqual(v.boutDueStatuses, ['indefInsane'])
  // 1D10 rounds, rolled 4
  assert.ok(v.rolled.rolls.includes('1d10=4'))
  assert.ok(!v.rolled.actions.includes('roll-bout-duration'))
  assert.deepEqual(v.bout, { realTime: true, duration: 4 })
  // Insanity from the INT roll, the Bout of Madness from the bout
  assert.deepEqual(v.sanity.statuses, ['indefInsane', 'tempoInsane'])
  assert.equal(v.sanity.san, 39)
  // The hours' 7 opens to its die (diary decision 2026-12-10: dice behind every result as core's inline result)
  assert.deepEqual(v.hours, { shown: '7', formula: ['1d10'], faces: ['7'] })
})

test(SCENARIOS.intFailure, () => {
  const v = scenarioValue(results[SCENARIOS.intFailure])
  assert.equal(v.repressed.load.memoryRepressed, true)
  assert.equal(v.repressed.load.temporaryInsane, false)
  assert.equal(v.repressed.load.hasInsanity, false)
  assert.ok(!v.repressed.tags.includes(BOUT))
  assert.ok(BOUT_CONTROLS.every(action => !v.repressed.actions.includes(action)))
  // Not insane: no status, so nothing makes the investigator immune to the next loss
  assert.deepEqual(v.sanity.statuses, [])
  assert.equal(v.sanity.san, 39)
})

test(SCENARIOS.summaryBout, () => {
  const v = scenarioValue(results[SCENARIOS.summaryBout])
  // 1D10 hours of bout, rolled 4, over when told
  assert.equal(v.summarized.load.boutDuration, 4)
  assert.equal(v.summarized.load.cardOpen, false)
  assert.deepEqual(v.sanity.statuses, ['indefInsane'])
  assert.equal(v.sanity.san, 39)
})

test(SCENARIOS.temporaryUnderlying, () => {
  const v = scenarioValue(results[SCENARIOS.temporaryUnderlying])
  // The bout over, the temporary insanity stays
  assert.deepEqual(v.afterBout.statuses, ['indefInsane'])
  // The hours' 7, then the bout's 3 rounds, each opening to its die (diary decision 2026-12-10: dice behind every result as core's inline result)
  assert.deepEqual(v.anchors, [{ shown: '7', formula: ['1d10'], faces: ['7'] }, { shown: '3', formula: ['1d10'], faces: ['3'] }])
  assertBoutOnLoss(v.second, 1)
  // 45 - 6 - 1
  assert.equal(v.sanity.san, 38)
})

test(SCENARIOS.neverRested, () => {
  const v = scenarioValue(results[SCENARIOS.neverRested])
  assert.equal(v.before.dailyLimit, 0)
  // A fifth of 45
  assert.equal(v.sanity.dailyLimit, 9)
  assert.equal(v.sanity.dailyLoss, 3)
  assert.equal(v.applied.load.hasInsanity, false)
  assert.equal(v.applied.load.indefinitelyInsane, false)
  assert.deepEqual(v.sanity.statuses, [])
  // 45 - 3
  assert.equal(v.sanity.san, 42)
})

test(SCENARIOS.correction, () => {
  const v = scenarioValue(results[SCENARIOS.correction])
  // 45 - 3, with 3 lost today against a fifth of 45
  assert.deepEqual([v.before.san, v.before.dailyLoss, v.before.dailyLimit], [42, 3, 9])
  assert.equal(v.sanity.san, 35)
  assert.equal(v.sanity.dailyLoss, 3)
  assert.equal(v.sanity.dailyLimit, 9)
  assert.deepEqual(v.sanity.statuses, [])
})

test(SCENARIOS.fifthRoundedUp, () => {
  const v = scenarioValue(results[SCENARIOS.fifthRoundedUp])
  // A fifth of 47, rounded up
  assert.equal(v.sanity.dailyLimit, 10)
  assert.equal(v.sanity.dailyLoss, 9)
  assert.equal(v.applied.load.indefinitelyInsane, false)
  assert.ok(v.applied.actions.includes('roll-int-check'))
  assert.deepEqual(v.sanity.statuses, [])
  // 47 - 9
  assert.equal(v.sanity.san, 38)
})

test(SCENARIOS.noLossInBout, () => {
  const v = scenarioValue(results[SCENARIOS.noLossInBout])
  assert.equal(v.second.load.immuneAlreadyInBout, true)
  assert.equal(v.second.load.sanLossFinal, 0)
  // Still 39, the first loss's 45 - 6
  assert.equal(v.sanity.san, 39)
})

test(SCENARIOS.indefinite, () => {
  const v = scenarioValue(results[SCENARIOS.indefinite])
  for (const shown of v.shown.slice(0, 2)) {
    assert.equal(shown.load.hasInsanity, false)
    assert.deepEqual(shown.statuses, [])
  }
  const last = v.shown[2]
  assert.equal(last.load.indefinitelyInsane, true)
  assert.ok(last.tags.includes(BOUT))
  assert.ok(BOUT_CONTROLS.every(action => last.actions.includes(action)))
  assert.deepEqual(last.statuses, ['indefInsane'])
  // 45 - 9
  assert.equal(v.sanity.san, 36)
})

test(SCENARIOS.restNewDay, () => {
  const v = scenarioValue(results[SCENARIOS.restNewDay])
  assert.equal(v.last.load.hasInsanity, false)
  assert.equal(v.last.load.indefinitelyInsane, false)
  assert.deepEqual(v.sanity.statuses, [])
  // 45 - 9, the day's loss 3 since the rest
  assert.equal(v.sanity.san, 36)
  assert.equal(v.sanity.dailyLoss, 3)
})

test(SCENARIOS.underlying, () => {
  const v = scenarioValue(results[SCENARIOS.underlying])
  assert.equal(v.insane.load.indefinitelyInsane, true)
  // The bout over, the underlying insanity stays
  assert.deepEqual(v.afterBout.statuses, ['indefInsane'])
  assertBoutOnLoss(v.second, 1)
  // 45 - 9 - 1
  assert.equal(v.sanity.san, 35)
})

test(SCENARIOS.underlyingLargeLoss, () => {
  const v = scenarioValue(results[SCENARIOS.underlyingLargeLoss])
  assertBoutOnLoss(v.second, 6)
  // 45 - 9 - 6
  assert.equal(v.sanity.san, 30)
  // 6 is below the day's limit of 8, so the insanity stays the underlying one
  assert.equal(v.second.load.indefinitelyInsane, false)
})

test(SCENARIOS.permanent, () => {
  const v = scenarioValue(results[SCENARIOS.permanent])
  assert.equal(v.sanity.san, 0)
  assert.equal(v.applied.load.permanentlyInsane, true)
})

test(SCENARIOS.maximum, () => {
  const v = scenarioValue(results[SCENARIOS.maximum])
  // 99 - 10
  assert.equal(v.before.max, 89)
  // 85 + 7 is 92, above 89
  assert.equal(v.sanity.san, 89)
})

test(SCENARIOS.mastery, () => {
  const v = scenarioValue(results[SCENARIOS.mastery])
  // 85 + 7
  assert.equal(v.skill, 92)
  // 45 + 3 + 4
  assert.equal(v.sanity.san, 52)
})

test(SCENARIOS.awfulness, () => {
  const v = scenarioValue(results[SCENARIOS.awfulness])
  assert.equal(v.immune.card.load.sanLossFinal, 0)
  assert.equal(v.immune.sanity.san, 45)
  assert.deepEqual(v.developed.events, [{ type: 'Deep One', totalLoss: 5 }])
  assert.equal(v.second.load.sanLossFinal, 1)
  assert.equal(v.sanity.san, 44)
})

test(SCENARIOS.mythosGain, () => {
  const v = scenarioValue(results[SCENARIOS.mythosGain])
  // 3 + 5, and 99 - 8
  assert.equal(v.afterFirst.mythos, 8)
  assert.equal(v.afterFirst.sanity.max, 91)
  // The second, in underlying insanity, a bout with no INT roll, still offering the award
  assertBoutOnLoss(v.second, 5)
  assert.ok(MYTHOS_CONTROLS.every(action => v.second.actions.includes(action)))
  // 8 + 1, and 99 - 9
  assert.equal(v.mythos, 9)
  assert.equal(v.sanity.max, 90)
})

test(SCENARIOS.tome, () => {
  const v = scenarioValue(results[SCENARIOS.tome])
  assert.equal(v.applied.load.rolledSanLoss, 7)
  assert.ok(v.applied.actions.includes('roll-int-check'))
  assert.equal(v.insane.load.temporaryInsane, true)
  assert.ok(MYTHOS_CONTROLS.every(action => v.insane.actions.includes(action)))
  // 45 - 7
  assert.equal(v.sanity.san, 38)
})

test(SCENARIOS.spellCost, () => {
  const v = scenarioValue(results[SCENARIOS.spellCost])
  // 45 - 5
  assert.equal(v.sanity.san, 40)
  // One card, posted at the INT roll, the loss already taken
  assert.equal(v.cards.length, 1)
  assert.equal(v.cards[0].load.sanLossFinal, 5)
  assert.ok(v.cards[0].actions.includes('roll-int-check'))
  assert.deepEqual(v.sanity.statuses, [])
})

test(SCENARIOS.boutCountdown, () => {
  const v = scenarioValue(results[SCENARIOS.boutCountdown])
  // 2 rounds: rounds 1 and 2 in the bout, over at Harvey's turn of round 3
  assert.deepEqual(v.turns.map(turn => [turn.round, turn.combatant, turn.whisper]), [
    [1, 'Harvey', { content: 'Bout of madness: 2 round(s) left.', to: KEEPER_AND_OWNER }],
    [2, 'Harvey', { content: 'Bout of madness: 1 round(s) left.', to: KEEPER_AND_OWNER }],
    [3, 'Harvey', { content: 'The bout of madness is over.', to: KEEPER_AND_OWNER }]
  ])
  for (const turn of v.turns.slice(0, 2)) {
    assert.deepEqual(turn.statuses, ['indefInsane', 'tempoInsane'])
  }
  assert.deepEqual(v.sanity.statuses, ['indefInsane'])
})

test(SCENARIOS.boutCombatEnd, () => {
  const v = scenarioValue(results[SCENARIOS.boutCombatEnd])
  assert.deepEqual(v.whispers, [
    { content: 'Bout of madness: 5 round(s) left.', to: KEEPER_AND_OWNER },
    { content: 'The bout of madness is over.', to: KEEPER_AND_OWNER }
  ])
  assert.deepEqual(v.sanity.statuses, ['indefInsane'])
})

test(SCENARIOS.hardened, () => {
  const v = scenarioValue(results[SCENARIOS.hardened])
  assert.equal(v.applied.load.rolledSanLoss, 8)
  assert.equal(v.applied.load.sanLossFinal, 4)
  // 30 - 4
  assert.equal(v.sanity.san, 26)
})
