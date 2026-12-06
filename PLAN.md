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
- **Weapon costs per attack from effects**: a weapon holds in memory, as it
  holds `bonusDice`, a group of text values `system.attackCost.<key>`, one for
  each characteristic and attribute the spell cost picker lists, each starting
  empty, and set by the weapon's own effects ("apply to actor" unchecked) with
  Override, such as the Flame Pistol's `system.attackCost.mp` = `1`. Before each
  attack roll's dice, each value set is rolled as a formula and spent from the
  attacker through the routine **Skill costs from a talent** builds: MP short
  offers the rest as HP, and cancelling stops that roll. On the ranged card an
  attack roll is one shot's d100, so a burst pays once, and cancelling also
  stops the shots after it; on the melee card it is the attacker's roll, and the
  defender's roll spends nothing. The card shows what each roll spent. Checked
  by tests, on the Foundry 13 and 14 paths as the penalty die's are: an effect
  of `1` spends 1 MP per shot; two shots spend twice; a burst spends once; a
  melee attack spends and its defence does not; a formula is rolled; a disabled
  effect and a weapon with none spend nothing; a value starting empty keeps
  `1D6` as text.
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
