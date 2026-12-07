# Plan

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

- **Deletions on Foundry 14.369**: why did deletions fail when restoring the
  local runtime's `coc7e` world after the Burn Luck live check? An actor update
  with `ownership.-=<user id>` and `flags.CoC7.-=burnResults`, the same keys
  nested, and the same keys with `ForcedDeletion` values, left every key in
  place. So did a token's `delta.update` with `system.-=attribs`,
  `system.-=conditions` and `flags.-=CoC7`. Foundry 14.369's own code
  (`common/data/fields.mjs`, `common/utils/helpers.mjs`) deletes through
  `ForcedDeletion`. It still turns a `-=` key with a null value into one, with a
  compatibility warning, until v16. So the cause may be in how the update was
  made, such as through `fvtt js`, and one update on the local runtime would
  settle it. The system's own `-=` deletions, such as those in
  `coc7/apps/updater.js` and `coc7/apps/chat-combined-message.js`, are
  upstream's and stay as they are, since changing them makes upstream's releases
  harder to merge.

- **A private repository for the operator's own data**: the operator's words:
  "We should maybe consider having an ancillary repo for example that can have
  data just for my use."; "It would be private." The `hh-items` pack ships in
  the public fork's release, which each instance gets with the system's update
  (diary decision 2026-12-06: an hh-items pack shipped with the fork's release);
  a private repository would need its own release, installed with the operator's
  login. Question: what goes there rather than in `hh-items`, and in what form,
  such as a module holding a compendium.
