# Plan

- **Flame Pistol sets a hit target on fire**: after a Flame Pistol hits, the
  target rolls Luck, and on a failure it gets a burning condition. First
  question: which hook in the attack flow can ask for that roll and apply the
  condition.

- **Skill costs from the skill's own effects**: a skill's own Active Effects,
  with "apply to actor" unchecked, set a cost that each roll of that skill
  spends, as a weapon's own effects set `system.attackCost` for its attacks:
  Override effects with text values, such as `1D6+4` for MP, so Psychometry
  carries its cost on the skill itself, not through a talent. The talent
  adjustment "Cost on Skill Check" stays. First question: whether any existing
  skill effect with "apply to actor" unchecked would start writing into the
  skill once skills apply their own effects.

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
