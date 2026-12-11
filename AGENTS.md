# Redact: agent notes

Redact is a single-player management game set in an SCP-style world: you run an
underground containment site, take in anomalies, staff it, run tests and survive breaches.
Tagline: "Isolate. Study. Redact." Installable, offline-capable PWA for phones, deployed to
GitHub Pages. Fifth game after Kiln (`../kiln`), Splice (`../Splice`), Override
(github.com/thomaslazar/override) and Farreach (`../Farreach`, shelved); look at them
before building plumbing from scratch.

This file holds development facts only: commands, files, conventions, rules. Game design and
architecture go in dedicated files under `docs/`.

Read before changing behaviour:
- `docs/game-design.md` (rules, numbers, what is built per milestone), `docs/architecture.md`
  (files, channels, save schema, time model) and the spec under `docs/superpowers/specs/`.
- `CONTRIBUTING.md`: code, copy and commit conventions. Follow them.
- `tmp/HANDOVER.md` (gitignored) is the original naming-session brief; its content now lives
  in the docs above.

## Status

Milestone 1 (site building) is built on `feat/m1-site`: shell, save layer, a three-level site
with rush, demolish and excavate, a real-time clock capped at 24 h away, and two channels
(release `redact`, testing `redact-testing`). Not built yet, in order: SCP-999 with staff and
tests (funding income), incidents and the site report, SCP-049 and SCP-106 with breach cards.
See `docs/game-design.md`. Release `master` is pushed only on the owner's go-ahead; the testing
repo takes the work branch freely during a plan.

## Stack (same as the siblings)

- Vanilla HTML, CSS and ES modules. No frameworks, no dependencies, no build step.
- Game rules in pure modules (no DOM, no storage); the UI renders, animates and saves.
- Everything random is seeded (`mulberry32`/`hash` style PRNG). No `Math.random` in game logic.
- Content (anomalies, rooms, staff, events) is data-driven, so numbers are easy to tweak.
- All visible text in `lang/` (`languages.json`, `en.json`, `de.json`; flat keys with
  `{placeholders}`), checked by a lang test. Never put visible text in code.
- Self-hosted fonts with their OFL license. No third-party requests anywhere.
- PWA: `manifest.webmanifest`, network-first `sw.js` with a `SHELL` list, icons rendered
  from `icons/icon.svg`. `.github/workflows/pages.yml` runs `node --test`, then deploys.
- State-heavy game: copy Farreach's save layer, not the arcade siblings' whole-state
  `localStorage` saves. Versioned schema from day one, `SaveStore` interface over IndexedDB,
  migrations tested against fixture saves, a `.prev` copy, export and import.
- Farreach also has reusable pieces: `src/i18n.js`, `src/store.js`, `src/save.js`,
  `src/lock.js` (one tab at a time), `src/platform.js`, `tools/serve.py`, the shell (title,
  settings, install warning). Splice and Override have generated music (`src/music.js`,
  `src/audio.js`), play logs and a balance bot (`tools/sim.mjs`).
- Kiln (`../kiln`): PWA and GitHub Pages basics; endless content that never leaves the player
  stuck through bad luck.
- Override (github.com/thomaslazar/override): pre-level gear, a shop that keeps gear scarce,
  difficulty that eases after repeated fails, a 30-level chapter sawtooth.

## Commands

- Run: `python3 tools/serve.py` on port 8083 (sends `Cache-Control: no-store`) and open http://localhost:8083/. `file://` does not work
  (ES modules). Avoid ports 8000, 8080, 8081 and 8082: the siblings' service workers
  control them.
- Test: `node --test` (not `node --test tests/`).
- Balance: a `tools/sim.mjs` once there are rules worth simulating (not yet).

## Working rules

- Every `localStorage` key, IndexedDB database and cache name starts with `redact-`; the
  GitHub Pages origin is shared with the siblings, and `sw.js` must only delete `redact-`
  caches.
- Browser checks (Playwright) run on the owner's Mac and are audible once music exists: mute
  music before any check that is not about music, and close the browser when done.
- Conventional Commits. Ask before committing unless the owner has said otherwise for the
  current work. Work happens on one branch per plan, merged into `master` locally; no pull
  requests. The process:
  - A brainstorm that leads to a spec, plan and implementation runs on its own branch.
  - The owner tests that branch, and it is iterated on (fixes and additions on the same branch)
    until the owner is content.
  - **Merge into `master` only on the owner's go-ahead.**
  - **Never push to origin without the owner's go-ahead for that push.** Exception: during a
    plan, the current work branch may be pushed freely to the testing repository
    `thomaslazar/redact-testing` (its `master`), which deploys the marked testing build.
- **No attribution of any kind.** Never add `Co-Authored-By:` trailers or "Generated with"
  lines (Claude, Claude Code or any other tool) to commits, PR bodies, issues or docs.
- No em-dashes in UI copy or docs. Use typographic apostrophes (’) in visible text.
- Licensing (see `tmp/HANDOVER.md`): code is PolyForm Noncommercial 1.0.0 like the siblings.
  Anything taken or adapted from the SCP Wiki or other CC BY-SA games is CC BY-SA 3.0: keep
  it in its own folder with its own license file and credit each article and author. Never
  use the original SCP-173 image or any SCP with a non-standard license.
- Genre borrowing only: do not reuse names, art, layout or look from Fallout Shelter or any
  other existing game.
- Once code exists: keep an architecture doc under `docs/` in step with it; game rules and
  decisions go in `docs/game-design.md`; technical designs in a spec under
  `docs/superpowers/specs/`. New site files go into the deploy workflow's copy step and, if
  needed offline, into `SHELL` in `sw.js`.
