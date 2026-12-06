# Plan

- **Flame Pistol sets a hit target on fire**: after a Flame Pistol hits, the
  target's owner is whispered a Luck roll to click, and on a failure the target
  gets Foundry's Burning status, which burns at the start of the character's
  turn until someone removes it. Two generic fork changes carry it. First, where
  a hit's damage is dealt (the ranged attack card's deal-damage step, and the
  damage card's, which serves melee and opposed attacks), for each enabled
  effect on the weapon holding an Effect Macro script under "When called by
  external methods", the fork calls
  `effectmacro.utils.callMacro(effect, "never", context)` with the event `hit`,
  the attacker, target, weapon, damage dealt and whether the hit was critical,
  doing nothing where Effect Macro is not installed, and announces the hit as a
  Foundry hook. Second, CoC7's clickable check link can carry a check callback,
  as books and chases already use, and a weapon accepts the results, passing
  each to the same script with the event `check result`. A card updated by a
  Luck spend or a push reports again, so the script acts on the latest result.
  The fire itself is world data: the Flame Pistol, kept in a compendium, carries
  the on-hit script and a switched-off Burning effect with an Effect Macro "When
  the combatant starts its turn" script, which the on-hit script copies onto the
  target. Effect Macro must be installed on each instance that uses it. First
  checks: that Effect Macro's editor shows on an effect owned by a weapon, that
  a weapon taken from a compendium keeps its effects' scripts, and that a
  switched-off effect on a weapon runs no turn-start script. Checked live on the
  local runtime, once Effect Macro is in its loadout and fvtt can run a script
  as a Gamemaster and a test player together (foundry-dev issue 11): the script
  creates an attacker holding the compendium Flame Pistol and a target owned by
  the test player with Luck 0, starts a combat, fires and deals the damage; the
  test player picks the target in CoC7's picker and rolls the Luck request; the
  script then checks that Burning is on the target, that at the target's turn
  start it loses the weapon's minimum damage with armour ignored, twice that at
  its next turn, and nothing once Burning is removed, and deletes what it made.

  - CC_PLAN_DECISION: on-hit behaviour through Effect Macro
    - Operator's words: "I don't really like adding mechanics directly to the
      main flow. That just grows without bound."; "I'm OK with trying Effect
      Macro."
    - Options considered: Effect Macro scripts on the weapon's and the
      condition's effects, the fork calling the weapon's on a hit; a turn-start
      step of the fork's own; DAE; the mechanic built into the attack flow.
    - Chosen: Effect Macro, because it already runs an effect's script at a
      combatant's turn start in any system, and one fork call on a hit serves
      any weapon's on-hit behaviour with no more fork code. The call is made
      where damage is dealt, because there the hit is confirmed and the target
      fixed.
    - Rejected: a turn step of the fork's own, because Effect Macro has one;
      DAE, because its README says it is written only for dnd5e and other
      systems are not supported; the attack flow, because each new mechanic
      would grow it.
  - CC_PLAN_DECISION: the burn's damage
    - Operator's words: "I think at the beginning of the character's turn.";
      "It's the smallest amount of damage the weapon could do. So, for 1d6+3,
      the mimimum would be 1+3=4."; "I'm going to rule that armor doesn't reduce
      burn damage."; "'put out' here just means that someone removes the
      condition."
    - Options considered: burning at the start of each round or of the
      character's turn; a first burn of the weapon formula's minimum or of the
      damage the hit did; armour reducing each burn or not.
    - Chosen: at the start of the burning character's turn, the first burn the
      weapon damage formula's minimum, doubling each turn after, armour ignored,
      until the status is removed.
    - Rejected: the round's start, the hit's damage and armour, by the
      operator's ruling.
  - CC_PLAN_DECISION: the check's result through its callback
    - Operator's words: "The does seem like a much better approach."; "You
      should fold the improved approach into the plan."
    - Options considered: an "on a failure, apply this effect" option on check
      requests; every roll announcing its result as an event; the clickable
      check link carrying CoC7's existing check callback to the weapon, which
      passes each result to its effect's script.
    - Chosen: the callback, because CoC7 already reports a check's result to the
      document that asked for it on every post and update of its card, the
      Keeper's client standing in where the player cannot update the card, and
      the consequence stays in the script that handled the hit.
    - Rejected: an option on the request, because it adds a second way of
      reporting a result; an event for every roll, because each script would
      have to match a result to its own request, on whichever client happened to
      hear it.

- **Skill costs from the skill's own effects**: a skill's own Active Effects,
  with "apply to actor" unchecked, set a cost that each roll of that skill
  spends, as a weapon's own effects set `system.attackCost` for its attacks:
  Override effects with text values, such as `1D6+4` for MP, so Psychometry
  carries its cost on the skill itself, not through a talent. The talent
  adjustment "Cost on Skill Check" stays. First question: whether any existing
  skill effect with "apply to actor" unchecked would start writing into the
  skill once skills apply their own effects.

## Waiting

- **Integration tests as a player**: Trigger: foundry-dev issue 11 is closed,
  with fvtt able to run a script as a Gamemaster and a test player connected
  together. Write live tests that run the fork's features through a test
  player's client against the local runtime, such as a talent's skill cost and a
  weapon's attack cost spent when the player rolls, the roll refused where the
  player cannot update the actor, and Luck development applied at most once per
  card. They are a class of their own, in a folder such as `test-live/`, run by
  an npm script of their own through `fvtt js`; they are not a commit check,
  since they need the local runtime running a build of the branch, and they run
  at the test-server step before a release and in any round that changes a
  feature they cover. `CLAUDE.md`'s definition of the tests takes in their
  folder.
  - CC_PLAN_DECISION: live tests run before a release, not at each commit
    - Operator's words: "Ones that are only run as part of release testing
      instead of on every commit?"; "I do not want to use Quench"
    - Options considered: live scripts through `fvtt js`; Quench, Foundry's
      in-world Mocha runner; the live tests as a commit check, or at the
      test-server step.
    - Chosen: scripts through `fvtt js` at the test-server step, because a
      commit check must run anywhere without a server, and the fork already
      tries each change on the local runtime before a release.
    - Rejected: Quench, by the operator's word; a commit check, because it would
      need the local runtime running a build of the branch at every commit.

## Later

- **Review the existing docs**: read the project's existing docs against the
  principles, as a whole set: `CLAUDE.md`, the project's own rules and the
  reference files `CLAUDE.md` names. `docs/` and the READMEs are upstream's
  documentation for people, kept in upstream's form, and not reviewed. Check
  each for a line wrong or stale against the code, the plan or the diary; a line
  restating the code; history, dates or counts; a line describing what is not
  yet built; a passage that belongs where it loads instead; the same thing said
  twice; one of the project's own rules `CLAUDE.md` does not name; and a line
  carrying a decision without its citation.
