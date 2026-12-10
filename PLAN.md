# Plan

- **Hanging On to consciousness**: under Pulp Cthulhu's Avoiding Unconsciousness
  (p. 61), a hero keeps paying Luck to stay conscious, but the system offers the
  spend only once and nothing follows it. Make it a state:

  - Spending Avoid Unconsciousness, on a card or the sheet, removes Unconscious
    and sets Hanging On, a status effect of its own, as Burn's `burning` is: an
    entry in the system's status list and an Active Effect on the actor, with no
    condition field. The round reads first how the sheets show a status with no
    field, such as Burning, and puts to the advisor whether Hanging On needs
    more there.
  - Each spend keeps the hero conscious until the start of their next turn in
    the combat. At that turn's start, while the hero holds Hanging On, a card
    offers the hero's owner and the Keeper the doubled cost. Paying keeps
    Hanging On; where the turn starts and the hero cannot pay, or the card is
    left unpaid when the turn passes, Hanging On is removed and Unconscious set,
    with no Avoid Unconsciousness offered on that Unconscious.
  - Losing Hanging On, by the rule above or the Keeper's hand, resets the cost,
    so the next knockout costs 1 Luck.
  - Outside combat there are no turns, and the state is the Keeper's call.

  Checked by unit tests of each step, run on the old code, and live tests on the
  test server from a player's page, citing Pulp Cthulhu p. 61, with Jake's
  example (1, 2, 4 Luck) as the expected costs.

  - CC_PLAN_DECISION: Hanging On to consciousness
    - Operator's words: "It's like there has to be a "Hanging onto
      Consciousness" state that requires a spend at the end of each round to
      avoid becoming unconscious."; "Probably, just losing Hanging On resets the
      counter as long as we don't give them the option to Hang On again when we
      apply the Unconscious after loosing Hanging On."; "I think each spend buys
      you consciousness until the beginning of your next turn."
    - Options considered: a hidden record of the combat and round, the hero set
      Unconscious at each round's start and offered the spend; a visible Hanging
      On status the hero keeps by paying; the deadline at the round's start, at
      the hero's own turn, or a "Let go" button; Hanging On as a new system
      condition field or as a status effect alone.
    - Chosen: the visible status, paid for at the start of the hero's own turn,
      because the table sees who is running on Luck, the Keeper ends it by
      removing it, and a turn is when the hero acts; a hero hit before their
      turn pays the book's 1, 2, 4. A status effect alone, as Burn's, because it
      adds no saved field upstream lacks.
    - Rejected: the hidden record, which no one sees and the Keeper cannot
      clear; the round's start, which charges a hero for a round before they act
      in it; "Let go", a click for no real choice; a condition field, which
      changes the actor's saved data and more of upstream's code.
    - Replaces: diary/2026-12-09.md, Avoid Unconsciousness's later rounds left
      to the sheet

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
