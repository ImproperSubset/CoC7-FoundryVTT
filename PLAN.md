# Plan

- **Development, ticks and tomes brought to the Keeper Rulebook**: three places
  where upstream's code differs from the book. A development roll improves a
  skill only when it is higher than the skill or over 95 (Keeper Rulebook p.
  94), so a roll of exactly 95 fails for a skill of 95 or more, where
  `developSkills` counts any roll of 95 or more. A successful roll earns a tick
  unless it used a bonus die (p. 94) or Luck (p. 99); a penalty die does not
  stop it, where the dice pool's rolled success now also needs no penalty dice.
  A tome is used as a Mythos reference only once a full study of it is completed
  (p. 175), where the tome sheet offers Reference after the initial reading.
  Each change is the smallest to upstream's lines that brings it to the book;
  `CLAUDE.md` states the three rules, and each gets its tests as `CLAUDE.md`'s
  Tests section asks, each shown failing on the old code. Checked by:
  `npm test`, and the live tests for the rules, passing.

- **The development phase rolled on chat cards**: a Game Rules setting,
  "Development phase", with the choices "Rolled on chat cards", the default, and
  "Rolled from the sheets", upstream's flow left exactly as it is. With chat
  cards, the Keeper's development control in the scene controls is a button, not
  a switch, and the sheets show no Development Phase button and no clickable
  ticked skill; ticks stay shown and can be set by hand as now, and Luck
  recovery is untouched. The button opens a dialog listing each player user's
  assigned character with its ticked skills, where the Keeper adds Sanity awards
  with a plus button, each a reason and a dice formula that may raise or lower
  Sanity, and confirms. Confirming posts a public message that the phase has
  begun, naming each award and its reason; reduces each investigator's records
  of Sanity lost to a kind of monster as upstream's phase does; and whispers
  each investigator's owners and the Keeper one card listing each ticked skill
  and each award with its own Roll button, which the player or the Keeper
  presses. Each roll posts its result to everyone, its dice on the message so
  Dice So Nice shows them, as `CLAUDE.md` says; a skill roll improves the skill
  by upstream's rule, as the rules task above corrects it, and clears its tick;
  a skill reaching 90 for the first time adds a Roll button for its 2D6 Sanity;
  an award raises or lowers Sanity through `setSan` alone, an adjustment counted
  in no day's loss and bringing no INT roll or insanity, which `CLAUDE.md`'s
  Sanity paragraph states as an exception to every loss going through
  `loseSanity`. `CLAUDE.md` describes the feature; live tests cover the Keeper's
  dialog, a player's rolls and an award each way. Checked by: `npm test` and the
  new live tests passing, each shown failing on the old code. Starts once the
  rules task above is merged, since both change `developSkills`.

  - CC_PLAN_DECISION: the development phase rolled on chat cards
    - Operator's words: "when the Keeper hits the Development Phase button there
      should be a confirmation dialog box That lists all the skills
      investigators will get to roll. When the Keeper confirms, there should be
      a chat message indicating that we're in a Development phase. I think we
      should whisper Roll cards for each skill Investigators get to make. Each
      roll reveals the roll in chat to everyone."; "One card per investigator is
      fine."; "Luck recovery happens at the beginning of each session. I don't
      want to run a Development phase at the beginning of every session."; "I
      don't think I need that. My players are reasonably well behaved."; "plain
      adjustment is where I land"; "just the characters that are configured as
      the main character in each player's user configuration"; "put a setting in
      the module's game controls that decides whether it's the chat mechanism or
      upstream's mechanism"
    - Options considered: one card per skill; one card per investigator. Luck
      recovery on the card; left to its own button. Awards to every
      investigator; a tick box for each. A decrease as a Sanity loss through
      `loseSanity`; as a plain adjustment. Every player-owned investigator; each
      player's assigned character. Upstream's sheet controls replaced; a setting
      choosing either flow.
    - Chosen: one card per investigator, a checklist of its rolls with fewer
      messages; Luck left out, because Luck recovers each session and the phase
      runs at a chapter's end; awards to all; a decrease as a plain adjustment,
      insanity being handled outside the phase; the assigned characters; the
      setting, keeping upstream's flow whole.
    - Rejected: a card per skill, for the dozens of cards a phase would post;
      Luck on the card, for the phase it would need each session; tick boxes,
      not needed at the operator's table; the decrease as a loss, for the INT
      roll and insanity it would bring inside the phase; every player-owned
      investigator, since the table plays the assigned ones; replacing
      upstream's controls, since a setting keeps them for anyone using them.
    - Changes: diary/2026-12-10.md, the development phase's rolls carried on its
      messages: with chat cards, each roll's dice are on its own result message.

- **Deletions on Foundry 14.369**: why did deletions fail when restoring the
  local runtime's `coc7e` world after the Burn Luck live check? An actor update
  with `ownership.-=<user id>` and `flags.CoC7.-=burnResults`, the same keys
  nested, and the same keys with `ForcedDeletion` values, left every key in
  place. So did a token's `delta.update` with `system.-=attribs`,
  `system.-=conditions` and `flags.-=CoC7`. Foundry 14.369's own code
  (`common/data/fields.mjs`, `common/utils/helpers.mjs`) deletes through
  `ForcedDeletion`. It still turns a `-=` key with a null value into one, with a
  compatibility warning, until v16. One update on the local runtime, made both
  through `fvtt js` and in a page's own console, settles where the cause lies. A
  cause in `fvtt js` goes to foundry-dev as an issue, and one in Foundry goes to
  the operator. The system's own `-=` deletions, such as those in
  `coc7/apps/updater.js` and `coc7/apps/chat-combined-message.js`, are
  upstream's and stay as they are, since changing them makes upstream's releases
  harder to merge. Checked by: the diary recording both updates' results and the
  cause.

- **Review the existing docs**: read the project's existing docs against the
  principles, as a whole set: `CLAUDE.md`, the project's own rules and the
  reference files `CLAUDE.md` names. `docs/` and the READMEs are upstream's
  documentation for people, kept in upstream's form, and not reviewed. Check
  each for a line wrong or stale against the code, the plan or the diary; a line
  restating the code; history, dates or counts; a line describing what is not
  yet built; a passage that belongs where it loads instead; the same thing said
  twice; one of the project's own rules `CLAUDE.md` does not name; and a line
  carrying a decision without its citation. Each finding is fixed in the round,
  or, where it needs the operator, raised with a recommendation. Checked by: the
  round's report listing each file read and each finding with what was done.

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
