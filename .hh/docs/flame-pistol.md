# Burn and the Flame Pistol

## The Burn rule

The system's own rule for a weapon with the Burn property, in
`coc7/apps/burn.js` and `coc7/models/combat/document-class.js`; no weapon needs
a script for it (diary decision 2026-12-06: the Burn property built into the
system).

- **A hit rolls the target's Luck.** Each hit by a Burn weapon, one for each
  shot that hit, makes the target's Luck check, with no link to click and no
  roll dialog, the check carrying the weapon as its callback and Burn's context,
  `burn-<amount>-<target uuid>` (diary decision 2026-12-06: Burn's Luck rolled
  at once) (diary decision 2026-12-06: a ranged hit announced for each shot that
  hit) (diary decision 2026-12-06: the burn's amount carried in the check's
  context). The Luck of a target no player owns is rolled at once, with no card
  held for the Keeper to release. A target a player owns has its card held for a
  player's Roll button, which the Keeper can also press, whatever the world
  setting on held rolls and whichever client makes the card, and Burn waits for
  that roll (diary decision 2026-12-10: Burn's Luck on a player's investigator
  held for the player's Roll) (diary decision 2026-12-11: Burn's Luck held by
  player ownership in the docs). The check is made on the client that dealt the
  hit where its user owns the target, and otherwise on the Keeper's, so a
  player's shot at the Keeper's NPC has the Keeper's client roll the NPC's Luck;
  with no Keeper connected there is no check. The card of a target a player owns
  is public whatever the roller's chat mode, so the player sees their own
  investigator's roll though the Keeper's client makes it; any other target's
  card takes the roller's chat mode (diary decision 2026-12-06: an
  investigator's Burn Luck card public). The `burn` prefix keeps a weapon script
  that matches a bare uuid, such as the world Flame Pistols', from acting on
  Burn's result. A hit whose damage armour took whole still rolls.
- **The burn's amount.** The first burn is the least the weapon's normal range
  damage formula can roll, its damage bonus left out: 1 for 1D10, 4 for 1D6+3.
  It is worked out at the hit and carried in the roll's context; each later burn
  doubles the one before (diary decision 2026-12-06: the burn's damage) (diary
  decision 2026-12-06: the first burn from the normal range damage).
- **Only the target's own roll counts.** A result from a roll made for any other
  actor than the one the context names does nothing (diary decision 2026-12-06:
  the check's result through its callback).
- **A failure lights Burning.** A failed Luck roll gives the target an effect
  with Foundry's `burning` status, named and drawn as that status, its amount
  and the card that lit it in its `CoC7.burn` flags. A target already holding
  any enabled effect with the `burning` status, Burn's or another's, such as a
  world script's, gets no second fire (diary decision 2026-12-06: the check's
  result through its callback) (diary decision 2026-12-06: any burning effect
  counts as burning).
- **When it burns.** At the start of the burning character's turn, armour
  ignored, at most once a round: the combat and round of the last burn are kept
  in the effect's flags, so a turn stepped back and forward, or started again by
  a change of order, burns no second time, and a turn core skips, as on Next
  Round, still burns. It runs on the active Gamemaster's client, where core runs
  a turn's start; a character in no combat does not burn, and with no Gamemaster
  connected nothing burns (diary decision 2026-12-06: the burn's damage) (diary
  decision 2026-12-06: the turn-start burn in the Combat document).
- **Putting it out.** The fire burns until someone removes Burning (diary
  decision 2026-12-06: the burn's damage).
- **The latest result counts.** CoC7 reports a Luck card's result again each
  time the card changes. Each card's result is recorded on the target by its
  message id, in its `CoC7.burnResults` flag: the same result reported again
  does nothing, and a failure turned into a success puts out the fire that card
  lit (diary decision 2026-12-06: the check's result through its callback). An
  actor's reports are handled one at a time, in the order they came, so two
  reports of one card arriving together light one fire (diary decision
  2026-12-06: an actor's Luck results handled one at a time).
- **A fire put out by hand is never relit.** Since the same result reported
  again does nothing, a card still at failure does not light again a fire
  someone removed (diary decision 2026-12-06: the check's result through its
  callback).
- **A covered failure relights.** A failure that finds the target already
  burning lights nothing, and is recorded as covered by the card whose fire it
  found. Where a success puts out the fire its own card lit, one failure that
  fire covered lights its own Burning, at its own roll's amount, and the fire's
  other covered failures pass to the new fire. A failure recorded before a fire
  was put out by hand, or one covered by a fire no Burn card lit, never relights
  (diary decision 2026-12-06: a success that puts out its fire lights another
  failed card's) (diary decision 2026-12-06: only a failure the fire covered
  relights).
- **No Keeper, no fire.** Where the roller does not own the weapon, the Keeper's
  client runs the result; with no Keeper connected the fire is not lit (diary
  decision 2026-12-06: the check's result through its callback).

## The Flame Pistol

The `hh-items` pack's Flame Pistol, `compendiums/en-hh-items.yaml`, is the
worked example of the fork's weapon features, made to The Two-Headed Serpent's
numbers: Firearms (Handgun), 1D10, range 15, 1 shot a round up to 3, Impale and
Burn set. It sets No ammunition too, with no magazine and no rounds, so a shot
spends no round and magic points are its only limit (diary decision 2026-12-07:
the pack's Flame Pistol needs no ammunition). Its description is in the fork's
own words, since the fork is public. Its own effects, enabled and not applied to
the actor:

- **Human wielder**: one penalty die on its attacks, through an Add of -1 to
  `system.bonusDice`; the Keeper switches it off for a serpent person or a
  hybrid (diary decision 2026-11-23: a weapon's own Active Effects).
- **Draws on magic points**: 1 magic point a shot, through an Override of
  `system.attackCost.mp` (diary decision 2026-12-05: weapon costs set by weapon
  effects).
- **Flame Pistol: explodes on a fumble**: an Effect Macro "When called by
  external methods" script that, on `event: 'fumble'`, rolls 2D10 to chat, deals
  it to the wielder, armour ignored, then asks for the wielder's Luck for Burn
  through `game.CoC7.requestBurnLuck` at 2, the least 2D10 can roll, held for
  the player's Roll where a player owns the wielder (diary decision 2026-12-06:
  a weapon's fumble through Effect Macro) (diary decision 2026-12-10: Burn's
  Luck on a player's investigator held for the player's Roll).

Its fire is the system's Burn; only the explosion needs Effect Macro. The Flame
Pistols already in the operator's worlds keep their own on-hit script, which
asks for a second Luck roll beside Burn's and checks only its own flag, so where
Burn lights a target first, that script can add a second fire.
