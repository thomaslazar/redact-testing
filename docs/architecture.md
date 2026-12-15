# Redact architecture

How the code is organised. Keep it in step with the code. Game rules and numbers are in
`game-design.md`.

## Rule and UI split

Rule modules are pure: no DOM, no storage, no clock. The UI passes `now` in, renders, animates
and saves. Randomness is seeded through `src/rng.js` (no `Math.random` in `src/`). Content is
data in `src/data/`, and all visible text is in `lang/` (data refers to text by key), except
text adapted from the SCP Wiki, which is in `scp/lang/`.

## SCP text and the language merge

`scp/` holds everything taken or adapted from the SCP Wiki, under CC BY-SA 3.0:
`scp/LICENSE.md`, `scp/CREDITS.md` (one credit per article) and `scp/lang/en.json`,
`scp/lang/de.json` (anomaly names, classes, file sections, test names and logs). The rest of
the code base stays PolyForm Noncommercial. `loadLang` in `src/i18n.js` merges, later wins:
`lang/en.json`, `scp/lang/en.json` (together the English fallback), then `lang/<code>.json`,
then `scp/lang/<code>.json`. A key may live in only one of the two folders; the lang test
checks both, and that every scp key is used.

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
| `src/data/ops.js` | staff (hire, salary, arrival), staff cap, D-class batch and requisition prices |
| `src/data/anomalies.js` | anomaly table: class, cell, allowance, fee, study, file sections, tests and outcomes (append only: indexes seed outcomes) |
| `src/ops.js` | pure operations rules: hire, requisition, assign, guard posts and coverage, `occupancy`, payday, intake and transfer, tests, file reading, `advance`, `validOps` |
| `src/data/incidents.js` | incident table: chance per hour, costs and outcomes, memo keys per kind |
| `src/incidents.js` | pure incident rules: `roll` (one site hour's incidents), `validIncident` |
| `src/report.js` | pure site report: `report(before, after, cappedMs)` and `shouldReport(awayMs)` |
| `src/time.js` | `elapsed` and `catchUp`: the 24-hour cap and clock-jump rule |
| `src/save.js` | save document, `validSave`, `migrate`, save codes, backup counter |
| `src/store.js` | `IdbStore` and `MemoryStore`, `loadSave`, `commit` with `.prev`, `wipe` |
| `src/lock.js` | one tab at a time (Web Lock, or BroadcastChannel fallback) |
| `src/i18n.js` | language loading and `t()` with `{placeholders}` |
| `src/platform.js` | install state, persistent storage, share and download files |
| `src/rng.js` | seeded PRNG |
| `src/ui.js` | shell: title, settings, install warning, saves, tick loop |
| `src/siteview.js` | renders the HUD, the site grid and its actions, plan mode (draft grid, summary bar), and the one bottom sheet; exports small DOM and time helpers |
| `src/opsview.js` | operations sheets through siteview's sheet: administration, visitor entrance, delivery bay, a held cell, the file, quarters, D-class blocks, labs and security posts |
| `src/reportview.js` | the site report screen, and `memo`, the memo line of an incident record (also used by Administration) |
| `scp/` | CC BY-SA 3.0 SCP text: `LICENSE.md`, `CREDITS.md`, `lang/` |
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

The testing build's site screen also has +1 h and +1 day buttons next to the level picker. They
advance site time (`ops.advance`) without touching the wall clock, so timers, payday and the
D-class batch can be checked at once. The release never shows them.

## iPhone status bar

`index.html` sets `apple-mobile-web-app-status-bar-style` to `black`, not `black-translucent`.
With `black-translucent` the installed app draws under the status bar, and iOS 26 lays its
Liquid Glass edge blur over the top of the page; the app also launches one status bar short,
leaving a dark band at the bottom. With `black` the page starts below an opaque bar and fills
the screen. iOS reads this tag only when the app is added to the Home Screen, so a change needs
a reinstall (export the save first: removing a Home Screen app deletes its storage).
Even with `black`, iOS 26 blurs the top edge unless an opaque, full-width fixed or sticky element
sits there: `#topbar` in `index.html` is a thin strip in the page colour for that, and the
file's pinned Close does the same job inside the file.
`viewport-fit=cover` and the `env(safe-area-inset-*)` paddings stay for landscape and the home
indicator.

## Save schema v4

One document per slot (`main`, plus `main.prev` and `main.bad`), stored in IndexedDB database
`<PREFIX>saves`:

```
{ v: 4, id, created, saved, real, seed, sessions, backedUp,
  site: { t, funding, dug: { '-2': null | t }, rooms: [{ id, type, depth, x, y, done, moved? }], next,
          research, reqs, sn,
          staff: [{ id: 's<n>', kind: 'researcher' | 'security' | 'dclass', code, rank: 1, at: anomaly | room | null, arrive, hurt: null | t }],
          held: [{ anomaly, room }],
          tests: [{ anomaly, test, staff, dclass: [staff id], done }],
          files: { [anomaly]: { read: [section id], studied, runs } },
          log: [{ t, anomaly, test, outcome }],
          incidents: [{ t, kind: 'fault' | 'unrest' | 'accident' | 'hug', room, covered, lost: [staff id], hurt: [staff id], anomaly? }] },
  plan: null | { rooms: [{ id, type, depth, x, y }], next },
  flags: {} }
```

- `research` is the research balance; `reqs` the D-class requisitions since the last daily
  batch; `sn` the next staff serial (`s<n>`, `n < sn`). A staff `code` (1000 to 9999) is
  seeded by `doc.seed` and the serial. `arrive` is the site time a hire arrives; `at` the
  anomaly a researcher studies, or the security room (guard post) a guard stands at. `hurt` is
  the site time a hurt person is fit again, or `null`; nobody heals by event, `able` compares
  it with `t`.
- `incidents` keeps the last 50 incident records, newest last. `room` is the anomaly's cell
  (`fault`, `accident`, `hug`) or the D-class block (`unrest`); `covered` the coverage when it
  happened; `lost` the D-class removed, `hurt` the staff hurt; `anomaly` is set for all kinds
  but `unrest`. `advance` calls `roll` at every hour boundary, after tests finish and before
  study, with `rngFor(seed, 0x1c1d, t / HOUR)`; `ops.js` and `incidents.js` import each other
  and only call across that cycle at run time.
- `held` maps an anomaly to its cell room; `tests` are running tests, due at `done`.
- `files` is kept after a transfer out. `studied` counts the study research paid for the
  anomaly; `runs` counts finished tests and seeds the next outcome. `log` keeps the last 50
  entries; the text comes from the outcome's `logKey` in `src/data/anomalies.js`.
- `validSave` calls `validOps` (in `ops.js`) after `validSite`: known anomalies in their own
  cell type, unique staff ids below `sn`, researchers assigned only to held anomalies, guards
  only to a finished or relocating `security` room and at most 2 per post, `hurt` `null` or a
  time, at most 50 incidents with a known kind and valid fields, tests
  with a known test id, a present assigned researcher and their number of distinct present
  D-class, file sections that exist, log entries with known outcomes. It never throws.
- Migration 2 to 3 adds the new site fields, empty.
- Migration 3 to 4 adds `hurt: null` to every staff record and `incidents: []` to the site.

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

`catchUp` moves the clock through `advance(site, ms, seed)` in `ops.js`, which steps from event
to event instead of jumping: the next event is the earlier of the next site-hour boundary and
the earliest test `done`. Clock boundaries count in `(t, t + ms]`; a test is due once
`done <= now`, so a rushed test (due now) finishes on the next advance, even `advance(site, 0)`.
At one instant the order is: tests done, incidents (hour), study (hour), payday (day), D-class batch (day). So
one advance of 24 hours equals 24 advances of one hour, and a test finishing at 10:30 frees its
researcher for the 11:00 study.

### Site report flow

`ui.js` has one synchronous `now()` that runs `catchUp` and hands its result to `absence`, so
whichever path catches up first (opening the game, coming back to the foreground, the tick, a
save) takes an absence exactly once. If `shouldReport` holds for the time away (at least
15 minutes of site time), `absence` keeps a `pending` report in memory: the site before the
absence and the real time the 24-hour cap dropped; a second absence before Continue widens the
same report. While the site screen is up, a pending report replaces it with `drawReport`
(`report(before, now, dropped)`); Continue clears it and draws the site. `pending` is never
saved, and the testing build's skip buttons advance the site through `act`, not `catchUp`, so
they never raise a report.

## Operations UI

`opsview.js` draws into the sheet of `siteview.js` through a small `ui` object (`doc`, `sheet`,
`live`, `clear`, `on`, `done`). An action from an operations sheet redraws the screen and opens
the same room's sheet again (`on`); transfer out closes it (`done`). Countdowns refresh every
second; when anything else a sheet shows changes (a test ends, a hire arrives, payday), the
sheet is drawn again (`ui.again`), keeping its scroll position and the focused button. A
sheet opened from another sheet keeps the first opener, so focus returns to the grid tile on
close. In plan mode, fixed rooms with operations and held cells open the same sheets from
`planSheet`. Quarters, D-class blocks, labs and security posts open an operations sheet once
built or while relocating (`occupancy` is not null): the count, the codes, and for a post its
guards and reach; the build sheet's actions (rush, demolish) or, in plan mode, the draft's
(move, remove) are passed in as `acts()`, made again on every draw because they carry their
own refreshers. Room tiles show the same occupancy as a short second line. Ops actions change
only `doc.site` and each `ctx.act` starts from the current doc, so they and a draft confirm or
discard never overwrite each other.
