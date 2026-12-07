# CoC7-FoundryVTT, the ImproperSubset fork

This is the ImproperSubset fork of the CoC7 system for Foundry VTT. It carries
the fork's own commits on top of upstream's releases, and releases them under
its own versions and manifest. `CLAUDE.local.md`, untracked, holds what is
private to the operator's machines.

The fork exposes `game.CoC7.sanCheck`, the importer helpers on `game.CoC7` and
`game.CoC7.actorImporterType` for the operator's modules, which call them; each
merge of an upstream release keeps them. `game.CoC7.developLuck(message)` is one
of them: it applies `actor.developLuck()`'s gain to a rolled Luck check card's
d100, at most once per card, and returns whether it did.

<!--
(diary decision 2026-11-16: a Luck improvement from a rolled Luck check card)
-->

A weapon carries its own mechanics as world data, in Effect Macro scripts on its
effects; the attack flow gets no branch for any one weapon's mechanic. Once a
hit's damage is dealt, on the ranged attack card for each shot that hit or on
the damage card, the fork runs the "When called by external methods" script of
each of the weapon's enabled effects, with `this` holding `event: 'hit'`,
`attacker`, `target`, `weapon`, `damage` (as dealt, 0 where armour took it all)
and `isCritical`, then calls the hook `weaponHitCoC7` with the same object; the
damage card's apply-a-value action is not a hit. The card is saved as dealt
before the scripts run, and a script that throws stops neither the other scripts
nor the hook. An attack roll that fumbles does the same once per attack card,
once the card is saved, on the client that rolled, with `event: 'fumble'`,
`attacker` and `weapon`, then the hook `weaponFumbleCoC7`: the melee attacker's
roll, or any of a ranged card's shots; a defender's roll is not an attack, a
malfunction alone is not a fumble, and a roll that is both is one. A CoC7 check
link can carry `callbackUuid` and `callbackContext`, plain text with no comma or
colon; a weapon named as `callbackUuid` passes each report of that check's
result, the first and every later update of its card, to the same scripts with
`event: 'check result'`, `actor`, `callbackContext`, `check`, `isSuccess`,
`successLevel` and `messageId`, on a client that owns the weapon, the Keeper's
where the roller does not. Without Effect Macro no script runs and the hooks
still fire; `static/system.json` recommends Effect Macro and does not require
it.

<!--
(diary decision 2026-12-06: on-hit behaviour through Effect Macro)
(diary decision 2026-12-06: a ranged hit announced for each shot that hit)
(diary decision 2026-12-06: the check's result through its callback)
(diary decision 2026-12-06: a weapon's fumble through Effect Macro)
(diary decision 2026-12-06: Effect Macro recommended, not required)
-->

The Burn weapon property is the system's own rule, as Impale's is, and needs no
script: the fork listens to its own `weaponHitCoC7`, asks the target's owners
for Luck through a check link whose callback is the weapon, sets a target that
fails alight with Foundry's `burning` status, and burns it at its turn starts
from a CoC7 Combat document's `_onStartTurn`, on the active Gamemaster's client.
Its rules are in `.hh/docs/flame-pistol.md`. Burn's Luck requests carry a
context of their own, `burn-<amount>-<actor uuid>`, never a bare uuid, so a
weapon script matching one does not act on Burn's result. Whether a target can
burn is the Keeper's call, who removes Burning from one that cannot. Two
`game.CoC7` helpers give scripts the same fire: `setAlight(actor, amount)`
lights an actor not already burning, its first burn `amount`, and returns
whether it did; `requestBurnLuck({ actor, weapon, amount })` whispers the
actor's owners Burn's Luck request with the weapon as its callback, and returns
whether it did; with no weapon there is no request.

<!--
(diary decision 2026-12-06: the Burn property built into the system)
(diary decision 2026-12-06: the turn-start burn in the Combat document)
(diary decision 2026-12-06: the burn's amount carried in the check's context)
(diary decision 2026-12-06: flammability left to the Keeper)
-->

The `hh-items` compendium, built from `compendiums/en-hh-items.yaml` and shipped
with the fork's release beside upstream's packs, holds the fork's example items.
Its Flame Pistol uses each of these features and is described in
`.hh/docs/flame-pistol.md`; the copies already in the operator's worlds are left
as they are.

<!--
(diary decision 2026-12-06: an hh-items pack shipped with the fork's release)
-->

## Branches

- `hh-main` is the fork's one working branch: upstream's latest release with the
  fork's commits on top. Each new upstream release is merged into it, with the
  fork's own tests as the check, and a release's source is kept by its tag.

<!--
(diary decision 2026-11-14: upstream releases merged into hh-main)
-->

- The fork's `develop` and `master` mirror upstream and are never changed.
- A pull request to upstream targets `develop`, so a branch going into one
  carries only its own commits, rebased onto `develop`. `actor-importer-types`
  is such a candidate: the importer commits alone on the 8.16 release.
- A pushed branch is never rewritten in place: rename it on GitHub, or push its
  tip as a new branch, then push the replacement under the old name.

Versions, releases and taking a new upstream release are in
`.hh/docs/releases.md`.

## Writing code

- The fork's own path-scoped rule `.claude/rules/coc7-foundryvtt-code.md`, the
  maintainer's style and where UI strings go, loads when a source file, template
  or language file is read or edited; read it before writing code.

<!--
(diary decision 2026-11-19: the fork's code style in a path-scoped rule)
-->

- The fork guards against a player's mistakes, not against a player who sets out
  to cheat: what a player can bring about only on purpose, such as by editing a
  chat card's data from the browser console, needs no defence.

<!--
(diary decision 2026-12-06: guarding against mistakes, not cheating)
-->

- Before every commit: `npx eslint --fix` on the changed files only (never the
  whole tree), then `git diff` to confirm only our lines changed and
  `.editorconfig` line endings and final newlines hold. `npm run eslint` and
  `npm test` run as commit checks, in `prek.toml`. cspell is not run: upstream's
  `cspell.json` sets up editors, and upstream runs it nowhere.

<!--
(diary decision 2026-12-05: cspell not run in the fork)
-->

## Tests

The tests are `test/**/*.js`: `node:test` files run by `npm test`, and the
helpers they share. Everything else is mainline code.

<!--
(diary decision 2026-11-14: test file globs)
-->

## Glossary

Terms used only in this project; shared terms are in the `glossary` rule.

- **Upstream**: the Miskatonic-Investigative-Society CoC7 repository, the
  `upstream` remote, whose releases the fork merges.
- **`.hh.<build>` release**: a fork release, versioned as the CoC7 release it
  carries, then `hh` and a build number, such as `8.16.hh.8`.
