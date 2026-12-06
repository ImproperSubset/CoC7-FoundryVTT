# Plan

- **Skill costs from the skill's own effects**: a skill's own Active Effects,
  with "apply to actor" unchecked, set a cost that each roll of that skill
  spends, as a weapon's own effects set `system.attackCost` for its attacks:
  Override effects with text values, such as `1D6+4` for MP, so Psychometry
  carries its cost on the skill itself, not through a talent. The talent
  adjustment "Cost on Skill Check" stays. First question: whether any existing
  skill effect with "apply to actor" unchecked would start writing into the
  skill once skills apply their own effects.

- **Integration tests as a player**: Write live tests that run the fork's
  features through a test player's client against the local runtime, such as a
  talent's skill cost and a weapon's attack cost spent when the player rolls,
  the roll refused where the player cannot update the actor, and Luck
  development applied at most once per card. They are a class of their own, in a
  folder such as `test-live/`, run by an npm script of their own through
  `fvtt js`; they are not a commit check, since they need the local runtime
  running a build of the branch, and they run at the test-server step before a
  release and in any round that changes a feature they cover. `CLAUDE.md`'s
  definition of the tests takes in their folder.

  - CC_PLAN_DECISION: live tests run before a release, not at each commit
    - Operator's words: "Ones that are only run as part of release testing
      instead of on every commit?"; "I do not want to use Quench"
    - Options considered: live scripts through `fvtt js`; Quench, Foundry's
      in-world Mocha runner; the live tests as a commit check, or at the
      test-server step.
    - Chosen: scripts through `fvtt js` at the test-server step, because a
      commit check must run anywhere without a server, and the fork already
      tries each change on the local runtime before a release.
    - Rejected: Quench, by the operator's word; a commit check, because it would
      need the local runtime running a build of the branch at every commit.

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
