# Plan

- **Sanity rules brought to the Keeper Rulebook**: fix the points the live
  Sanity tests, `test-live/sanity.live.js`, found where upstream's code and the
  Keeper Rulebook v1.9 differ (findings in `diary/2026-12-10.md`'s session
  summary), and change those tests to assert the book's behaviour for each:

  - the daily limit: before a loss, where nothing has been lost today and the
    stored daily limit is below a fifth of current Sanity, the limit becomes
    that fifth, so an investigator never rested is not made indefinitely insane
    by its first loss (p. 156);
  - one Sanity loss function: every loss the investigator takes, and Sanity paid
    as a cost, a spell's included, goes through one function, which runs the INT
    roll at 5 or more from one source, the daily fifth, and a bout for an
    investigator already insane (pp. 155-158). An edit of Sanity on the sheet or
    the token bar is a correction and goes around it. The Bout of Madness status
    is set only when a bout begins, never at the loss, so a failed INT roll
    leaves no status and a summary bout leaves no Bout of Madness. A loss of 5
    or more that did not come from the Sanity check card posts the INT roll as a
    card for the player;
  - the bout counted down: in a started combat, at the start of each of the
    investigator's turns, the bout loses a round and the rounds left are
    whispered to the investigator's owners and the Keeper; at 0, or when the
    combat ends, the bout ends by itself, removing the Bout of Madness status,
    as Hanging On's turn events and combat end work. Outside combat the Keeper
    ends it with the card's button;
  - temporary insanity: an INT success sets the Insanity status (`indefInsane`)
    with the bout, and the card says the investigator is temporarily insane for
    1D10 hours, rolled; an indefinite insanity's card says so. The Keeper
    removes the status by hand when the hours pass or treatment works;
  - a tome's Mythos award: insanity from reading a Mythos tome offers the
    Cthulhu Mythos award, +5 the first time and +1 after (p. 164), without
    making the tome a source whose losses are capped.

  `CLAUDE.md` states the Sanity rules the fork changes or keeps, with their
  citations. Checked by: the live Sanity tests asserting the book for each, each
  new or changed one shown failing on the old code, and `npm test`.

  - CC_PLAN_DECISION: the daily limit set at the first loss
    - Operator's words: "Can we detect that we're in the A1 scenario and address
      it before going into the check? Or is it indistinguishable from some other
      valid game state?"; "Yes. Let's get the plan in place."
    - Options considered: the limit left at 0 until a rest; the limit set at
      creation; the limit raised to a fifth of current Sanity at a loss where
      nothing has been lost today.
    - Chosen: the last, because a stored 0 is valid only for an investigator
      rested at Sanity 4 or less, for whom a fifth of current Sanity gives the
      same answer, so no valid state comes out worse, and it covers actors made
      by hand, by any importer and from fixtures.
    - Rejected: left at 0, because the first loss of an investigator never
      rested makes it indefinitely insane, against p. 156; set at creation,
      because it misses actors made elsewhere and those already in the worlds.
  - CC_PLAN_DECISION: one Sanity loss function
    - Operator's words: "B1 seems obviously wrong right? We should fix that.";
      "Should just have a common function that gets called whenever sanity is
      lost that handles it uniformly? I'm not aware of any exceptions."
    - Options considered: the Bout of Madness status set in `setSan` at any loss
      of 5 or more, as upstream does; the status set only by the card; one
      function for every loss, with the status set when a bout begins.
    - Chosen: one function, because p. 155 counts any single source, a spell's
      casting cost among them, and the rules then hold whatever path the loss
      takes; edits are left out because they correct the number rather than
      record a horror.
    - Rejected: upstream's, because it sets the bout before the INT roll and
      keeps it after a failed one or a summary bout, leaving the investigator
      immune to loss; the card alone, because a spell's or an applied roll's
      loss of 5 or more would then ask no INT roll.
  - CC_PLAN_DECISION: the bout counted down in combat
    - Operator's words: "I think we could count it down if the character is
      involved in a combat tracker. If the Bout status had a duration, we could
      provide a reminder of the rounds left in the Bout at the beginning of each
      character's turn. Possibly whispered to them and the Keeper."; "Yes, we
      can automatically end it when the count reaches 0. Maybe also if the
      combat ends."
    - Options considered: the Keeper ending every bout with the card's button; a
      reminder each turn; a reminder each turn and the bout ended at 0 or at the
      combat's end.
    - Chosen: the last, because the book fixes the bout's length at the 1D10
      roll, so no one has a choice left to make, and the rounds left after a
      combat ends are moments.
    - Rejected: the button alone, for the clicks it asks where the system knows
      the answer; a reminder alone, for the same reason.
  - CC_PLAN_DECISION: one Insanity status for temporary and indefinite insanity
    - Operator's words: "We probably need a Bout of Madness condition and a
      Temporary Insanity condition?"; "I get that they end differently. But, if
      they're functionally the same then we may not need an additional status."
    - Options considered: a new Temporary Insanity status beside Insanity; the
      existing Insanity status for both, the card saying which.
    - Chosen: one status, because both insanities play alike until they end (pp.
      156-158), the status is already named "Insanity", and every check of it
      reads it as "insane"; how each ends, 1D10 hours or treatment (p. 164), is
      the Keeper's to apply by hand either way.
    - Rejected: a second status, because it would add a status that plays the
      same.
  - CC_PLAN_DECISION: the Mythos award for a tome's insanity
    - Operator's words: "Yes. Let's get the plan in place."
    - Options considered: no award on a tome's card, as upstream; the tome made
      a named source like a creature; the award offered on a Mythos tome's card
      alone.
    - Chosen: the award alone, because p. 164 makes insanity from a Mythos tome
      Mythos-related, and the cap on losses to one kind of monster (p. 169) is
      not a rule for tomes.
    - Rejected: upstream's, against p. 164; a named source, because it would cap
      the tome's losses as a monster's.
  - CC_PLAN_DECISION: Mythos Hardened left the Keeper's tick
    - Operator's words: "Mythos Hardened is another situation where I think the
      tick mark is just procedural. You want the event to be noted and approved
      by the Keeper."
    - Options considered: the flag set by the system once Cthulhu Mythos rises
      above Sanity, as p. 169 has it; the Keeper's tick, as upstream.
    - Chosen: the Keeper's tick, because the change is permanent and the Keeper
      notes and approves it; this is a real choice, so the fork's rule against
      needless clicks does not reach it.
    - Rejected: set by the system, for that reason.
  - CC_PLAN_DECISION: the daily fifth taken from the Sanity at the last rest
    - Operator's words: "Yes. Let's get the plan in place."
    - Options considered: a fifth of the Sanity at the day's start, as the code
      stores it at a rest; a fifth of the Sanity before each loss; a fifth after
      it.
    - Chosen: the day's start, because p. 156's "current Sanity points" leaves
      it open, it is upstream's reading (its pull request #462), and no ruling
      from Chaosium was found.
    - Rejected: the other readings, for the change they would make with no
      ruling behind it.

- **Players roll their own investigator's dice**: find each die that decides
  something about a player's investigator but that the system rolls itself, or
  that Dice So Nice does not show, and make it a button on the card for the
  investigator's player, which the Keeper can also press, with the dice shown.
  The candidates are Burn's Luck roll on an investigator, the development
  phase's 1D10 skill gains and 2D6 Sanity, and a tome's 1D4. Each one's result
  and where it shows stay as they are. Dice for the Keeper's NPCs stay
  automatic. Checked by: a live test for each changed roll, clicked by the test
  player, that the roll is made and its message carries the dice Dice So Nice
  shows.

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
