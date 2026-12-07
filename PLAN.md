# Plan

- **Live tests on real clicks, and with no Keeper**: The harness's clicks on
  sheets and chat cards, `clickSheet`, `clickCard` and `pickActor` in
  `test-live/lib/page.js`, become real clicks through `fvtt js`'s `clickAs`, and
  the pinned clicks (`pinnedControls`) are removed. `clickAs` is a function of
  the call's own code, not of a page, so a click is made from the scenario by a
  user's name and a selector, no longer inside a function run in that user's
  page; and a real click needs its control shown and not covered, where a
  dispatched one did not, so a chat card's button is found by its visible copy
  and a sheet is in front when its control is clicked. That change to how the
  helpers are called is the task's hard part, and is tried on one Burn scenario
  before the rest are moved. Targeting stays as it is, by `setTarget`, since
  `fvtt js` makes no click on the canvas. The harness gains a way to run a
  scenario with no Keeper connected: what a player cannot set up is made in a
  Keeper's call first, then the scenario runs in a `fvtt js --no-gm` call, in a
  player's page, and asserts that no Gamemaster is active. With it, live tests
  for the no-Keeper rules that `burn.live.js`'s header names as not tested.
  `CLAUDE.md`'s paragraph on the live tests is brought into line: the pinned
  clicks and the no-Keeper rules left untested are gone from it. Checked by
  `npm run test-live` passing, by its own exit status; each new test shown to
  fail with its rule broken in a build that is not committed; and the ranged
  card's Multi. Shots button answering a real click with no pin. The task's
  report lists which steps of making a real click were general to Foundry and
  not to CoC7, such as finding a chat card's visible button or bringing a sheet
  to the front, so the operator can decide whether foundry-dev is asked for
  helpers that do them.

  - CC_PLAN_DECISION: real clicks and the no-Keeper call before more live tests

    - Operator's words: "Shouldn't #3 go first?"; "Make the change."
    - Options considered: this task last, after the tests of weapon events and
      costs and of the older features; this task first.
    - Chosen: first, because the two tasks after it write many more tests, which
      would otherwise be written on dispatched clicks and changed again, and
      both have rules for no Keeper connected that the harness could not reach.
    - Rejected: last, the order the task had only because a task released from
      waiting is put at the end of the list.

  - CC_PLAN_DECISION: targeting left as setTarget in the live tests

    - Operator's words: "Make the change.", to the task's wording.
    - Options considered: targeting by a real click on the canvas; targeting
      left as `token.setTarget` in page code.
    - Chosen: `setTarget`, because `fvtt js` makes no click on the canvas, its
      pages drawing no frames, and no rule under test is about how a token comes
      to be targeted.
    - Rejected: a real click on the canvas, which would need a design of its own
      in foundry-dev.

- **Live tests of weapon events and costs**: On the live test harness in
  `test-live/`, a live test for each rule `CLAUDE.md` states that the tests
  there do not yet cover, its rules for no Keeper connected included, among them
  a hit's scripts and the `weaponHitCoC7` hook, each fumble case and
  `weaponFumbleCoC7`, a check link's callback and the client that runs it, a
  talent's skill cost and the rolls that spend it, a weapon's attack cost, No
  ammunition, and `developLuck` applied at most once for each card. New base
  files are made as `.hh/docs/releases.md` says. Checked by `npm run test-live`
  passing, by its own exit status, and, for each test file, one of its rules
  broken in a build that is not committed and its test shown to fail.

- **Live tests of the older features**: On the live test harness, after **Live
  tests of weapon events and costs**, a live test for each rule of the fork's
  features that have unit tests and no passage in `CLAUDE.md` or the `.hh/docs/`
  files, its rules for no Keeper connected included: the Keeper's hold on combat
  cards, prone, maneuvers, the Luck push, initiative, the spell header and the
  roll refused where the player cannot update the actor. Each rule is read from
  the feature's unit tests and the diary's decisions on it. Checked as **Live
  tests of weapon events and costs** is.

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
