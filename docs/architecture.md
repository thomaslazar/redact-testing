# Redact architecture

How the code is organised. Keep it in step with the code. Game rules and numbers are in
`game-design.md`.

## Rule and UI split

Rule modules are pure: no DOM, no storage, no clock. The UI passes `now` in, renders, animates
and saves. Randomness is seeded through `src/rng.js` (no `Math.random` in `src/`). Content is
data in `src/data/`, and all visible text is in `lang/` (data refers to text by key).

## Files

| File | Job |
|---|---|
| `index.html`, `style.css` | shell page and the blueprint look |
| `manifest.webmanifest`, `icons/` | PWA manifest and icons (`icons/icon.svg` is the source) |
| `sw.js` | network-first service worker with a `SHELL` list for offline |
| `src/channel.js` | `CHANNEL` and `PREFIX` for release or testing |
| `src/data/site.js` | grid, depths, start funding, dig, room definitions, fixed rooms |
| `src/site.js` | pure site rules: placement, connection, build, rush, demolish, dig, validation |
| `src/plan.js` | pure plan mode rules: draft edits, summary, confirm (`applyPlan`), `validPlan` |
| `src/time.js` | `elapsed` and `catchUp`: the 24-hour cap and clock-jump rule |
| `src/save.js` | save document, `validSave`, `migrate`, save codes, backup counter |
| `src/store.js` | `IdbStore` and `MemoryStore`, `loadSave`, `commit` with `.prev`, `wipe` |
| `src/lock.js` | one tab at a time (Web Lock, or BroadcastChannel fallback) |
| `src/i18n.js` | language loading and `t()` with `{placeholders}` |
| `src/platform.js` | install state, persistent storage, share and download files |
| `src/rng.js` | seeded PRNG |
| `src/ui.js` | shell: title, settings, install warning, saves, tick loop |
| `src/siteview.js` | renders the site grid and its actions, and plan mode (draft grid, summary bar) |
| `lang/` | `languages.json`, `en.json`, `de.json` (flat keys) |
| `tools/serve.py` | local server on port 8083 with `Cache-Control: no-store` |
| `tools/mark-testing.mjs` | rewrites a collected site dir into the testing build |
| `tests/` | `node --test` unit tests and `fixtures/` saves |

New files under `src/` also go into `SHELL` in `sw.js` and, if new top-level, into the copy step
of `.github/workflows/pages.yml`.

## Channels and the testing build

`src/channel.js` exports `CHANNEL` (`release` or `testing`) and `PREFIX` (`redact-` or
`redact-test-`). Every localStorage key, IndexedDB database, Web Lock, BroadcastChannel and cache
name starts with `PREFIX`. Both builds share the `thomaslazar.github.io` origin, so saves,
language choice, lock and caches never mix.

The release `sw.js` deletes only old `redact-` caches and never `redact-test-` ones.

The workflow collects the site files and, when it runs in `thomaslazar/redact-testing`, runs
`node tools/mark-testing.mjs _site`. That sets `CHANNEL = 'testing'`, the cache prefix, the
names "Redact Testing", and the red icons in `icons/testing/`. The title screen and install card
show a TESTING mark.

## Save schema v2

One document per slot (`main`, plus `main.prev` and `main.bad`), stored in IndexedDB database
`<PREFIX>saves`:

```
{ v: 2, id, created, saved, real, seed, sessions, backedUp,
  site: { t, funding, dug: { '-2': null | t }, rooms: [{ id, type, depth, x, y, done, moved? }], next },
  plan: null | { rooms: [{ id, type, depth, x, y }], next },
  flags: {} }
```

- `plan` is the plan mode draft, or `null` when no plan is open. Draft rooms keep their site
  id (`r<n>`) or get a draft id (`n<k>`, `k < plan.next`). A site room missing from the draft
  is removed on confirm, so while a draft is open the UI offers no normal build or demolish
  (rush and excavation stay). `validPlan` checks an imported draft against its site: known
  types, matching ids, grid bounds, no overlap, fixed rooms unchanged.
- Migration 1 to 2 adds `plan: null`.

- `real` is the last seen real time in ms; `site.t` is site time in ms.
- `moved` is optional, only ever `true`: plan mode sets it on a relocated room so the refund stays
  half (`refund` in `site.js`). No migration needed.
- `done` and `dug['-2']` are site-time ms when the work finishes.
- Rooms are stored by `type` id. A removed or renamed room id needs a migration.

Migration rule: every schema change bumps `CURRENT`, adds `MIGRATIONS[from]` (a function
`doc => doc at from + 1`) using frozen literals, never live data, and ships with a fixture save
in `tests/fixtures/saves/` and a test. `migrate` throws `bad` for unknown or invalid saves and
`newer` for saves from a newer game.

`commit` copies the current main to `.prev` before writing, but never replaces a good `.prev`
with a corrupt main (it goes to `.bad`). `loadSave` falls back to `.prev`. Save codes are
`RD1.` plus deflated, base64url JSON, for export and import. The UI reminds the player to back
up after five sessions without one.

## Time model

All times are ms. `site.t` only grows. `elapsed(last, now)` is `min(CAP_MS, max(0, now - last))`,
with `CAP_MS` of 24 hours. `catchUp(doc, now)` advances `site.t` by `elapsed(doc.real, now)` and
sets `real` to `now`, so a backwards clock jump applies no time and time resumes from the
corrected clock. The same function runs at app start and on the per-second tick, so a frozen tab
also gets at most 24 hours. The UI saves on actions and when the page is hidden, not on every
tick.

Room state is derived: built means `done <= site.t`; level -2 is open when `dug['-2'] <= site.t`.
