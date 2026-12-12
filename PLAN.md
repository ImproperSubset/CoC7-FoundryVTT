# Plan

- **The walkthrough, one situation at a time**: the operator tries the fork's
  new features in `coc7e` on the dev server. The advisor sets up one situation
  with `fvtt js`, says in a few lines what to press and what should happen, and
  waits; the operator plays it, as Gamemaster in one window, and says what they
  think; then the next. No guide and no list for the operator to work through. A
  change the operator asks for is built, checked in screenshots by the advisor,
  put on the dev server and played again before the next situation.

  - Operator's words: "You set up the situation. I click through some stuff to
    see it work. You set up the next situation."; "The goal is for you to
    demonstrate the work you've done and convince me that it's functional and
    that we're aligned."
  - To start: the dev server runs a build of `hh-main`, with Dice So Nice on,
    and the "Development phase" setting is "Rolled on chat cards". The
    investigators are in the actor folders "Walkthrough: …", the Sanity ones
    with tokens on the scene "Walkthrough".
  - Played and accepted: the development phase on chat cards, with Harvey
    Listed, its improvement rolled by a button of its own and the rolls still to
    make last in the chat. Not yet seen by the operator on that card: a Sanity
    award, a skill mastered at 90%, and an improvement button left unpressed
    while other rolls are made, which scrolls up with its result; ask whether
    the bottom card should list it too.
  - Next: a Sanity loss that brings the INT roll and a bout of madness (Harvey
    Insane and Insane Ghoul). Then indefinite insanity in a day (Harvey
    Indefinite), an investigator already insane (Harvey Underlying Six), a
    tome's loss and its Cthulhu Mythos award (Harvey Reader), a fumbled Sanity
    roll (Harvey Fumble), getting used to a monster (Harvey Accustomed), and the
    development phase rolled from the sheets, with its tick and tome reference
    rules.
  - To judge on the way: the Sanity card, the tome's reading and the
    investigator wizard still show some numbers as core's small inline result
    rather than in the standard dice blocks the operator asked for on the
    development card.
  - At the end, put back in `coc7e`: Player's character Percy Benning and Player
    2's Thomas Edward Callahan, both unassigned for the walkthrough, and
    Callahan's record of Sanity lost to "violence", 3, which a trial phase
    lowered to 2.

  Checked by: the operator having played each situation and said it works as
  they want.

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
