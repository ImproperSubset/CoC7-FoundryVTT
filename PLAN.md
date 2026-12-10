# Plan

- **Pulp Luck spends offered on the cards**: under Pulp Cthulhu's Luck rules
  (pp. 60-61), three spends are buttons on the investigator sheet's Possessions
  tab alone, and two of them leave the conditions they answer in place. Each is
  offered on the card at the moment the book names, to the player who owns the
  hero, where its world setting is on, and the sheet buttons stay:

  - Avoid Unconsciousness (`pulpRuleLuckUnconsciousness`, 1 Luck): on a CON card
    whose shown failure sets Unconscious, and on the damage card and each
    target's result on the ranged card where the hit sets Unconscious. Spending
    it removes the Unconscious that card or hit set and doubles the hero's next
    cost, as the sheet button does; the later rounds stay the sheet's button and
    the Keeper's call.
  - It's Only a Scratch (`pulpRuleLuckHeal`, 20 Luck): on the damage card and
    each target's result on the ranged card once damage is dealt to the hero,
    once per hit, but not where the hit set Dead; it heals 1D6, never above
    maximum hit points, and where that lifts the hero above zero it removes
    Dying and the Unconscious the zero set, bringing the hero back from the
    brink of death (p. 61).
  - Avoid Certain Death (`pulpRuleLuckAvoidDeath`, all Luck, 30 or more): on the
    damage card and each target's result on the ranged card where the hit sets
    Dead, and on a death roll's CON card whose shown failure sets Dead; it
    spends all the hero's Luck, heals 1D6+1 and removes Dead.

  Each button shows only while the hero has the Luck for it, and goes once
  spent. Checked by unit tests of each spend, its setting off and too little
  Luck, run on the old code, and live tests on the test server of each spend
  from a player's page, citing Pulp Cthulhu pp. 60-61.

  - CC_PLAN_DECISION: Pulp Luck spends offered on the cards
    - Operator's words: "I think we want to offer the Pulp Luck options when
      we're configured for Pulp."; "Write up a task with a plan for adding the
      on card options."
    - Options considered: the spends left on the sheet alone; offered on the
      cards at their moment, the sheet buttons kept.
    - Chosen: on the cards, because the card knows the moment, and the fork's
      fewest-clicks rule makes a spend the game can offer a button where the
      choice arises.
    - Rejected: the sheet alone, because the player must remember it, and Avoid
      Unconsciousness and Avoid Certain Death leave the conditions they answer
      in place.
  - CC_PLAN_DECISION: Avoid Unconsciousness's later rounds left to the sheet
    - Options considered: the card's spend for the first round only, later
      rounds the sheet's doubling button and the Keeper's call; the system
      tracking each round, asking for the doubled cost at its start and setting
      Unconscious when it is not paid.
    - Chosen: the first round on the card, because tracking rounds is a larger
      build the operator has not asked for.
    - Rejected: tracking rounds, for now; it may be added later.
  - CC_PLAN_DECISION: It's Only a Scratch brings a hero back from zero
    - Operator's words: "It's Only A Scratch implies that the recovered hit
      points can bring you back from death's door. So, perhaps you could use it
      if you're left unconscious or dying, but not if the damage you took just
      killed you. Then you'd need Avoiding Certain Death."
    - Options considered: Scratch heals only and changes no condition; Scratch
      lifts the zero conditions once it heals above zero, and is not offered to
      a dead hero.
    - Chosen: the second, because Pulp Cthulhu p. 61 says it "may bring a hero
      back from the brink of death", and death itself is Avoid Certain Death's.
    - Rejected: healing only, which leaves a hero with hit points marked Dying
      and Unconscious.
  - CC_PLAN_DECISION: Avoid Certain Death removes Dead alone
    - Options considered: removing Dead only; removing Unconscious too.
    - Chosen: Dead only, because the book has the hero "turning up in the next
      scene in an appropriate state", which is the Keeper's to describe.
    - Rejected: removing Unconscious, which would put the hero back in the scene
      the book takes them out of.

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
