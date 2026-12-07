# Plan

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

- **Ask foundry-dev for click helpers**: the real-clicks round found which steps
  of a real click are general to Foundry and not to CoC7, each now in
  `test-live/lib/page.js`: the sidebar opened on its chat tab (`showChat`); a
  chat card's control by its visible copy (`clickCard`); a roll's breakdown
  opened before a click inside it (`expandRoll`); a sheet rendered, in front and
  clear of the sidebar (`showSheet`); and a sheet's tab and the sidebar's tabs
  by Foundry's own markup. `clickAs` also reports a refused click only as
  "Timeout 10000ms exceeded", without Playwright's reason, so each cause in the
  round needed a probe in the page. Question: is foundry-dev asked, by an issue,
  to report the refusal's reason, and for helpers or skill text for the other
  steps, before the next live-test tasks are written on them?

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
