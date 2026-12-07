# Plan

- **Live test harness, Burn, the Flame Pistol and Psychometry**: Build the
  harness the fork's live tests run on, and the first tests on it. The live
  tests run every rule of the fork's features through a test player's client in
  real Foundry, taking each rule from where `CLAUDE.md` and the `.hh/docs/`
  files it names state it. A rule added to those docs gets its live test in the
  round that adds it. They are not a commit check: they run at the test-server
  step before a release and in any round that changes a feature they cover.

  - **The two servers.** The test server is the sessions' alone, and nothing of
    the operator's is in its world. The dev server, today's 14.369 runtime with
    the `coc7e` world, is where work is shown to the operator, and no live test
    touches it. Each has its own data folder, so the build under test never
    replaces the build the operator is looking at. Only one runs at a time, on
    the one licence: a run starts the test server, which stops the dev server,
    and is refused while a user is connected to the dev server.

  - **The run builds what it tests.** `npm run test-live` stops the test server,
    builds the branch into the test server's data folder, never the dev
    server's, starts it, and then runs the tests, so a run cannot pass on an old
    build. A session runs it outside the sandbox, since only a bare `fvtt`
    command is let out of it.

  - **The runner.** The tests are `node:test` files, `test-live/*.live.js`, run
    one file at a time. Each file makes one `fvtt js` call, which logs in the
    Keeper and only the players its scenarios need, runs every scenario of the
    file in the page, and returns what each one saw as JSON; Node asserts each
    scenario as a test of its own. The file for a world without Effect Macro
    alone makes more than one call, since a module switched off takes a reload
    of the page, which ends a call. In the page a small shared helper runs each
    scenario under a time limit and records a failure without stopping the
    scenarios after it. Where that helper would need more than this, such as
    nested groups, hooks or filters, the work stops and the operator is asked:
    Mocha's own browser build is the candidate, and no framework is written
    here.

  - **The player acts.** The step a rule is about is made in the test player's
    page, through `asUser`, by the same sheet control or card button a person
    clicks. The Keeper's page does only what a Keeper does, such as inflicting
    damage or starting the next turn, and reads the result with `waitFor`.

  - **Fixed dice.** A scenario fixes the dice in the page that rolls, through
    `CONFIG.Dice.randomUniform`, so each expected number is worked out by hand
    from the base files, and none is read from the code's own output.

  - **The world is rebuilt at each run.** Before its first file, a run deletes
    every actor, item, chat message, combat and scene in the test world, loads
    the base files, and sets the world settings the tests rely on, so the world
    is the same whatever the last run left. A scenario that changes a setting,
    or switches a module off, puts it back.

  - **The base files.** The test actors, their items and one scene are Foundry
    exports in `test-live/fixtures/`, each with its `_stats` kept. They are
    loaded through Foundry's own import, `fromImport`, and then created with
    their ids kept, so a file written under an older Foundry is migrated as
    Foundry migrates any import. Who owns an actor is set by the run after the
    load, by the player's name, since a user's id differs between the two
    worlds. They are made on the dev server: an actor is built there once, and a
    script in the fork exports it through `fvtt js` into the folder; a changed
    fixture is changed there and exported again. The Flame Pistol and
    Psychometry are no base files: a scenario gives them to an actor from the
    `hh-items` pack as the run built it.

  - **What a run refuses.** It stops before the wipe and before any test unless
    the server it reached is the test server and its world the test world, and
    the Keeper login it uses is the active Gamemaster with no one else
    connected. A failed build, or a server that does not start, stops it too.

  - **What is not tested live.** The rules for no Keeper connected stay with the
    unit tests until `fvtt js` can make a call that logs no Keeper in, and the
    harness names each of them where its file would test it. Foundry 13 is not
    covered. The rule for a world without Effect Macro is tested, in a file run
    last that switches the module off and on again.

  - **This task's tests.** Every rule of `.hh/docs/flame-pistol.md`, Burn's and
    the pack's Flame Pistol's, and of `CLAUDE.md`'s paragraph on Burn,
    `setAlight` and `requestBurnLuck` included; and every rule of `CLAUDE.md`'s
    paragraph on a skill's own cost, tested with the pack's Psychometry: each
    roll of the skill spending the cost, a weapon attack spending none, a skill
    rolled by its CoC ID that the actor does not have spending the cost of the
    skill found, and an effect left with "apply to actor" ticked setting none.

  - **Records.** `CLAUDE.md`'s definition of the tests takes in `test-live/`;
    `.hh/docs/releases.md` names the run at its test-server step and how a base
    file is made; ESLint covers the folder.

  - **Checked by** `npm run test-live` passing on the test server, by its own
    exit status, and, for each test file, one of its rules broken in a build
    that is not committed and its test shown to fail.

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

  - CC_PLAN_DECISION: a test server apart from the dev server

    - Operator's words: "We should probably have a test server and a dev server.
      The test server is controlled entirely by you and the dev server is where
      you show me things for evaluation. That way we don't collide."; "We should
      just coordinate use of the license. We can shut down the dev server when
      you need the test server."
    - Options considered: the live tests in the `coc7e` world the operator also
      uses, each test removing what it made and the run refused while the
      operator is connected; a second server on 14.369 for the tests alone; the
      installed 14.358 runtime as the test server.
    - Chosen: a second server on 14.369, one of the two running at a time,
      because a run can then wipe its world and build into it without waiting
      for the operator or leaving anything in a world the operator looks at.
    - Rejected: the shared world, by the operator's word; 14.358, because the
      tests would run on another Foundry version than the one work is shown on.

  - CC_PLAN_DECISION: the test world rebuilt from exported files at each run

    - Operator's words: "We could maybe restore state by doing imports from JSON
      files."; "I think it's optimistic that you could not use Foundry's import.
      I think you'd want to test that."; "You still need to be able to put the
      world back. And you still need some way to create those base files."; "Go
      ahead and update the plan."
    - Options considered: each test making its own marked actors and deleting
      them; a command of `fvtt`'s that copies the world's files back; a wipe,
      then base files loaded by a plain create; a wipe, then base files loaded
      through Foundry's `fromImport`.
    - Chosen: the wipe and `fromImport`, because Foundry's code says a document
      from an older core version must come in through it to be migrated, a wipe
      needs no restart and nothing from `fvtt`, and the base files are tracked
      where a review can read a test's starting numbers.
    - Rejected: marked actors, which a crashed run leaves behind; the file copy,
      as more to ask of `fvtt` for no gain; the plain create, which skips the
      migration.

  - CC_PLAN_DECISION: one fvtt js call for each live test file

    - Operator's words: "Is there any way to improve the speed?"; "Does Quench
      help here? Can it be controlled without me logging in and pressing a
      button?"; "Should we consider writing something Quench-like but better?";
      "Go ahead and update the plan."
    - Options considered: one call for each test; one call for each file, its
      scenarios run by a small helper in the page; Quench as the runner in the
      page, started through `fvtt js`; a runner of the fork's own.
    - Chosen: one call for each file, because nearly all of a call's time is its
      logins, which run one after another, and `node:test` already runs and
      reports the tests.
    - Rejected: one call for each test, as too slow; Quench, which the operator
      had ruled out, declares itself verified for Foundry 13 only, and puts a
      module in the world under test; a runner of the fork's own, since
      `fvtt js` and `node:test` already do all but the loop in the page.

## Waiting

- **Live tests of weapon events and costs**: Trigger: the pull request of **Live
  test harness, Burn, the Flame Pistol and Psychometry** is merged. On that
  harness, a live test for each rule `CLAUDE.md` states that the first task
  left, among them a hit's scripts and the `weaponHitCoC7` hook, each fumble
  case and `weaponFumbleCoC7`, a check link's callback and the client that runs
  it, a talent's skill cost and the rolls that spend it, a weapon's attack cost,
  No ammunition, and `developLuck` applied at most once for each card. New base
  files are made as that task says. Checked as that task is.

- **Live tests of the older features**: Trigger: the pull request of **Live test
  harness, Burn, the Flame Pistol and Psychometry** is merged. On that harness,
  after **Live tests of weapon events and costs**, a live test for each rule of
  the fork's features that have unit tests and no passage in `CLAUDE.md` or the
  `.hh/docs/` files: the Keeper's hold on combat cards, prone, maneuvers, the
  Luck push, initiative, the spell header and the roll refused where the player
  cannot update the actor. Each rule is read from the feature's unit tests and
  the diary's decisions on it. Checked as the first task is.

  - CC_PLAN_DECISION: the older features tested live after the first tests
    - Operator's words: "We can start with Burn, Flame Pistol and the
      Psychometry skill. When we've figured those out we can add tests for older
      features."; "yes", to this task's wording.
    - Options considered: live tests for only the rules the docs state; live
      tests for every feature the fork's unit tests cover, the older ones after
      the first tests work.
    - Chosen: every feature, the older ones after, because the docs state the
      rules of the recent features only, and the harness is proven on a small
      set before the rest is written on it.
    - Rejected: the docs' rules alone, which leave about half the fork's
      features to stand-ins for Foundry.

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
