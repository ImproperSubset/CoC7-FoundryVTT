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
- **Weapon costs per attack from effects**: a weapon holds in memory, as it
  holds `bonusDice`, a group of text values `system.attackCost.<key>`, one for
  each characteristic and attribute the spell cost picker lists, each starting
  empty, and set by the weapon's own effects ("apply to actor" unchecked) with
  Override, such as the Flame Pistol's `system.attackCost.mp` = `1`. Before each
  attack roll's dice, each value set is rolled as a formula and spent from the
  attacker through `CoC7ActorCosts.spend` in `coc7/apps/actor-costs.js`, the
  spending a spell's Cast and a talent's skill cost share: MP short offers the
  rest as HP, and cancelling stops that roll. On the ranged card an attack roll
  is one shot's d100, so a burst pays once, and cancelling also stops the shots
  after it; on the melee card it is the attacker's roll, and the defender's roll
  spends nothing. The card shows what each roll spent. Checked by tests, on the
  Foundry 13 and 14 paths as the penalty die's are: an effect of `1` spends 1 MP
  per shot; two shots spend twice; a burst spends once; a melee attack spends
  and its defence does not; a formula is rolled; a disabled effect and a weapon
  with none spend nothing; a value starting empty keeps `1D6` as text.
  - CC_PLAN_DECISION: weapon costs set by weapon effects
    - Operator's words: "F3 is the way."; "1 MP per shot"; "yes", on spending on
      melee attack rolls too.
    - Options considered: a flat MP number set by an effect; a list of costs
      edited on the weapon sheet; text values per resource set by Override
      effects; spent per shot rolled, per bullet or per attack; ranged attacks
      only, or melee attacks too.
    - Chosen: text values per resource set by Override effects, spent on each
      attack roll, ranged and melee, because it reuses the weapon effects of the
      penalty die, needs no editor and no saved data, and Foundry 13 and 14 keep
      an effect's value as text when the value it changes is text, so formulas
      work; melee is included so that a cost set on a melee weapon is not
      silently ignored.
    - Rejected: a flat number, because an effect's value cast to a number turns
      `1D6` into 0; a list edited on the sheet, because it needs a new editor
      and somewhere to store it, for nothing the effects cannot do; per bullet
      and per attack, because the operator's rule is 1 MP per shot; ranged only,
      because a melee weapon's cost would do nothing.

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
