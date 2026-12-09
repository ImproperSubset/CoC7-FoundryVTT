# Versions and releases

## Versions

- A fork version is the CoC7 release `hh-main` carries, then `hh` and a build
  number: `8.16.hh.4`, then `9.2.hh.1` on 9.2. Foundry VTT compares versions
  part by part, so each counts as newer than the one before and than the CoC7
  release itself. A fix without a new CoC7 release bumps the build number.
- Every build that reaches a server instance carries a `.hh.<build>` version and
  the fork's manifest. A build straight from the branch carries upstream's plain
  version and manifest, so it would look like upstream's release and take
  upstream's updates. `static/system.json` on the branch stays upstream's; the
  release workflow writes the fork's values.
- Foundry instances install the system from the fork's release manifest URL and
  get new releases as Foundry updates. A build from a clone never goes into a
  server instance in place of a release.
- A local Foundry runtime used for testing runs a build of the branch, so the
  fork's changes can be tried without a release (diary decision 2026-11-16:
  local runtimes run the branch). Its upstream manifest offers upstream's
  releases as system updates there; those are declined, and the branch is built
  again instead.

## Releasing

A release is made only when the operator asks for one, once the change has been
tried on a local Foundry runtime running a build of the branch (diary decision
2026-11-16: releases only when asked, after a trial).

There are two such runtimes, on one Foundry licence, so only one runs at a time:
`fvtt launch <name>` starts one and stops the other (diary decision 2026-12-07:
a test server apart from the dev server). `fvtt.config.json`, which
`.worktreeinclude` copies into a worktree, names each one's data folder and
selects the one `npm run build` writes into.

- **dev**, world `coc7e`, is where the operator is shown work. No live test
  touches it.
- **test**, world `coc7-test`, belongs to the sessions alone: a Gamemaster
  login, `claude`, and Test Player 1 and 2. The live tests wipe its world at
  each run.

Before a release, and in any round that changes a feature the live tests cover,
`npm run test-live` runs them, outside the Claude Code sandbox, while no one is
connected to the dev server, and passes by its own exit status. It stops the
test server, runs `npm run compendiums-build`, `npm run manuals-build`,
`npm run roll-requests-build` and `npm run build` with `fvtt.config.json`
selecting test for the build alone, starts the test server, rebuilds its world
from the base files (diary decision 2026-12-07: the test world rebuilt from
exported files at each run) and runs `test-live/*.live.js` one file at a time.
File names given after `--` run only those files. It leaves the dev server
stopped; `fvtt launch dev` starts it again.

A base file, in `test-live/fixtures/`, is a Foundry export of an actor or scene
made on the dev server: build or change it in `coc7e`, in a folder named "CoC7
live tests", then run `node test-live/export-fixtures.js` outside the sandbox,
with the dev server running, which writes each document in those folders to the
fixtures folder and removes files of documents no longer there. Base files hold
made-up names and numbers only, since the fork is public. Who owns an actor is
not in its file: the run sets it by the player's name, in `OWNERS` in
`test-live/run.js`.

Release with:

```sh
tag=<version>.hh.<build>
gh release create "${tag}" --target hh-main --title "${tag}" --notes "..."
```

`.github/workflows/fork-release.yml` checks the tag is `static/system.json`'s
version plus `.hh.<build>`, installs with `npm ci` from `package-lock.json`, not
`npm install`, so a release is built from the dependencies that were tested. The
fork tracks `package-lock.json`, which upstream ignores, so the workflow has it
(diary decision 2026-11-16: releases built from the tracked lock file). The
release builds the system and its packs, points `version`, `url`, `manifest` and
`download` in `system.json` at the fork, and attaches `system.json` and
`system.zip`. `gh release create` publishes before the workflow runs, so a
stopped wait still leaves the release published.

## Taking a new upstream release

Each upstream release is merged into `hh-main`, never rebased onto (diary
decision 2026-11-14: upstream releases merged into hh-main):

```sh
git fetch upstream --tags
git switch hh-main
git merge <release>
```

A conflict is resolved keeping both upstream's change and the fork's, but for
the fork's fix of a talent adjustment's Ratio: the `ratio` case of
`getLuckAndReduction` in `coc7/models/item/talent-system.js` and the Pick Talent
dialog's Luck step, `modifyLuck`, give way to upstream's own fix of the same
code where the release carries one, since the fork carries its fix only until
upstream's (diary decision 2026-12-09: the talent Luck ratio fixed in the fork).
A conflict in `coc7/hooks/init.js` means the system changed the `game.CoC7`
object; re-add the fork's imports and entries. Upstream does not track
`package-lock.json`, so the merge leaves it as it was: after the merge, run
`npm install` to bring it in line with upstream's `package.json`, and commit it
with the merge (diary decision 2026-11-16: releases built from the tracked lock
file). The merge is checked by the fork's own tests, `npm test`, and by
`npm run eslint` and a build. A merge that applies without a conflict can still
break the fork's code: where upstream renames a field or reshapes data that the
fork's own code still reads, the fork's lines merge untouched and fail only when
run. So the check also reads the fork's changes, `git diff <release> hh-main`
after the merge, against upstream's since the upstream release `hh-main` carried
before the merge, `git diff <carried> <release>`, where `<carried>` is the CoC7
release in `hh-main`'s last `.hh.<build>` tag. Upstream's release just before
`<release>` is not the start, since the fork may skip upstream releases and the
renames can lie in one it skipped. The read looks for a name or shape upstream
changed that the fork's lines still use, and adapts them in the merge (diary
decision 2026-11-30: a clean merge checked against upstream's changes). It then
ships as `<release>.hh.1`.

Commits taken from upstream between its releases are cherry-picked onto
`hh-main` and ship as the next `.hh.<build>` release; the next release's merge
takes them in.

## Building

- Into a local Foundry VTT data folder: `npm install`, `npm run init`,
  `npm run compendiums-build`, `npm run manuals-build`,
  `npm run roll-requests-build`, `npm run build`.
- `npm run build` (production) copies packs from `binary-packs/`, so
  `npm run compendiums-build` comes first; it empties the build folder and
  rewrites every compendium pack. `npx webpack --mode development` writes the
  code and keeps watching until killed.
- A new worktree gets `fvtt.config.json` through `.worktreeinclude`, but not the
  ignored `binary-packs/`, and webpack refuses to start without them: run
  `npm run compendiums-build`, `npm run manuals-build` and
  `npm run roll-requests-build` in the worktree before it.
- A build goes into a runtime only while its world is stopped. The development
  build skips a pack only when it cannot open the pack's `LOCK` file, which on
  Linux it always can, so it copies the packs even into a world that has them
  open (diary decision 2026-11-16: builds only into a stopped world).
- The development build copies a pack's files over the runtime's without
  removing those it does not write. A log file Foundry left in the runtime's
  pack folder, numbered after the copied one, is replayed over it when the world
  opens, so a changed pack's documents come back as they were. A pack the change
  touches has its folder in the runtime removed before the build, or replaced by
  a copy of `binary-packs/<pack>` while the world is stopped (diary decision
  2026-12-07: a changed pack's runtime folder replaced before a development
  build).
