# Plan

- **Burn in the system, and a Flame Pistol example in `hh-items`**: CoC7's Burn
  weapon property gets the rule its definition gives, as Impale already has its
  own: on a hit by a weapon with Burn, the target's owners are whispered a Luck
  roll; on a failure the target gets Foundry's Burning status, and at the start
  of each of its turns loses the least damage the weapon's formula can roll,
  armour ignored, doubling each turn, at most once a round, until someone
  removes Burning. The fork does this by listening to its own `weaponHitCoC7`
  hook, the result coming back through the check callback, and by a turn-start
  step of its own on the active Gamemaster's client; the attack code gains
  nothing more. The rules in `.hh/docs/flame-pistol.md` carry over: only the
  target's own roll counts, the latest result counts, a fire removed by hand is
  never relit, and another card's standing failure relights. Whether a target
  can burn is the Keeper's call, who removes Burning from one that cannot.
  Lighting a target is also offered to scripts, such as a `game.CoC7` helper
  given an actor and a first burn's amount. The hit event and hook for weapon
  scripts stay as they are. A fumbled attack roll gets the same treatment as a
  hit: the fork runs each of the weapon's enabled effects' "When called by
  external methods" scripts with `event: 'fumble'`, the attacker and the weapon,
  then calls the hook `weaponFumbleCoC7`. A new compendium `hh-items`, built
  from `compendiums/` and shipped with the system like upstream's packs, holds a
  Flame Pistol made to The Two-Headed Serpent's numbers: Handgun, 1D10, range
  15, 1 shot a round up to 3, Impale and Burn set; a weapon effect giving the
  penalty die humans suffer, switched on, which the Keeper switches off for a
  serpent person or a hybrid; a weapon effect costing 1 magic point a shot; and
  an Effect Macro fumble script: the gun explodes for 2D10 fire damage to the
  wielder, whose owners are whispered a Luck roll against catching fire, a
  failure lighting the wielder through the system's Burn at 2D10's least damage.
  Its description is in our own words, with no text from the book, since the
  fork is public, and its icon one Foundry or CoC7 ships. Effect Macro is needed
  only for the fumble script. The fork's `static/system.json` names Effect Macro
  under `relationships.recommends`, so Foundry points it out on install; it is
  not required, since only weapon scripts use it. The 1D6+3 copy in
  `.hh/docs/flame-pistol.json` is removed and `.hh/docs/flame-pistol.md`
  rewritten for the pack's item, and the Flame Pistols already in the operator's
  worlds are left as they are. Checked live on the local runtime as Gamemaster
  and test player: a Burn hit lights the target and burns 1, then 2, at its turn
  starts with the pack's Flame Pistol; a Burn weapon with no Effect Macro
  installed still burns; a fumble explodes, deals 2D10 to the wielder and lights
  it on a failed Luck roll; the penalty die and the magic point are spent on a
  shot.

  - CC_PLAN_DECISION: the Burn property built into the system
    - Operator's words: "maybe we should just give this behavior to anything
      that has the burn property"; "maybe the implication is that we should
      really be building it into the system module."; "yes, write up the plan
      task."; "We should keep the on hit behavior. It'll be useful in the
      future."
    - Options considered: the fire as Effect Macro scripts on each burning
      weapon; the Burn property's rule built into the fork, as Impale is.
    - Chosen: built into the fork, because Burn is in CoC7's fixed list of
      weapon properties, whose rules the system already owns, so it does not
      grow without bound, and a core rule should not need an optional module.
      Its turn-start step is the fork's own for the same reason.
    - Rejected: scripts on each weapon, because every Burn weapon would need the
      same pair of effects copied onto it.
    - Changes: diary/2026-12-06.md, on-hit behaviour through Effect Macro
  - CC_PLAN_DECISION: a weapon's fumble through Effect Macro
    - Operator's words: "We should also do the Fumble behavior as an Effect
      Macro."
    - Options considered: a fumble event for weapon scripts, as the hit has; the
      explosion built into the system.
    - Chosen: a fumble event and hook, the explosion a script on the Flame
      Pistol, because the explosion is that weapon's own, not a property's rule.
    - Rejected: the system, because no weapon property defines it.
  - CC_PLAN_DECISION: flammability left to the Keeper
    - Operator's words: "yes, leave flammability to the Keeper."
    - Options considered: the Keeper removing Burning from a target that cannot
      burn; a mark on the actor the system checks.
    - Chosen: the Keeper, because few targets cannot burn.
    - Rejected: a mark on every actor, for a rare case.
  - CC_PLAN_DECISION: an `hh-items` pack shipped with the fork's release
    - Operator's words: "flame-pistol.json is an example not the final
      product."; "Maybe we should add a flame pistol with all our features into
      a hh-items compendium?"; "We should base our example on that."
    - Options considered: the example kept in `.hh/docs/` and imported by hand;
      a fork pack in the system's release; a module of its own holding the pack.
    - Chosen: a fork pack in the release, because each instance then gets it
      with Foundry's update of the system, and the fork already carries its own
      additions through upstream's merges.
    - Rejected: `.hh/docs/` alone, because nothing ships it; a module, for one
      more thing to release and install.

- **Skill costs from the skill's own effects**: a skill's own Active Effects,
  with "apply to actor" unchecked, set a cost that each roll of that skill
  spends, as a weapon's own effects set `system.attackCost` for its attacks:
  Override effects with text values, such as `1D6+4` for MP, so Psychometry
  carries its cost on the skill itself, not through a talent. The talent
  adjustment "Cost on Skill Check" stays. First question: whether any existing
  skill effect with "apply to actor" unchecked would start writing into the
  skill once skills apply their own effects.

- **Integration tests as a player**: Write live tests that run the fork's
  features through a test player's client against the local runtime, such as a
  talent's skill cost and a weapon's attack cost spent when the player rolls,
  the roll refused where the player cannot update the actor, and Luck
  development applied at most once per card. They are a class of their own, in a
  folder such as `test-live/`, run by an npm script of their own through
  `fvtt js`; they are not a commit check, since they need the local runtime
  running a build of the branch, and they run at the test-server step before a
  release and in any round that changes a feature they cover. `CLAUDE.md`'s
  definition of the tests takes in their folder.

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
