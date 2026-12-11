---
paths:
  - "test-live/**"
---

# Writing live tests

How a live test file is built; what the live tests cover and when they run are
in `CLAUDE.md`.

Each file makes one `fvtt js` call that runs all its scenarios, but for the one
for a world without Effect Macro, which makes more, since a module switched off
takes a reload of the page, which ends a call, and those for no Keeper
connected, which make three for the whole file: a Keeper's call runs each
scenario's setup, a call with the players and no Keeper, which refuses to start
where a Gamemaster is connected, runs each one's play, and a Keeper's call, made
whatever the play call did, reads what a player cannot and removes what the
scenarios made. `node:test` asserts what each scenario saw. A scenario acts as a
person does, on the sheet control or card button: a click, typing and a key are
the browser's own input, through `fvtt js`'s `clickAs`, `fillAs` and `pressAs`,
never forced and never an input made in page code; a choice in a dropdown and a
file go through its `selectAs` and `setFilesAs`, whose `input` and `change`
events Playwright sends from script, untrusted, which the fork's handlers read
at once. A scenario enters below the control only where the file or
`test-live/lib/page.js` says why. The pages `fvtt js` opens do not draw the
canvas, as foundry-dev's `fvtt` arranges for every call, and the tests add no
stop of their own: canvas animations, such as a token's movement, still run, and
a scenario whose rule is about something drawn calls `canvas.app.render()`
itself.

<!--
(diary decision 2026-12-07: one fvtt js call for each live test file)
(diary decision 2026-12-07: three fvtt js calls for a no-Keeper file)
(diary decision 2026-12-07: where a live test reaches below the control)
(diary decision 2026-12-07: targeting left as setTarget in the live tests)
(diary decision 2026-12-07: the live tests click through clickAs)
(diary decision 2026-12-10: the live tests type, choose and pick files through
fvtt js)
(diary decision 2026-12-07: the live tests leave the canvas's drawing to fvtt js)
-->
