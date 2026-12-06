# Plan

- **Spell header shows the book's Cost and Casting time**: the header's lines
  under the spell's name read as the book prints them, "Cost:" then a new
  free-text field, `system.costText`, and "Casting time:" then
  `system.castingTime`. For the Keeper both are text boxes, the casting time's
  the one already there and a new one for the cost, beside the Source box. For a
  player both are plain read-only text, each left out when empty; a player still
  sees no Source. The fields are free text for people to read, filled by
  coc-pdf-importer (its issue #50); nothing parses them, and Cast is unchanged.
  Labels go in the language files. Checked by a test that renders the header for
  a player and for the Keeper, with both fields filled and with them empty.
  - CC_PLAN_DECISION: the cost line read from a new costText field
    - Operator's words: "yes, use the new field"; "As long as upstream doesn't
      name a field the same thing we pick, our code shouldn't conflict", on the
      merge cost of a new field; "yes, write it into the plan", on this task as
      worded, players shown both lines.
    - Options considered: `system.costs.others`, the one free-text cost field; a
      new `system.costText` field; a flag, `flags.CoC7.hh.costText`; changing
      the migration to leave `costs.others` alone; issue #5's summary built from
      `costList`.
    - Chosen: a new `system.costText` field, because upstream's migration
      (`_migrateItemSpells` in `coc7/apps/updater.js`) never touches it, Cast
      never reads it, and a merge conflict in the spell's field list is rare and
      cheap; it matches how the fork already adds its own data, as the weapon
      and talent costs do.
    - Rejected: `system.costs.others`, because at each system update the
      migration moves it into a cost list and empties it on a spell with none;
      changing that migration, because the fork would carry an edit to
      upstream's update code; a flag, because it gets no type check or default
      and covers only a world opened with upstream's system, which is not
      planned; issue #5's summary built from `costList`, because the operator
      wants the book's words, not a reading of the mechanics.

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
