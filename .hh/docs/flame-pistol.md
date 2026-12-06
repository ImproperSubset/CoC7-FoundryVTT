# The Flame Pistol

The Flame Pistol is world data, not fork code: a CoC7 weapon whose two effects
carry Effect Macro scripts, through the hit and the check callback that
`CLAUDE.md` describes. `flame-pistol.json` beside this file is the item's
export, both scripts included; it is imported into an Item compendium or the
Items directory of a world with Effect Macro active. A change to the rules below
is made in that file's scripts and in the world copies, together.

The weapon is 1D6+3, ranged. Its effect "Flame Pistol: sets targets alight",
enabled and not applied to the actor, holds the on-hit script under "When called
by external methods". Its effect "Burning", switched off, holds the burn under
"When the combatant starts its turn", and is the template the on-hit script
copies onto a target.

## The rules the scripts carry

- **A hit asks for Luck.** Each hit, one for each shot that hit, whispers the
  target's owners a Luck check link that carries the weapon as its callback and
  the target's uuid as its context (diary decision 2026-12-06: a ranged hit
  announced for each shot that hit).
- **Only the target's own roll counts.** A result from a roll made for any other
  actor than the one the context names does nothing (diary decision 2026-12-06:
  the check's result through its callback).
- **A failure lights Burning.** A failed Luck roll copies Burning onto the
  target, switched on, with Foundry's `burning` status. A target already burning
  gets no second copy (diary decision 2026-12-06: the check's result through its
  callback).
- **The burn's amount.** The first burn is the least the weapon's damage formula
  can roll, 4 for 1D6+3, worked out once when Burning is copied and kept in the
  copy's flags; each later burn doubles the one before (diary decision
  2026-12-06: the burn's damage).
- **When it burns.** At the start of the burning character's turn, armour
  ignored, at most once a round, so a turn stepped back and forward burns no
  second time; a character in no combat does not burn (diary decision
  2026-12-06: the burn's damage).
- **Putting it out.** The fire burns until someone removes Burning (diary
  decision 2026-12-06: the burn's damage).
- **The latest result counts.** CoC7 reports a Luck card's result again each
  time the card changes. Each card's result is recorded on the target by its
  message id: the same result reported again does nothing, and a failure turned
  into a success puts out the fire that card lit (diary decision 2026-12-06: the
  check's result through its callback).
- **A fire put out by hand is never relit.** Since the same result reported
  again does nothing, a card still at failure does not light again a fire
  someone removed (diary decision 2026-12-06: the check's result through its
  callback).
- **Another card's standing failure relights.** Where a success puts out the
  fire its own card lit, another card recorded as a failure on that target
  lights its own Burning, a fresh one at the first burn's amount (diary decision
  2026-12-06: a success that puts out its fire lights another failed card's).
- **No Keeper, no fire.** Where the roller does not own the weapon, the Keeper's
  client runs the result; with no Keeper connected the fire is not lit (diary
  decision 2026-12-06: the check's result through its callback).
