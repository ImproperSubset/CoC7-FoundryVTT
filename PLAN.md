# Plan

- **Talent reductions per combat round**: a "per combat round" option on the
  talent adjustments "taking damage" and "taking Sanity loss". With it on, each
  time the investigator takes damage or Sanity loss in a combat round, the
  dialog offers the talent until it is invoked. Invoking it pays its Luck once
  and reduces the loss being applied and later losses that round, up to the
  talent's reduction in all, with no dialog and no further Luck; a line on the
  card says so. It is not offered again that round, and a new round starts
  afresh. It never reduces a loss taken before it was invoked. Outside combat,
  each loss is offered the talent alone, as now. Its rule is Tough Guy's, Pulp
  Cthulhu: "may spend 10 Luck points to shrug off up to 5 hit points worth of
  damage taken in one combat round". Checked by unit tests of a round with
  several hits, and a live test of Tough Guy over two hits in one round.

  - CC_PLAN_DECISION: Tough Guy's budget once per combat round
    - Operator's words: "it feels like the character could take this option any
      time they take damage in a round and once they do it they've invoked a
      budget of up to 5 damage they can ignore."; "yes, once per round."; "it's
      probably offered each time they take damage until they invoke it. I think
      it can only prevent damage starting with the damage from the point they
      pay the luck not retroactively"
    - Options considered: leaving the per-hit dialog, with the Keeper judging; a
      budget for the round, offered until invoked.
    - Chosen: the budget, because the fork guards against a player's mistakes,
      and a second offer in one round invites one.
    - Rejected: the per-hit dialog, for that reason; a second invocation in one
      round, because the rule describes one use.

- **The talent Luck ratio fixed**: upstream's "Ratio" type for the talent
  adjustments "taking damage" and "taking Sanity loss" ignores its values:
  `getLuckAndReduction` in `coc7/models/item/talent-system.js` adds
  `floor(luck / r * r)`, the Luck spent, to the reduction, so every Ratio gives
  one point for one Luck. Fixed so the adjustment's Luck value buys its
  reduction value, in whole steps, with only the whole steps' Luck spent, and a
  blank Luck value counting as 1, so a talent set up with a reduction value
  alone keeps working. That is the meaning the adjustment's own summary, "Spend
  {luck} luck to reduce {name} by {loss}", and upstream's comment "is a
  luck:loss ratio" give. The operator reports it upstream with a sample diff;
  where upstream's fix lands first, the fork's merge of that release takes it.
  Checked by unit tests of 1:1, Resilient's, of 2:1 with Luck that is not a
  whole step, and of a blank Luck value.

  - CC_PLAN_DECISION: the talent Luck ratio fixed in the fork
    - Operator's words: "We should also fix the G5 bug."
    - Options considered: leaving upstream's code, since Resilient's 1:1 works;
      fixing it in the fork and reporting it upstream.
    - Chosen: the fix in the fork, on the operator's word, with the report
      upstream, so the fork carries the change only until upstream's release.
    - Rejected: leaving it, the advisor's earlier recommendation, because a
      setting that does nothing misleads whoever sets up a talent.

- **A talent adjustment for no automation**: a new talent adjustment type,
  "Needs no automation", with no settings, for a talent with no in-play rule, so
  the sheet's no-automation mark, which any adjustment already removes, goes.
  Checked by a unit test that a talent with only this adjustment shows no mark.

  - CC_PLAN_DECISION: no automation as an adjustment type
    - Options considered: a checkbox field on the talent; an adjustment type.
    - Chosen: the adjustment type, because it adds no saved field upstream
      lacks, as the skill cost's adjustment did, and needs no change to the
      sheet's mark.
    - Rejected: the checkbox, for the new field.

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
