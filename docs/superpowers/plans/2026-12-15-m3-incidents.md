# M3: incidents, security and the site report Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The third playable milestone: small incidents happen on their own (also while away) and resolve against security coverage; security staff guard posts; staff can be hurt; opening the game after an absence shows a site report of what happened.

**Architecture:** Extend the pure rules in `src/ops.js` (security staff, health) and add `src/incidents.js` (hourly seeded rolls and resolution, called from `ops.advance`) with its table in `src/data/incidents.js`. A pure `src/report.js` compares the site before and after a catch-up. UI: security post sheet and hiring in `src/opsview.js`; the report screen in `src/reportview.js`, shown by `src/ui.js`. Save schema v4.

**Tech Stack:** Vanilla ES modules, `node --test`, no dependencies.

**Spec:** `docs/superpowers/specs/2026-12-11-first-version-design.md` (sections 6, 8, 11 incidents part, 12, 16). Current rules: `docs/game-design.md`, `docs/architecture.md`.

## Global Constraints

- Rule modules are pure: no DOM, no storage, no clock, never mutate their input. Randomness only through `src/rng.js` (`rngFor(...)`), seeded from `doc.seed`. No `Math.random` in `src/`.
- All visible text in `lang/en.json` + `lang/de.json` (SCP-derived text in `scp/lang/`). No em-dashes. Typographic apostrophes (’). German quotes „…“, gender-neutral German. The lang test must pass; every rule reason has an `err<Reason>` key (extend the test's file list to `incidents.js`).
- Tone: clinical Foundation style; dry humour in routine paperwork (incident memos, report lines). Never jokey about deaths or injuries to named staff.
- One site day is one real day. `MIN = 60000`, `HOUR = 3_600_000`, `DAY = 86_400_000`.
- Determinism: one `advance` of 24 h equals 24 advances of 1 h (existing test must keep passing with incidents on).
- iPhone top edge (AGENTS.md): any new screen that covers the top edge needs an opaque, full-width fixed or sticky element there; the report screen is a normal `#app` screen and gets this from `#topbar`.
- Every new file under `src/` goes into `SHELL` in `sw.js`.
- Conventional Commits, no attribution lines.

## Decisions (builder calls, write them into `docs/game-design.md`)

- **Security staff:** a staff kind `security`. Hire 120 funding, salary 50/day, arrives after 60 min, needs a staff bed (quarters). The staff cap counts researchers and security together. Rank stays 1 (training is M4).
- **Guard posts:** a guard is assigned to a built `security` room (`at` = room id; researchers keep `at` = anomaly id). Up to 2 guards per post. Assigning needs the guard present and not hurt.
- **Coverage:** a room is covered when a post on the same level with at least one able guard (present, not hurt) has a tile within Manhattan distance 2 of any of the room's tiles. Pure `covered(site, roomId) -> boolean`.
- **Health:** every staff record gets `hurt` (site time the person is fit again, or `null`). Hurt staff do not study, guard, run tests or get assigned; payday still pays them. Healing needs no event: `able(site, s) = present(site, s) && !(s.hurt > site.t)`.
- **Incidents** roll once per site hour, at the hour boundary, after tests finish and before study. Seed: `rngFor(seed, 0x1c1d, hourIndex)` where `hourIndex = t / HOUR`. Table (first guesses, per hour):
  - `fault` (containment fault): each held anomaly's cell, chance by class `safe 0.004`. Covered: repair 40 funding. Uncovered: repair 120 funding.
  - `unrest` (D-class unrest): each built `dblock` with D-class present, chance `0.002 × D-class present`. Covered: one guard of the covering post hurt for 12 h with chance 0.25, nothing else. Uncovered: one D-class lost.
  - `accident` (lab accident): each running test, chance 0.02. Its researcher is hurt for 12 h (the test still finishes). Coverage does not matter.
  - `hug` (SCP-999 leaves its cell to greet staff): chance 0.01 while SCP-999 is held. No cost either way; covered: back in its cell in minutes, uncovered: the next hour's study of SCP-999 is lost (staff were busy being hugged). Dry humour memo.
  Funding may go negative from repairs (like payday). Costs and memos per outcome come from `src/data/incidents.js`.
- **Incident record:** `site.incidents` (newest last, capped at 50): `{ t, kind, room, covered, lost, hurt }` (`lost`: D-class ids removed, `hurt`: staff ids hurt). Report lines are built from these.
- **Site report:** shown when the game opens or comes back to the foreground and the catch-up advanced site time by at least 15 minutes. Shows: time away (and a line when the 24 h cap cut it short), funding and research change, D-class arrived and lost, staff arrived, tests finished (their log lines), incidents (memo lines), staff hurt. "Nothing to report" memo when the lists are empty. One Continue button to the site. Not stored in the save (a reload during the report loses it; fine).
- **Report window:** `report(before, after, cappedMs)` lists `tests` log entries and `incidents` with `before.t < t <= after.t`; changes are differences of the two sites. D-class lost = lost in tests + lost in incidents within the window.
- **Occupancy at a glance (owner request):** every room tile shows what is in it without tapping: quarters and D-class blocks `n/beds` (beds are pooled; people are counted into rooms in room-id order, a display split only), security posts `guards/2`, a lab the number of running tests, cells the held anomaly (as now). The room's sheet repeats it and lists who is there (codes). Pure `occupancy(site, roomId) -> { n, of, who: [ids] } | null` in `src/ops.js`.
- **No standing orders, upgrades or training in M3.** They spend research and arrive with M4.

## Review Focus

1. Long absences: incidents rolled during a 24 h catch-up must match 24 single hours exactly (same seed stream, same order). Test.
2. Hurt staff: a hurt researcher stops studying and cannot start a test; a hurt guard stops covering; both recover at `hurt` without any event. Test with an advance across the heal time.
3. Removing things under people: demolishing or moving (plan mode) a security post with guards assigned unassigns them (they stay staff); a transferred-out anomaly's cell stops producing `fault` and `hug`. Test.
4. Save import: a v4 save with a guard assigned to a room that is not a built `security` room, a `hurt` that is not a safe integer or null, or an incident with an unknown kind is refused by `validSave` (never throws).
5. Report edges: an away time of 0 to 14 min shows no report; a capped 3-day absence says so; a new site shows no report. Test the pure `report` and `shouldReport(awayMs)`.

---

### Task 1: Security staff, posts, coverage, health, save v4

**Files:**
- Modify: `src/data/ops.js`, `src/ops.js`, `src/save.js`, `src/site.js` (remove/move of a staffed post), `src/plan.js` (confirm unassigns guards of removed or moved posts), `tests/ops.test.mjs`, `tests/save.test.mjs`, `tests/plan.test.mjs`, `tests/fixtures/saves/` (a v3 fixture migrating to v4), `docs/architecture.md` (schema v4)

**Interfaces:**
- Produces in `src/ops.js`: `STAFF.security` data (`hire: 120, salary: 50, mins: 60`); `whyNotHire(site, kind)` and `hire(site, seed, kind)` with `kind` `'researcher' | 'security'` (default `'researcher'` so old callers keep working); `able(site, s) -> boolean`; `guard(site, staffId, roomId | null) -> site` (errors `missing`, `arriving`, `hurt`, `full`); `covered(site, roomId) -> boolean`; `posts(site) -> [{ room, guards: [ids] }]`.
- Save v4: `MIGRATIONS[3]` adds `hurt: null` to every staff record and `incidents: []` to the site. `validOps` checks both (guard `at` is a built-or-moved `security` room id; incidents checked in Task 2, here only `Array.isArray` and length ≤ 50).
- Study, test start and `assign` use `able` instead of `present`; `assign` fails `hurt` for a hurt researcher.

- [ ] **Step 1:** Tests: hire security needs a bed and counts toward the cap with researchers; `guard` errors; a third guard on a post fails `full`; `covered` true at distance 2, false at 3 and on another level, false when the only guard is hurt or still arriving; a hurt researcher adds no study and cannot start a test, and studies again after `hurt`; payday pays security salaries; demolishing a post or moving it in a confirmed draft unassigns its guards; v3 fixture migrates to v4; `validSave` refuses the bad v4 saves from Review Focus 4 (guard, hurt). Run `node --test`: FAIL.
- [ ] **Step 2:** Implement. Add `errHurt` and any new reason keys to both language files.
- [ ] **Step 3:** `node --test`: PASS. Commit `feat: add security staff, guard posts, coverage and health`.

### Task 2: Incidents

**Files:**
- Create: `src/incidents.js`, `src/data/incidents.js`, `tests/incidents.test.mjs`
- Modify: `src/ops.js` (call the hourly roll inside `advance`; `validOps` checks incident records), `lang/en.json`, `lang/de.json` (memo text per kind and outcome), `tests/lang.test.mjs` (add `incidents.js` to the reason scan if it throws), `sw.js`

**Interfaces:**
- Consumes: `covered`, `able` from Task 1.
- Produces in `src/incidents.js`: `roll(site, seed) -> site` (runs at an hour boundary: decides and applies every incident for that hour, appends records, caps at 50). `INCIDENTS` in `src/data/incidents.js`: per kind `{ chance, covered: { cost, ... }, open: { ... }, memoKey: { covered, open } }` with the numbers in Decisions. Memo keys like `incFaultCovered`, `incFaultOpen`, `incUnrestCovered`, `incUnrestOpen`, `incAccident`, `incHugCovered`, `incHugOpen`; placeholders `{room}`, `{n}`, `{code}` as needed.
- Order inside `advance` at one instant: tests done, incidents (hour), study (hour), payday (day), batch (day).

- [ ] **Step 1:** Tests: with a seed and site where the chance is forced to 1 (pass a table override or pick a seed found by a helper loop in the test), each kind applies its covered and uncovered outcome; `fault` repair may push funding below zero; `unrest` uncovered removes one D-class, covered may hurt a guard; `accident` hurts the test's researcher and the test still finishes; `hug` uncovered skips the next study of SCP-999 only; no incidents for a transferred-out anomaly; the existing "24 h equals 24 × 1 h" test passes on a site with SCP-999, D-class, a running test and a post (extend it); same state twice gives the same incidents; `validSave` refuses an incident with an unknown kind. Run: FAIL.
- [ ] **Step 2:** Implement. Memos: clinical with dry humour (for example the hug memo: staff reminded that hugs are not an approved containment procedure). Hurt staff named by code (for example "Researcher 4127"), never joked about.
- [ ] **Step 3:** `node --test`: PASS. Commit `feat: add hourly incidents resolved against security coverage`.

### Task 3: The site report

**Files:**
- Create: `src/report.js`, `src/reportview.js`, `tests/report.test.mjs`
- Modify: `src/ui.js` (show the report after catch-up on open and on return to the foreground), `lang/en.json`, `lang/de.json`, `sw.js`

**Interfaces:**
- Consumes: `site.log` (test entries), `site.incidents`, staff records.
- Produces in `src/report.js`: `REPORT_MIN_MS = 15 * MIN`; `shouldReport(awayMs) -> boolean`; `report(before, after, cappedMs) -> { away, capped, funding, research, dclassIn, dclassLost, staffIn: [ids], hurt: [ids], tests: [entries], incidents: [records] }` (`capped` = real time beyond the 24 h cap that was dropped, 0 if none).
- `src/time.js` `catchUp` already returns `away`; `ui.js` needs the dropped real time too: return `dropped = max(0, now - doc.real - CAP_MS)` from `catchUp` (pure, add a test).
- `src/reportview.js`: `drawReport(root, rep, ctx)` renders the typewritten page (title "Site report", dated with `when(after.t)`), sections only when non-empty, numbers with sign, test lines via each entry's `logKey`, incident lines via memo keys, and a Continue button calling `ctx.done()`.

- [ ] **Step 1:** Tests for `report`: windows exclude entries at or before `before.t`; D-class lost counts tests and incidents; arrivals list staff whose `arrive` falls in the window; `shouldReport` false under 15 min; `capped` from a 3-day absence. Test `catchUp` `dropped`. Run: FAIL.
- [ ] **Step 2:** Implement. In `ui.js`: on start (`startSession` catch-up) and on `visibilitychange` back to visible, keep the doc before catch-up; if `shouldReport`, hold the report and show it when the site is next shown (on Continue from the menu, or at once if the site is open). A browser check at 390×844: open, use the testing `+1 day` button does not produce a report (it is not an absence); simulate an absence by setting `doc.real` back 3 hours in the save (export, edit, import is fine) and reopening.
- [ ] **Step 3:** `node --test`: PASS. Commit `feat: add the site report after an absence`.

### Task 4: Operations screens for security, health and coverage; docs

**Files:**
- Modify: `src/ops.js` (`occupancy`), `tests/ops.test.mjs`, `src/opsview.js`, `src/siteview.js` (security posts, quarters, D-class blocks and labs open an ops sheet; tiles show occupancy), `lang/en.json`, `lang/de.json`, `docs/game-design.md` (M3 rules and status), `docs/architecture.md` (new files, schema v4, report flow), `style.css` if needed

**Interfaces:**
- Consumes everything above.

- [ ] **Step 1:** Occupancy (Decisions): `occupancy` in `src/ops.js` with tests in `tests/ops.test.mjs` (pooled split in room-id order, a moved room still counts, an unbuilt room is `null`); tiles show the short count, sheets show the count and the codes. Then: visitor entrance: hire researcher and hire security (each with cost and reason). Staff list shows kind, code, assignment and "hurt until …" with `when(hurt)`. A built security post opens a sheet: guards assigned (n of 2), assign and unassign each able guard, the rooms it covers on this level. A held cell's sheet says whether it is covered. Administration shows salaries for both kinds. Recent incidents: the last 5 in the Administration sheet.
- [ ] **Step 2:** Browser check at 390×844 with the local testing build (`node tools/mark-testing.mjs` on a copy, served on a spare port): hire a guard, assign to a post next to SCP-999, check coverage text, skip a day, read incidents in Administration. No console errors.
- [ ] **Step 3:** Docs: game-design status line (M3 built on `feat/m3-incidents`), M3 rules from Decisions, milestones list; architecture: files, schema v4, report flow. `node --test`: PASS. Commit `feat: add security, health and incident screens`.
