# Plan

- **Spell header shows the book's Cost and Casting time**: the header's lines
  under the spell's name read as the book prints them, "Cost:" then
  `system.costs.others` and "Casting time:" then `system.castingTime`. For the
  Keeper both are text boxes, the casting time's the one already there and a new
  one for the cost, beside the Source box. For a player both are plain read-only
  text, each left out when empty; a player still sees no Source. The fields are
  free text for people to read, filled by coc-pdf-importer (its issue #50);
  nothing parses them, and Cast is unchanged. Labels go in the language files.
  Checked by a test that renders the header for a player and for the Keeper,
  with both fields filled and with them empty.
  - CC_PLAN_DECISION: the cost line read from costs.others
    - Operator's words: "I agree", on using the existing field; "yes, write it
      into the plan", on this task as worded, players shown both lines.
    - Options considered: `system.costs.others`, the one free-text cost field; a
      new `system.costText` field; issue #5's summary built from `costList`.
    - Chosen: `system.costs.others`, because it is already free text, Cast
      ignores it on a spell with a cost list, and it needs no change to the data
      model.
    - Rejected: a new `system.costText` field, because the fork would carry it
      against upstream for no gain; issue #5's summary built from `costList`,
      because the operator wants the book's words, not a reading of the
      mechanics.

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
- **Pin cspell**: CLAUDE.md has `npx cspell` run by hand before each commit,
  which fetches an unpinned version. Run it as a pinned hook among the fork's
  own checks in prek.toml, beside eslint, and drop the by-hand step. When it
  drops the by-hand cspell step, also drop from CLAUDE.md's before-commit list
  the `npm run eslint` and `npm test` steps that prek's hooks already run,
  keeping `npx eslint --fix` on changed files and the `git diff` check. It also
  settles which files cspell reads in the fork: the fork's own records, `diary/`
  and `PLAN.md`, are hh-rules' and not upstream's, and `cspell.json` is
  upstream's.
