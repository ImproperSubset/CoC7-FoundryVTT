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
- **Skill costs from a talent**: a new talent adjustment type, "Cost on skill
  check", holds a CoC ID, matched as "Show on skill check" matches it, wildcards
  included, and a list of costs, each a characteristic or attribute from the
  spell cost picker and a formula, such as MP `1D6+4`. When a character carrying
  the talent rolls a skill whose CoC ID matches, each cost is rolled and spent
  as the roll is made, after the roll dialog, on every attempt, a pushed roll
  included; a cancelled dialog spends nothing. The spending is the spell's,
  moved into one routine both use: MP short offers the rest as HP, and
  cancelling that stops the roll; SAN goes through `actor.setSan`, HP through
  `dealDamage` ignoring armour. The check card shows what was spent and the dice
  rolled. Labels go in the language files. The Keeper sets it up on the Psychic
  Power talent, pointed at Psychometry. Checked by tests: a matching roll spends
  its rolled cost; a push spends again; a cancelled dialog and a skill that does
  not match spend nothing; an MP shortfall offers HP, and cancelling it stops
  the roll; SAN goes through `setSan`; a spell's cast spends as before.
  - CC_PLAN_DECISION: skill costs set by a talent adjustment
    - Operator's words: "We would create something like that and add it to the
      Psychic Power Talent. Point it at the Psychometry Skill."; "Psychometry
      costs 1d6+4 MP to attempt."
    - Options considered: a cost field on the skill; a module watching chat
      messages; a skill value set by Active Effects on the character; a talent
      adjustment keyed by CoC ID with a list of costs; fixed SAN, MP and Luck
      fields on the adjustment.
    - Chosen: the talent adjustment with a list of costs, because the cost
      belongs to the character with the power, talents already match skills by
      CoC ID, its settings hold dice formulas, and the spell's spending already
      handles an MP shortfall, SAN and HP.
    - Rejected: a field on the skill, because it adds saved data upstream does
      not have, and the cost belongs to the power, not to every copy of the
      skill; a module, because it reads the cards' internals, which any upstream
      release can change; Active Effects, because their values are numbers and
      cannot hold `1D6+4`; fixed fields, because the spell's list covers every
      cost with no new fields.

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
