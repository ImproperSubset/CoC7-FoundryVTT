# Plan

- **Skill costs from the skill's own effects**: a skill's own Active Effects,
  with "apply to actor" unchecked, set a cost that each roll of that skill
  spends, as a weapon's own effects set `system.attackCost` for its attacks:
  Override effects with text values, such as `1D6+4` for MP, so Psychometry
  carries its cost on the skill itself, not through a talent. The talent
  adjustment "Cost on Skill Check" stays. First question: whether any existing
  skill effect with "apply to actor" unchecked would start writing into the
  skill once skills apply their own effects.

- **Integration tests as a player**: Write live tests that run every rule of the
  fork's features through a test player's client against the local runtime,
  taking each rule from where `CLAUDE.md` and the `.hh/docs/` files it names
  state it: among them a talent's skill cost and a weapon's attack cost spent
  when the player rolls, the roll refused where the player cannot update the
  actor, Luck development applied at most once per card, each Burn rule in
  `.hh/docs/flame-pistol.md`, each fumble case in `CLAUDE.md`, and the
  `hh-items` Flame Pistol's penalty die, magic point and explosion. A rule added
  to those docs gets its live test in the round that adds it. They are a class
  of their own, in a folder such as `test-live/`, run by an npm script of their
  own through `fvtt js`; they are not a commit check, since they need the local
  runtime running a build of the branch, and they run at the test-server step
  before a release and in any round that changes a feature they cover.
  `CLAUDE.md`'s definition of the tests takes in their folder.

  - CC_PLAN_DECISION: every rule of the fork's features tested live
    - Operator's words: "Will we have integration tests that cover all the
      identified failure situations?"; "Why wouldn't we test all the basic
      interactions?"; "yes", to the wording.
    - Options considered: live tests for only the cases that turn on Foundry
      itself, such as the turn start and two reports arriving together, the rest
      left to unit tests; a live test for every rule the docs state.
    - Chosen: every rule, because the unit tests run against the fork's own
      stand-ins for Foundry's documents, flags and messages, so a rule can break
      in real Foundry, after a Foundry update or an upstream merge, while every
      unit test passes; and the live tests run only before a release.
    - Rejected: the Foundry-only cases, by the operator's word.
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

- **Weapons that need no ammunition**: a weapon property "No ammunition", a
  toggle among the others on the weapon sheet, saved with the weapon. A ranged
  attack with such a weapon spends no round and is never out of ammunition, as
  with the world's "disregard ammo" setting, but for that weapon alone. Such a
  weapon shows no round count and no reload button on the investigator and NPC
  sheets' weapon rows, and its own sheet hides the magazine field. The
  `hh-items` Flame Pistol sets it, with no capacity and no rounds, so magic
  points are its only limit. The new label goes in `en.json` only.

  - CC_PLAN_DECISION: a saved property, not a weapon effect
    - Operator's words: "Could we add a toggle property (like the damage types)
      to a weapon to exempt it from ammo requirements?"
    - Options considered: a property saved with the weapon, shown as a toggle;
      an in-memory flag set by the weapon's own effect, as the penalty die and
      attack costs are.
    - Chosen: the property, because "needs no ammunition" is a fixed fact about
      a weapon, set once like Burn, and a toggle is one click where an effect is
      several.
    - Rejected: the effect, though it keeps the weapon's saved data as
      upstream's, as the penalty die and attack costs do, for the clicks.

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

- **Deletions on Foundry 14.369**: do updates with `-=` keys, and with
  `foundry.data.operators.ForcedDeletion` values, delete on Foundry 14.369, and
  if not, which of the system's own deletions fail, such as those in
  `coc7/apps/updater.js` and `coc7/apps/chat-combined-message.js`? Seen while
  restoring the local runtime's `coc7e` world after the Burn Luck live check: an
  actor update with the keys `ownership.-=<user id>` and
  `flags.CoC7.-=burnResults`, the same keys nested, and a token's `delta.update`
  with `system.-=attribs`, `system.-=conditions` and `flags.-=CoC7`, each set to
  null, left every key in place, as did the same keys given ForcedDeletion
  values. Foundry's release notes and a test in the runtime settle it.
