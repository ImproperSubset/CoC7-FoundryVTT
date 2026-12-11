# Plan

- **Migrate to hh-rules v0.37.0**: the next work to start.
  `.hh/shared/hh-clones` now lists a copy as the fork's only where one of its
  places holds a line the fork changed since where it last met upstream, so the
  fork's own count, and `hh-metrics`' figure for it, may fall, and a set may be
  listed with fewer or other copies. Run `.hh/shared/hh-clones` with the fork's
  `--test` globs, `--test 'test/**' --test 'test-live/**'`; a set it lists that
  `.jscpd-judged.toml` kept under other copies is judged again through
  `/hh-dedupe`, and an entry for a set no longer listed whose every copy
  `git blame` against the fork's base shows as upstream's is taken out.
  `.jscpd-judged.toml` holds 37 entries, all kept. Checked by: `hh-clones`
  listing no set whose kept entry names other copies, and no entry left for a
  set made only of upstream's lines.

- **A walkthrough of the new features on the dev server**: a one-off setup, with
  no change to the repository, so the operator can drive the live test scenarios
  by hand. A client session builds `hh-main` into the dev runtime, world
  `coc7e`, while the world is stopped, as `.hh/docs/releases.md` says, then
  starts it. In `coc7e` it makes one folder per feature, each holding the
  investigators the chosen scenarios start from, built as the live tests build
  them (skills, ticks, Sanity, talents, tomes and records of Sanity lost to a
  kind of monster), owned by a player user of `coc7e` and assigned to that user
  where the scenario needs it. It adds a journal entry, "Walkthrough", with one
  line per scenario: what to press, and what the rulebook or the fork's diary
  decision says should happen, taken from the scenario's comment. The dice are
  not fixed and nothing is asserted. The operator plays the Keeper in one
  browser window and the player in a second. The scenarios:

  - `development-cards.live.js`, all 6;
  - `development.live.js`, all 4;
  - `sanity.live.js`: the fumble whose loss asks the INT roll, the INT success
    and its bout rolled by the player, indefinite insanity from three losses in
    a day, the investigator already insane going into a bout on a loss of 6, the
    tome's loss and its Cthulhu Mythos award, and the development phase lowering
    a kind of monster's loss.

  Checked by: the operator opening `coc7e`, finding each folder and the journal,
  and each scenario's first step working as its line says. The client lists in
  its report any scenario it could not set up, and why.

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

- **A tome's full study counted again on later updates**: `updateBook` in
  `coc7/models/actor/global-system.js` adds a full study and grants its Cthulhu
  Mythos on every update of the reader's record while its progress equals what
  the study needs, not only on the update that completes it, so a later update
  of a fully studied tome, such as a spell learned from it, counts another study
  and grants the Mythos again. Upstream's code; found by the code review of pull
  request #55 and read by the advisor in the code, not yet tried in play. Waits
  on the operator: fix it in the fork, with a test shown failing first?
