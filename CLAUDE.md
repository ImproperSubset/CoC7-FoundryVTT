# CoC7-FoundryVTT, the ImproperSubset fork

This is the ImproperSubset fork of the CoC7 system for Foundry VTT. It carries
the fork's own commits on top of upstream's releases, and releases them under
its own versions and manifest. `CLAUDE.local.md`, untracked, holds what is
private to the operator's machines.

The fork exposes `game.CoC7.sanCheck`, the importer helpers on `game.CoC7` and
`game.CoC7.actorImporterType` for the operator's modules, which call them; each
merge of an upstream release keeps them. `game.CoC7.developLuck(message)` is one
of them: it applies `actor.developLuck()`'s gain to a rolled Luck check card's
d100, at most once per card, and returns whether it did. `game.CoC7.sanCheck`
rolls with the bonus or penalty dice it is given, though the Keeper Rulebook
applies none to a Sanity roll: they come only from the Keeper's own choice in
the group-check dialog, and applying the book's rule is the Keeper's call.

<!--
(diary decision 2026-11-16: a Luck improvement from a rolled Luck check card)
(diary decision 2026-12-07: sanCheck keeps the dice it is given)
-->

A weapon carries its own mechanics as world data, in Effect Macro scripts on its
effects; the attack flow gets no branch for any one weapon's mechanic. Once a
hit's damage is dealt, on the ranged attack card for each shot that hit or on
the damage card, the fork runs the "When called by external methods" script of
each of the weapon's enabled effects, with `this` holding `event: 'hit'`,
`attacker`, `target`, `weapon`, `damage` (as dealt, 0 where armour took it all)
and `isCritical`, then calls the hook `weaponHitCoC7` with the same object; the
damage card's apply-a-value action is not a hit. The card is saved as dealt
before the scripts run, and a script that throws stops neither the other scripts
nor the hook. An attack roll that fumbles does the same once per attack card,
once the card is saved, on the client that rolled it or added the die that made
it a fumble, with `event: 'fumble'`, `attacker` and `weapon`, then the hook
`weaponFumbleCoC7`: the melee attacker's roll, or any of a ranged card's shots;
a defender's roll is not an attack, a malfunction alone is not a fumble, and a
roll that is both is one. A CoC7 check link can carry `callbackUuid` and
`callbackContext`, plain text with no comma or colon; a weapon named as
`callbackUuid` passes each report of that check's result, the first and every
later update of its card, to the same scripts with `event: 'check result'`,
`actor`, `callbackContext`, `check`, `isSuccess`, `successLevel` and
`messageId`, on a client that owns the weapon, the Keeper's where the roller
does not; with no Keeper connected there no script runs, and the roller is told
a Keeper is missing, as for Burn. Without Effect Macro no script runs and the
hooks still fire; `static/system.json` recommends Effect Macro and does not
require it.

<!--
(diary decision 2026-12-06: on-hit behaviour through Effect Macro)
(diary decision 2026-12-06: a ranged hit announced for each shot that hit)
(diary decision 2026-12-06: the check's result through its callback)
(diary decision 2026-12-06: a weapon's fumble through Effect Macro)
(diary decision 2026-12-06: a melee fumble made by a die added after the roll)
(diary decision 2026-12-06: Effect Macro recommended, not required)
(diary decision 2026-12-07: a check callback with no Keeper to run it)
-->

The Burn weapon property is the system's own rule, as Impale's is, and needs no
script: a hit by a Burn weapon makes the target's Luck check, with no link to
click and no dialog, through a check whose callback is the weapon, rolled at
once for a target no player owns and, for one a player owns, held on its card
for a player's Roll button, which the Keeper can also press; a failure sets the
target alight with Foundry's `burning` status, and it burns at the start of each
of its turns. Its rules and how they are built are in
`.hh/docs/flame-pistol.md`. Burn's Luck rolls call the weapon back too, with a
context of Burn's own, so a weapon script acts only on a `callbackContext` it
made itself. Whether a target can burn is the Keeper's call, who removes Burning
from one that cannot. Two `game.CoC7` helpers give scripts the same fire:
`setAlight(actor, amount)` lights an actor not already burning, its first burn
`amount`, and returns whether it did;
`requestBurnLuck({ actor, weapon, amount })` makes the actor's Luck check for
Burn in the same way, with the weapon as its callback, and returns whether the
check was made or asked of the Keeper; with no weapon there is no check.

<!--
(diary decision 2026-12-06: Burn's Luck rolled at once)
(diary decision 2026-12-06: the Burn property built into the system)
(diary decision 2026-12-06: flammability left to the Keeper)
(diary decision 2026-12-10: Burn's Luck on a player's investigator held for
the player's Roll)
(diary decision 2026-12-11: Burn's Luck held by player ownership in the docs)
-->

The No ammunition weapon property, `noAmmo`, is the fork's own: a ranged attack
with such a weapon spends no round, counts each shot's full rounds, so a hit
deals its damage with none loaded, and is never out of ammunition; the world
setting "disregard ammo" shares that last part, for every weapon, and, on a card
firing multiple shots, counts each burst's full rounds, as upstream built it; a
single shot or a burst fired alone counts only the rounds loaded. Such a weapon
shows no round count and no reload button on the actor sheets' weapon rows, and
its own sheet hides the magazine field.

<!--
(diary decision 2026-12-07: a saved property, not a weapon effect)
(diary decision 2026-12-07: disregard ammo's bursts stated as built)
-->

A weapon's own Active Effects, enabled and with "apply to actor" unchecked,
apply to the weapon itself: an Add to `system.bonusDice` gives its attacks bonus
or penalty dice, and an Override of `system.attackCost.<key>`, `<key>` one of
the costs the spell cost picker lists, to a formula sets a cost each attack roll
spends before its d100: each ranged shot, a burst and a full-auto volley once
each, and the melee attacker's roll, never the defender's. A cost not spent
stops that shot and those after it. The weapon sheet has an Effects tab to add
one.

<!--
(diary decision 2026-11-23: a weapon's own Active Effects)
(diary decision 2026-12-05: weapon costs set by weapon effects)
-->

A skill's own Active Effects, with "apply to actor" unchecked, set a cost that
each roll of the skill spends, as a weapon's own effects set its attack costs:
an Override change of `system.skillCost.<key>`, `<key>` one of the costs the
spell cost picker lists, to a formula such as `1D6+4` for MP. A skill applies no
other change of its own effects, so an effect meant for the actor never writes
into the skill. The cost is spent, together with any talent's "Cost on Skill
Check", on every d100 rolled against the skill where a talent's is, and on no
weapon attack. A skill rolled by its CoC ID that the actor does not have spends
the cost of the skill that CoC ID finds in the world or the compendiums, the one
the roll adds or rolls at its base. An effect left with "apply to actor" ticked
sets no cost, so the Keeper unticks it; the skill sheet has an Effects tab to
add one.

<!--
(diary decision 2026-12-07: skill costs set by the skill's own effects)
(diary decision 2026-12-07: a skill rolled by CoC ID spends the cost of the
skill it finds)
-->

The talent adjustment "Needs No Automation", `noAutomation`, is the fork's own:
it has no settings and does nothing in play, and marks a talent whose rule the
system has nothing to automate, so the sheets' no-automation mark, which any
adjustment removes, does not show. It is an adjustment type rather than a field
on the talent, so a talent's saved data holds no field upstream lacks.

<!--
(diary decision 2026-12-09: no automation as an adjustment type)
-->

The talent adjustments "taking damage" and "taking Sanity loss" have an option
of the fork's own, "Per combat round", `config.perRound`, for a talent the rules
limit to one use a combat round, as Tough Guy's. With it on, while the actor is
a combatant in a started combat, the viewed combat first where it is in more
than one, each loss it takes is offered the talent in the dialog until the
talent is invoked; invoking it pays its Luck once and reduces that loss, and the
reduction its own setting gives that the loss does not use is kept on the actor,
in the flag `talentRound.<adjustment type>.<talent id>` with the combat's id and
round. A later loss that round first takes what is left, with no dialog and no
Luck, and a line on the damage card, the ranged card, the Sanity check card or
the message of a rolled value applied says how much; the talent is not offered
again that round, even with nothing left, and only what remains goes to the
dialog. A loss in another round or combat finds the record stale and offers the
talent afresh, so nothing is written when the round changes. Outside combat each
loss is offered the talent alone, as without the option. A loss is the
investigator's when its caller passes `taken: true` to `dealDamage`, as the
damage and ranged cards, a rolled value applied to hit points, Burn and a chase
obstacle do, and every Sanity loss through `loseSanity` is, the Sanity check
card's, a tome's and a rolled value applied to Sanity; a cost paid, a Sanity
cost passing `taken: false` to `loseSanity`, and an edit of the value on the
sheet or the token bar, which calls `setSan` alone, are dealt with as without
the option, leaving the budget alone. A loss before the talent was invoked is
never reduced. A Sanity loss is counted as the actor took it, after any talent
reduced it: the Sanity check card asks the INT roll for temporary insanity on
it, and `loseSan` records it against the loss's reason.

<!--
(diary decision 2026-12-09: Tough Guy's budget once per combat round)
(diary decision 2026-12-09: the per combat round budget's design)
(diary decision 2026-12-09: a Sanity loss counted as taken)
-->

Damage dealt follows the Keeper Rulebook's wound rules, pp. 119-120: under its
own rules damage equal to the target's maximum hit points is a Major Wound, and
only more than the maximum kills, though upstream kills at equal; under Pulp's
"Ignore Major Wounds", equal or more kills, as Pulp Cthulhu p. 66 says, and a
wound of half the maximum or more that takes a hero to zero sets Dying and
Unconscious, as its "Dying and Death" says. A target a Major Wound takes to zero
is asked no CON roll to stay conscious, and a target already Dead takes no
condition and no line from further damage. The damage card after Inflict pain,
each target's result on the ranged card, and the messages of the damage card's
apply-a-value action and of a rolled value applied to hit points carry a line,
after any talent budget line, naming the kind of wound, regular damage, Major
Wound or death, and the conditions the hit applied that the target did not
already hold: Major Wound and Prone, Unconscious, Dying, or Dead. Under the Pulp
rule the line names the conditions alone, and gets none where the hit applied
none. A cost paid in hit points follows the same rules and shows no line.

<!--
(diary decision 2026-12-09: damage equal to maximum hit points a Major Wound)
(diary decision 2026-12-09: the damage card's wound line)
(diary decision 2026-12-09: held conditions read as status effects too)
(diary decision 2026-12-09: a dead target's further damage applies nothing)
(diary decision 2026-12-09: a dying Pulp hero falls unconscious)
-->

A CON roll card's condition, Unconscious, or Dead for the sheet's check for
death, follows the card's result as it stands once the card is no longer a blind
roll: an open card's failure applies it once rolled, a blind card's only once
revealed, by its button or Foundry's chat menu, whatever the Keeper forced or
stepped while it was hidden; a GM-whispered card applies at once. A failure sets
the condition where the target does not hold it, and the card records on its
message what it set; a later success, as Luck makes one, removes only what the
card recorded, and a death roll's success first sets back the wound conditions
setting Dead cleared, while Dead still stops their CON roll. The card acts only
on a change of its result, so a condition the Keeper removes by hand stays
removed. A card with no record, one saved by an earlier release, acts on
nothing.

<!--
(diary decision 2026-12-09: the CON card's conditions follow its shown result)
(diary decision 2026-12-09: the death roll's success sets back what Dead cleared)
-->

Three of Pulp Cthulhu's Luck spends, pp. 60-61, are offered on the cards at the
moment of what they answer, each where its world setting is on and the hero is
an investigator with the Luck for it, as well as on the sheet's buttons: Avoid
Unconsciousness, its cost doubling with each spend, on the damage card or a
ranged card's damage result whose hit set Unconscious, and on a CON card whose
shown failure set it, removing that Unconscious, leaving Dying, and setting
Hanging On, below; It's Only a Scratch, 20 Luck, on the damage card or a damage
result that dealt damage, once for each, not where the hit set Dead or the hero
holds Dead, nor at its maximum hit points, healing 1D6 and, where that lifts the
hero above zero, removing Dying and the Unconscious the hit set; Avoid Certain
Death, all Luck and 30 at least, on the damage card or a damage result whose hit
set Dead, and on the death roll's CON card whose shown failure set it, healing
1D6+1 and removing Dead alone. A ranged card's result is one hit for them, its
parts' conditions taken together. A card records each spend, the Luck it cost
and the conditions it removed, shows a line for it, and offers no spend twice
nor one whose condition no longer stands; a spend on a CON card empties its
record, so a later success removes and sets back nothing, and a new failure
applies as any does. The buttons show to the Keeper and to the users who can
update the hero, a trusted viewer not among them. The whole spend, Luck, hit
points, conditions and the card's record, is made by one client that can update
the card: the clicking user's where it can, otherwise the Keeper's, sent there
by the system socket; with no Keeper connected nothing is spent, and the
clicking player is told a Keeper is missing.

<!--
(diary decision 2026-12-09: Pulp Luck spends offered on the cards)
(diary decision 2026-12-09: Hanging On to consciousness)
(diary decision 2026-12-09: It's Only a Scratch brings a hero back from zero)
(diary decision 2026-12-09: Avoid Certain Death removes Dead alone)
(diary decision 2026-12-09: It's Only a Scratch once per ranged damage result)
(diary decision 2026-12-09: It's Only a Scratch offered below maximum hit points)
(diary decision 2026-12-09: Pulp Luck spends shown to the hero's owners and
the Keeper)
(diary decision 2026-12-09: a Pulp Luck spend made by one client that can
update the card)
(diary decision 2026-12-09: a Pulp Luck spend on the CON card empties its record)
(diary decision 2026-12-09: a condition a Pulp Luck spend lifted is not
answered again)
-->

Hanging On, Pulp Cthulhu p. 61's hero paying Luck to stay conscious, is a status
the system adds to Foundry's list, `hangingOn`, an Active Effect with no
condition field, as Burning is. Every Avoid Unconsciousness spend on a card sets
it where the hero lacks it, and each spend keeps the hero conscious until the
start of their next turn. While the hero holds it and the setting is on, the
start of each of their turns in a started combat, once a combat round, posts a
public card offering the hero's owners and the Keeper the current cost, its
button one more Pulp Luck spend made as the cards' are, which doubles the cost.
An Avoid Unconsciousness spend on another card while that card is unpaid pays
it, and the card records that spend. The sheet's button pays that card while it
is unpaid, and otherwise spends and doubles the cost as upstream's does, setting
no Hanging On and removing no Unconscious, so a hero who let go is never offered
Hanging On again there; knockouts are answered on the cards. A card left unpaid
when the hero's turn passes lapses: the card says so, Hanging On goes and
Unconscious is set, with no card offering Avoid Unconsciousness on it. A turn
the Keeper skips, as by Next Round, lapses nothing at its end, its card lapsing
at the hero's next turn start instead, and a change of turn order lapses no one;
a hero without the Luck for the cost lapses at their turn's start, and a hero
holding Dead loses Hanging On there, with no card and no Unconscious. A hero who
takes up Hanging On during their own turn is first asked at their next. It's
Only a Scratch that lifts the hero above zero, on a card or ranged result whose
own Avoid Unconsciousness spend removed that hit's Unconscious, removes Hanging
On too; a Hanging On from any other spend stays. Losing Hanging On, by a lapse,
by that heal, by the Keeper's hand or by the end of a combat that had started,
which removes it from every combatant and sets no Unconscious, resets the cost
to 1, on the client that removed it. Outside combat, a combat never begun
included, nothing asks, and Hanging On stays until the Keeper removes it. The
turn events run on the active Keeper's client, as Burn's do: with no Keeper
connected no card is posted and nothing lapses. Hanging On shows on the token
and in the sheet's Effects, with nothing more on the sheet.

<!--
(diary decision 2026-12-09: Hanging On to consciousness)
(diary decision 2026-12-09: a payment and a lapse of a Hanging On card made one
at a time)
(diary decision 2026-12-09: a combat's end removes Hanging On)
(diary decision 2026-12-09: It's Only a Scratch ends the Hanging On of its own
hit)
(diary decision 2026-12-09: Hanging On shown as Burning is)
(diary decision 2026-12-09: a spend on another card pays the turn's card)
(diary decision 2026-12-09: the sheet's Avoid Unconsciousness button starts no
Hanging On)
(diary decision 2026-12-09: a dead hero lets go of Hanging On)
(diary decision 2026-12-09: a combat never begun leaves Hanging On)
(diary decision 2026-12-06: the turn-start burn in the Combat document)
-->

Sanity follows the Keeper Rulebook, pp. 154-158. Every Sanity loss goes through
the actor's `loseSanity`: the Sanity check card's, a tome's, a rolled value
applied to Sanity, and Sanity paid as a cost, a spell's included; an edit on the
sheet or the token bar is a correction and calls `setSan` alone, which sets no
status and counts nothing in the day's loss. On chat cards, a development
phase's Sanity award, and its 2D6 for a skill first reaching 90%, are
adjustments, not losses: they call `setSan` alone with its `adjust` option,
which counts nothing in the day's loss and offers no talent or Luck against a
decrease, so no award brings an INT roll or insanity. The daily limit is a fifth
of Sanity rounded up, so a loss below a fifth, as p. 156's "one-fifth (or more)"
has it, never reaches it. Before a loss, where nothing has been lost today and
the daily limit is below a fifth of current Sanity, the limit becomes that
fifth, so an investigator never rested is not made indefinitely insane by a
first loss; the fifth is otherwise the one a rest stores, of the Sanity at the
day's start. After the loss, on what the actor took after any talent: Sanity at
0 is permanent insanity; the day's loss reaching the limit sets Insanity
(`indefInsane`) and brings a bout; an investigator already insane goes into a
bout on any loss, 5 or more included, and is asked no INT roll, whose result
would change nothing (p. 158); and otherwise a loss of 5 or more asks the INT
roll. The Sanity check card runs these steps itself; any other loss that brings
one posts a card already past its loss for the investigator's player. An INT
success sets Insanity, which stands for temporary insanity too and which the
Keeper removes by hand, and its 1D10 hours are the player's to roll on the card.
The Bout of Madness status (`tempoInsane`) is set only when a bout begins: the
Keeper chooses real time or a summary, the player rolls its 1D10 rounds or hours
on the card, and an actor no player owns rolls both at once; a summary bout sets
no status. The player's roll of the bout's length is sent to the Keeper's
client, which rolls the bout table, a world document a player may not see,
enters the bout and saves the card with the roll; with no Keeper connected
nothing is rolled and the player is told a Keeper is missing. In a started
combat, at each of the investigator's turn starts, on the active Keeper's
client, the rounds left, read from the Bout effect's own duration, are whispered
to its owners and the Keeper, once a combat round, so a turn started again in
the same round says nothing a second time, and at 0, or when the combat ends,
the Bout of Madness is removed and its end whispered; outside combat the Keeper
ends the bout with the card's button. Insanity from a Mythos tome offers the
Cthulhu Mythos award, as a creature's does (p. 164), with no cap on the tome's
losses. Mythos Hardened stays the Keeper's tick, not set by the system when
Cthulhu Mythos rises above Sanity, because the change is permanent and the
Keeper approves it.

<!--
(diary decision 2026-12-10: one Sanity loss function)
(diary decision 2026-12-10: the daily limit set at the first loss)
(diary decision 2026-12-10: the daily fifth taken from the Sanity at the last
rest)
(diary decision 2026-12-10: one Insanity status for temporary and indefinite
insanity)
(diary decision 2026-12-10: the player rolls the bout's length and the hours of
temporary insanity)
(diary decision 2026-12-10: the bout counted down in combat)
(diary decision 2026-12-10: the bout's rounds told once a combat round)
(diary decision 2026-12-10: the bout table rolled on the Keeper's client)
(diary decision 2026-12-10: the daily limit a fifth rounded up)
(diary decision 2026-12-10: the Mythos award for a tome's insanity)
(diary decision 2026-12-10: Mythos Hardened left the Keeper's tick)
(diary decision 2026-12-11: an investigator already insane asked no INT roll)
(diary decision 2026-12-11: the development phase rolled on chat cards)
-->

Development, ticks and tomes follow the Keeper Rulebook too. A development roll
improves a skill only where it is higher than the skill or over 95 (p. 94), so a
roll of 95 improves no skill of 95 or more. A successful roll earns its skill's
tick unless it used a bonus die (p. 94) or Luck altered it (p. 99); a penalty
die stops no tick, the book naming only the bonus die, and a bonus die is one
the result keeps, so on a combined card another roll's bonus die stops none. A
tome is a Mythos reference only once a full study of it is completed (p. 175):
the reader's record of the tome counts its full studies, `fullStudies`, and the
tome sheet offers Reference, and `attemptReference` acts, only where it counts
one or more, so a further study under way, which sets the progress back, keeps
the tome a reference.

<!--
(diary decision 2026-12-11: development, ticks and tomes brought to the Keeper
Rulebook)
(diary decision 2026-12-11: a tick's bonus die read from the dice the result
keeps)
-->

The Game Rules setting "Development phase", `developmentPhase`, is the fork's
own: "Rolled on chat cards", the default, or "Rolled from the sheets", which
leaves upstream's phase as it is. With chat cards the Keeper's tools'
Development phase is a button, not upstream's switch, and the sheets read the
switch only where the phase is rolled from the sheets, so they show what they
show with it off: no Development tab, so no Development Phase button, clickable
ticked skill, Luck recovery button or Experience total, while ticks stay shown
and set by hand on the skills tab; the table recovers Luck with
`game.CoC7.developLuck`. The button opens a dialog listing each player user's
assigned character, `user.character`, once, with its ticked skills, an
investigator with none included, where the Keeper adds Sanity awards with a plus
button, each a reason and a dice formula whose sign raises or lowers Sanity; a
formula Foundry cannot roll is refused, and a constant is a fixed award.
Confirming posts a public message naming each award and its reason, reduces each
listed investigator's records of Sanity lost to a kind of monster as upstream's
phase does (p. 169), and whispers each one card, to its owners and the Keeper,
with a Roll button for each ticked skill and each award, which the Keeper and
the users who can update the investigator see. A skill's Roll is the development
roll above, its d100 alone, which clears its tick and posts its result to
everyone: a check card's title and roll block for the d100 against the skill,
with none of its buttons, so a development roll of 97 against 15 reads Fumble
there though it improves the skill; then the line saying whether the skill
improves. On a success that result carries a button, shown to those the card's
buttons are, that rolls the improvement: it raises the skill, as it stands then,
by the 1D10 and updates the same result, the line now giving the amount and the
1D10 following in Foundry's dice block. Where that takes the skill to 90% for
the first time, the same result then offers its 2D6 Sanity (p. 167), whose line
and dice it shows once rolled. An award's Roll changes Sanity by its total, a
fraction rounded down, as the Sanity paragraph says, and posts its line and its
dice in Foundry's dice block. Once a row's result is posted, the investigator's
card is whispered again to the same users below it, with the rows still to roll
alone, so they stay last in the chat, and only then is the old card removed, so
no unrolled award is lost where the client stops between the two; after the last
row no card is left. A phase begun while an earlier phase's card has rows left
leaves that card and whispers one of its own, so no unrolled award is lost. The
sheets' click on one ticked skill rolls the d100, the 1D10 and any 2D6 at once,
its message the card's result with all of them. Where Dice So Nice is active,
the improvement dice, which are the 1D10, the 2D6 and Luck recovery's gain, take
the colour of a client setting of their own, `dieImprovement`, beside those of
the bonus and penalty dice, as the client that makes the roll has it set, so a
roll the Keeper's client makes for a player shows everyone the Keeper's choice;
an award's dice are the player's usual ones. Each button rolls once, the roll,
its effect and the message's record made whole by one client that can update the
message: the pressing user's where it can, otherwise the Keeper's, sent there by
the system socket; with no Keeper connected nothing is rolled, and the player is
told a Keeper is missing.

<!--
(diary decision 2026-12-11: the development phase rolled on chat cards)
(diary decision 2026-12-11: a development award rounded down to whole points)
(diary decision 2026-12-11: a constant development award allowed)
(diary decision 2026-12-11: the development card's results shown as the standard
cards show theirs)
(diary decision 2026-12-11: the improvement dice in a colour of their own)
(diary decision 2026-12-11: the improvement rolled by its own button and the card
kept last)
(diary decision 2026-12-11: the new development card created before the old is
deleted)
-->

The talent adjustment "Disable Combat Pool Modifiers" has an option of the
fork's own, a list of skill CoC IDs separated by commas, `config.cocids`, for a
talent the rules limit to some weapons, as Rapid Fire's "no penalty die for
multiple handgun shots". A row with a list disables its modifier only where the
skill the shot rolls on the attacker, the weapon's main skill, or for a burst or
full auto its alternative skill where it names one, has a CoC ID one of its
entries matches, as "Cost on Skill Check" matches its CoC ID, `*` included, and
a weapon whose skill has no CoC ID matches no list; a row with an empty or
missing list counts for every weapon, as upstream's. The list is read on the
ranged attack card alone, wherever it gathers the attacker's talents, since
every modifier an attacker meets is a ranged one, and a talent whose only reason
to be listed on the card as the attacker's is such rows is listed only where one
of them applies to the weapon; a "Show on Combat If Attacker" row, or effects
naming the weapon or its skill, list it whatever its rows. The talent sheet
offers the list only for those modifiers and "One penalty die for multiple
shots", a defender's rows taking none, and the talent's summary names the listed
skills, by the actor's skill names where it has them and otherwise by CoC ID,
where the Keeper sees a list that matches nothing.

<!--
(diary decision 2026-12-09: Disable Combat Pool Modifiers limited by skill)
(diary decision 2026-12-09: the skill list matched against the skill the shot
rolls)
-->

The `hh-items` compendium, built from `compendiums/en-hh-items.yaml` and shipped
with the fork's release beside upstream's packs, holds the fork's example items.
Its Flame Pistol uses each of the weapon features above and is described in
`.hh/docs/flame-pistol.md`; its Psychometry, CoC ID `i.skill.psychometry`, is
the example of a skill's own cost, an effect spending 1D6+4 magic points on each
roll. The copies already in the operator's worlds are left as they are.

<!--
(diary decision 2026-12-06: an hh-items pack shipped with the fork's release)
(diary decision 2026-12-07: Psychometry as the hh-items example of a skill's
own cost)
-->

## Branches

- `hh-main` is the fork's one working branch: upstream's latest release with the
  fork's commits on top. Each new upstream release is merged into it, with the
  fork's own tests as the check, and a release's source is kept by its tag.

<!--
(diary decision 2026-11-14: upstream releases merged into hh-main)
-->

- The fork's `develop` and `master` are copies of upstream's that the fork never
  changes, so they fall behind upstream's own.
- A pull request to upstream targets `develop`, so a branch going into one
  carries only its own commits, rebased onto upstream's `develop`.
  `actor-importer-types` is such a candidate: the importer commits alone on the
  8.16 release.

<!--
(diary decision 2026-12-11: the fork's develop and master stated as copies
behind upstream)
(diary decision 2026-12-11: the importer candidate stated without a pending
rebase)
-->

- A pushed branch is never rewritten in place: rename it on GitHub, or push its
  tip as a new branch, then push the replacement under the old name.

Versions, releases and taking a new upstream release are in
`.hh/docs/releases.md`.

## Writing code

- The fork's own path-scoped rule `.claude/rules/coc7-foundryvtt-code.md`, the
  maintainer's style and where UI strings go, loads when a source file, template
  or language file is read or edited; read it before writing code.

<!--
(diary decision 2026-11-19: the fork's code style in a path-scoped rule)
-->

- The fork asks the Keeper and the players for no click the game does not need:
  what the system can work out or roll itself, it does, and a button or link
  stays only where someone has a real choice to make, such as whether to spend
  Luck. A new feature is designed to the fewest clicks, and an existing step
  that asks for a needless click is a fault to fix.

<!--
(diary decision 2026-12-06: no click the game does not need)
-->

- Players want to press the button and see the dice roll that decides their own
  investigator's fate: where a die decides something about a player's
  investigator, such as their Luck against Burn, the length of their bout of
  madness or of their temporary insanity, the player rolls it with one button on
  the card, which the Keeper can also press, and Dice So Nice shows it. The
  system rolls the Keeper's dice itself, such as those of an NPC, and asks for
  no other click the game does not need.

<!--
(diary decision 2026-12-10: players roll their own investigator's dice)
-->

- A number dice make on a chat card can be traced to its dice: its roll is
  carried on the message's `rolls`, in the update that carries its result, so
  Dice So Nice shows it, and the card shows the dice behind the number, in the
  way the next bullet gives for a new roll. The cards built before that bullet
  keep theirs: a number inside a line of text is its roll,
  `CoC7Utilities.rollAnchor`, core's inline result with the class
  `inline-dsn-hidden`, which opens to the dice on a click and which Dice So Nice
  does not throw a second time. `rollAnchor` is not used for a new roll's
  result. Two are left as they are: the ranged card's armour, a total inside its
  line of damage armour absorbed, and the bout of madness table's roll, which
  the Keeper's client makes on a table a player may not see.

<!--
(diary decision 2026-12-10: dice behind every result as core's inline result)
-->

- A new roll's result is shown in the system's standard blocks, and a card of
  the fork's own looks and behaves like the system's standard cards: a d100 in
  the check card's roll block, `roll-result.hbs`, other dice in Foundry's dice
  block, `roll.render()`, and a button that rolls begins with "Roll". A line of
  text beside a block gives the number as plain text. The blocks open to their
  dice on a click, and the fork's stylesheet marks them with core's die icon.

<!--
(diary decision 2026-12-11: the development card's results shown as the standard
cards show theirs)
-->

- The fork guards against a player's mistakes, not against a player who sets out
  to cheat: what a player can bring about only on purpose, such as by editing a
  chat card's data from the browser console, needs no defence.

<!--
(diary decision 2026-12-06: guarding against mistakes, not cheating)
-->

- Before every commit: `npx eslint --fix` on the changed files only (never the
  whole tree), then `git diff` to confirm only our lines changed and
  `.editorconfig` line endings and final newlines hold. `npm run eslint` and
  `npm test` run as commit checks, in `prek.toml`. cspell is not run: upstream's
  `cspell.json` sets up editors, and upstream runs it nowhere.

<!--
(diary decision 2026-12-05: cspell not run in the fork)
-->

## Tests

The tests are `test/**/*.js`: `node:test` files run by `npm test`, and the
helpers they share; and `test-live/`, the live tests, their helpers, their base
files and their export script. Everything else is mainline code.

<!--
(diary decision 2026-11-14: test file globs)
-->

The live tests run the rules that a player or the Keeper meets in ordinary play,
of the fork's features and of upstream's the operator has asked to have tested,
in real Foundry, on the test server, through a test player's page beside the
Keeper's, with the dice fixed; a case reached only through an unusual setup, an
error path, a display detail, a variant whose plain case is tested, or Foundry's
own behaviour stays with its unit test. A scenario that shows a game rule takes
the rule and its expected values from the rulebook, the Keeper Rulebook first
and Pulp Cthulhu for a Pulp rule, and names the book and page in a comment
beside it; a rule of the fork's own takes them from where this file, the
`.hh/docs/` files it names or the diary state it, and cites its diary decision;
a rule neither book states, or a book the code disagrees with, is a finding for
the operator. Such a rule added to this file or those docs gets its live test in
the round that adds it. `npm run test-live` runs them, as `.hh/docs/releases.md`
describes, before a release and in any round that changes a feature they cover,
never as a commit check, since they need a running server. How a live test file
is built is in the fork's own path-scoped rule
`.claude/rules/coc7-foundryvtt-live-tests.md`, which loads when a file under
`test-live/` is read or edited; read it before writing a live test.

<!--
(diary decision 2026-12-07: every rule of the fork's features tested live)
(diary decision 2026-12-07: live tests run before a release, not at each commit)
(diary decision 2026-12-07: the live tests' rules taken from the rulebooks)
(diary decision 2026-12-11: live test mechanics in a path-scoped rule)
(diary decision 2026-12-07: the live tests kept to rules met in ordinary play)
(diary decision 2026-12-09: upstream's rules the operator asks for tested live)
-->

## Glossary

Terms used only in this project; shared terms are in the `glossary` rule.

- **Upstream**: the Miskatonic-Investigative-Society CoC7 repository, the
  `upstream` remote, whose releases the fork merges.
- **`.hh.<build>` release**: a fork release, versioned as the CoC7 release it
  carries, then `hh` and a build number, such as `8.16.hh.8`.
