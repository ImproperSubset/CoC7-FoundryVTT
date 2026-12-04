# Plan

- **Migrate to hh-rules v0.34.0**: the next work to start. In `CLAUDE.md`, move
  each of its four diary-decision citations out of its sentence into one HTML
  comment after its passage, at the left margin with a blank line before and
  after, each citation in the form it had, changing no other word. Checked by
  `.hh/shared/hh-drift` and `.hh/shared/hh-drift --carried` passing, and by
  `CLAUDE.md` holding four citations before and after.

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
