# Plan

- **Dice players roll and everyone can see**: a survey of every roll in play,
  and three changes from it:

  - **Players' buttons:** each die that decides something about a player's
    investigator, but that the system rolls itself or Dice So Nice does not
    show, gets a button on the card for the investigator's player, which the
    Keeper can also press, with the dice shown in Dice So Nice. Burn's Luck roll
    on an investigator is the one known case. The development phase's rolls, a
    tome's 1D4 and characteristic rolls appear to meet this already. Dice for
    the Keeper's NPCs stay automatic.
  - **Dice behind every result:** each number on a chat card that dice produced
    expands on a click to its formula and each die rolled, as the check card's
    d100 does through `static/templates/chat/parts/roll-dice.hbs`, and carries a
    die icon marking it as clickable.
  - **The survey:** lists every card and every number on it that dice produced,
    with whether it is shown in Dice So Nice, whether it can be expanded, and
    whether its roll is the player's. The design is settled on that list before
    building.

  Each roll's result, and where it shows on the card, stay as they are. Checked
  by: a live test for each changed roll, clicked by the test player, that the
  roll is made and its message carries the dice Dice So Nice shows; and for each
  card changed, a live test that clicking the number shows its dice.

- **Live tests that type, choose and pick a file**: `fvtt js` has `fillAs`,
  `pressAs`, `selectAs` and `setFilesAs` beside `clickAs` (foundry-dev's
  foundry-world skill, "Typing, choosing and files"). The fork makes these live
  tests act as a person does, through the new actions, in place of setting
  values in code:

  - a live scenario in `test-live/sanity.live.js` for a sheet edit of Sanity,
    typed by the Keeper, which is a correction and leaves the day's loss as it
    was;
  - the Keeper's typing in the spell's Casting time box in
    `test-live/spell-header.live.js`;
  - the Actor Importer dialog's import type and file in
    `test-live/fork-api.live.js`.

  Each "entered below the control" comment they replace is removed. Checked by:
  those files passing, and the new Sanity scenario shown failing with `setSan`'s
  daily count put back.

## Waiting

- **The fork's examples in the private compendium module**: Trigger: the
  operator's private compendium module, the private repository that gathers the
  operator's own compendium data from other repositories and builds it into one
  Foundry module, is installed on both the CoC and Pulp instances, holding the
  Flame Pistol and Psychometry from `compendiums/en-hh-items.yaml`. The fork
  then:

  - drops the `hh-items` pack from `static/system.json`, so its release ships
    upstream's packs alone;
  - keeps `compendiums/en-hh-items.yaml` as the examples' source and the tests'
    items, from which the private module's copies come. The unit tests already
    read it. The live tests stop giving items from the shipped pack: the runner
    reads the items from the file and hands them to the page, and `giveFromPack`
    in `test-live/lib/page.js`, with its callers there and in `burn.live.js` and
    `burn-no-keeper.live.js`, creates each item from that data;
  - names the private module nowhere and does nothing when it is present: the
    importer's item lookup already searches module compendiums by name, so
    configured talents and other items in it are used with no change to the
    fork;
  - rewrites `CLAUDE.md`'s paragraph on `hh-items` and
    `.hh/docs/flame-pistol.md` to say the examples are built from the fork's
    file and reach the worlds through the private module; the copies already in
    the worlds stay as they are.

  Checked by: `npm test` and the live tests passing, and the release archive
  holding no `hh-items` pack.

  - CC_PLAN_DECISION: the fork's examples shipped in a private compendium module
    - Operator's words: "I think it makes sense to start a private module
      repository whose purpose is to accumulate our internal compendiums for our
      use. I think it would just be an end point for other repos that would
      actually produce it."; "We should probably also move the stuff in hh-items
      into the new repo and stop shipping that in our system module clone."
    - Options considered: the pack kept in the fork's release; the file moved
      whole into the private repository; the pack dropped from the release, with
      the fork keeping the file as the examples' source and the tests' items.
    - Chosen: the last, because the fork's tests and docs need the items, their
      text is the fork's own, and the private repository is meant to gather data
      that other repositories produce.
    - Rejected: the pack kept, because the private module installs the examples,
      so the earlier reason against a module, one more thing to release and
      install, no longer holds; the file moved whole, because the fork's unit
      and live tests read it.
    - Changes: diary/2026-12-06.md, an hh-items pack shipped with the fork's
      release: the pack leaves the release; the file and its build stay.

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
