# Redact game design

The rules, decisions and plans for the game, in one place. Update it whenever a rule or
decision changes. The full reasoning is in
`superpowers/specs/2026-12-11-first-version-design.md` (the spec). Lines marked *(call)*
there were proposed by the agent and not objected to.

Status: milestone 1 (site building), plan mode and milestone 2 (SCP-999, staff, study and
tests) are built and merged into `master`. Milestone 3 (security, health, incidents and the
site report) is built on `feat/m3-incidents`. Everything else below is designed and not built
yet. Each section says which. Numbers are first guesses, to be tuned
by play.

## Pillars

- **Preparedness.** In the SCP world things go wrong. The game is about how ready your site
  is when they do. Building, staffing and research feed it; breaches and incidents test it.
- **Short sittings on a phone.** Read the report, act, prepare, close. A few minutes.
- **Coming back pays, staying away never ruins you.** Time runs while closed, up to 24 hours.
- **Each anomaly behaves differently** in tests, incidents and breaches.
- **A site that keeps growing** while it is fun, refreshed by new content in new versions.

Not wanted:
- snap decisions against a timer; nothing needs fast reactions;
- a breach that cannot be put down; the phone must be pocketable at any moment;
- a meter-feeding chore loop (food, power, water to top up);
- looking like Fallout Shelter, UFO: Enemy Unknown or any other game: genre and ideas only.

Tagline: "Isolate. Study. Redact." Redaction bars are the house style. "Need to Know" is
the name for odds hidden behind unread file sections.

## The loop

```
  funding ──build, hire──▶ site (rooms, staff)
     ▲                          │
     │                    take in anomalies
  allowance                     │
  per anomaly ◀── hold ── anomaly in a cell
                                │
                      study and test orders
                                │
                  research, file sections read
                                │
           upgrades, protocols, better staff ──▶ preparedness
                                                      │
                         incidents and breaches test it
```

Built in M1 and M2: the site, funding from allowances, staff, routine study, test orders and
the file. Upgrades, protocols, incidents and breaches arrive with the milestones below.

## Milestones (spec section 16)

1. **M1, built:** shell, save layer, an empty site with building, real-time clock. Plan mode
   and the level dropdown were added on top.
2. **M2, built:** SCP-999 with researchers and D-class, routine study and test orders, the
   anomaly file, funding income (daily allowance minus salaries), save schema v3.
3. **M3, built:** security staff and guard posts, coverage, health, hourly incidents, the site
   report after an absence, occupancy on room tiles, save schema v4.
4. Not built: SCP-049 and SCP-106 with breach cards.

## The site

Built (M1).

- **Levels.** Surface (depth 0), level -1 (open at the start) and level -2 (must be dug).
  Each is a top-down grid of 6 x 6 tiles. One level is shown at a time.
- **Elevator.** One pre-built elevator tile at (2, 2) on every level. Everything connects to
  it. Upgrades (blast door, lockdown, checkpoint) are not built.
- **Connection.** A room must touch the elevator or a connected room through a tile edge.
  The corridor is a cheap 1 x 1 room type.
- **Placing.** A room goes on free tiles inside the grid, on a level that is open, in a zone
  that allows it, linked to the elevator, with enough funding. A 2 x 2 vault must fit fully.
- **Demolish.** Refused if it would cut off another room, or if the room is fixed. A finished
  room refunds half its cost (rounded down); an unfinished one refunds all of it. A relocated
  room (see plan mode) counts as finished for this, even while it is relocating.
- **Rush.** Any build, and the dig, can be finished at once for funding. The price is
  `ceil(minutesLeft / 2)`, minimum 1.
- **Excavate.** Level -2 costs 800 funding and takes 240 minutes. Rooms can go there once dug.
- **Room jobs (M2).** Quarters give staff beds, the D-class block D-class beds, offices raise
  the researcher cap, a lab allows tests, a cell holds an anomaly. Administration, the visitor
  entrance and the delivery bay open the operations sheets. Security posts and corridors do
  nothing yet.
- **Occupied rooms.** A cell holding an anomaly cannot be demolished, moved or removed in plan
  mode. Removing a bed room is refused if beds would drop below the people who need them, both
  directly and on plan confirm.

### Plan mode

Built. Spec: `superpowers/specs/2026-12-11-plan-mode-design.md`.

- A Plan button next to the level picker opens a draft: a copy of the layout, kept in the save
  until confirmed or discarded. Levels can be switched while planning.
- In the draft the player adds rooms, moves rooms (also to another level their zone allows)
  and removes rooms. Fixed rooms cannot be moved or removed. While editing, only overlap, grid,
  zone and open-level rules apply; the connection rule and funding are checked on confirm.
- The grid shows the draft: new rooms dashed, moved rooms double-lined, removed rooms faint
  and crossed out, rule breaks in red. A summary shows new rooms + relocation - refunds = net
  and why Confirm is off.
- **Relocation** of a finished room costs a quarter of its price and a quarter of its build
  time, both rounded up (`ceil(cost / 4)`, `ceil(mins / 4)`). The room is under construction
  until then and can be rushed. Moving a room still being built is free and keeps its time. A relocated room is marked
  `moved` and keeps the half refund when removed, so moving it first never saves money.
- **Confirm** needs every draft room linked to its level's elevator, a change from the site,
  and funding for the net. New rooms start building, moved rooms start relocating, removed
  rooms pay the demolish refund, and the net is charged at once. Prices follow the site at the
  moment of confirming. **Discard** drops the draft.
- Site time runs while planning. Rush and excavation still work; the normal build sheet and
  demolish are not offered while a draft is open.
- Operations go on while a draft is open. Administration, the visitor entrance, the delivery
  bay and held cells cannot change in a draft, so tapping them opens their operations sheet
  (a held cell notes that it stays as it is). Hiring, intake, requisitions, assignment, tests,
  test rushes and transfers all work; the delivery badge and held-cell names show too.
  While a draft is open the delivery bay offers only free cells the draft keeps in place.
- Site changes can invalidate an open draft: the daily D-class batch or an arriving hire can
  make the draft fail the `beds` check on confirm. Discard it, or keep enough bed rooms.

### Fixed values

| Name | Value |
|---|---|
| Grid per level | 6 x 6 (`GRID = { w: 6, h: 6 }`) |
| Elevator tile | `ELEVATOR = { x: 2, y: 2 }` on every level, pre-built |
| Levels | depths `0` (surface), `-1` (open at start), `-2` (needs digging) |
| Start funding | `START_FUNDING = 1500` |
| Dig level -2 | `DIG = { cost: 800, mins: 240 }` |
| Rush price | `ceil(minutesLeft / 2)` funding, minimum 1 |
| Demolish refund | finished or relocated: `floor(cost / 2)`; never finished and unmoved: full cost |
| Relocation (plan mode) | `ceil(cost / 4)` funding and `ceil(mins / 4)` minutes; free while unfinished |
| Away cap | `CAP_MS = 86_400_000` (24 hours) |
| Researcher | `STAFF.researcher = { hire: 100, salary: 40, mins: 60 }`: hire cost, salary per day, minutes to arrive |
| Staff cap | researchers <= `CAP.base + CAP.perOffice` x built offices = `2 + 3 x offices` |
| Beds | built `quarters`: 4 staff beds; built `dblock`: 6 D-class beds |
| D-class batch | `DCLASS.batch = 1` free at every site-day boundary (right after payday), up to free D-class beds |
| Requisition | one D-class now for `DCLASS.req.base + DCLASS.req.step x reqs` = `60 + 30 x reqs`; `reqs` resets with each daily batch |
| Test rush | `ceil(minutesLeft / 2)` funding, like rooms |

Zones: `surface` is depth 0 only, `under` is depth -1 or -2, `deep` is depth -2 only.

| id | size | zone | cost | mins | note |
|---|---|---|---|---|---|
| `elevator` | 1x1 | all | - | - | fixed, at the elevator tile on each level |
| `admin` | 1x1 | surface | - | - | fixed at (2,1); payday, allowances and salaries |
| `visitors` | 1x1 | surface | - | - | fixed at (1,2); hire researchers; they arrive here |
| `delivery` | 1x1 | surface | - | - | fixed at (3,2); transfer requests and D-class |
| `offices` | 1x1 | surface | 150 | 30 | +3 researcher cap |
| `corridor` | 1x1 | under | 20 | 5 | will hold blast doors and checkpoints |
| `security` | 1x1 | under | 150 | 30 | will house a security team |
| `quarters` | 1x1 | under | 120 | 30 | 4 staff beds |
| `dblock` | 1x1 | under | 150 | 45 | 6 D-class beds |
| `lab` | 1x1 | under | 250 | 60 | tests and staff training |
| `cellSafe` | 1x1 | under | 200 | 60 | Safe anomalies |
| `cellHumanoid` | 1x1 | under | 350 | 120 | Humanoid anomalies |
| `vaultKeter` | 2x2 | deep | 1200 | 480 | Keter anomalies, depth -2 only |

Ruling: in M1 a Keter vault cannot be afforded, because funding has no income yet (start
1500, dig 800). Income arrives with anomalies in the next milestone.

## Time

Built (M1): real-time clock, the 24-hour cap and clock-jump safety.

- Site time runs in real time while the game is open, from the device clock.
- While closed, time keeps running for up to 24 hours, then stops. The missing time is
  worked out when the game opens (no server, no notifications). The same cap applies to a
  background tab that was frozen for days.
- A clock that jumps backwards never makes negative time and never un-finishes a room. Site
  time is not applied for the jump, and resumes from the corrected clock.
- Clock cheating is not guarded against (single player).
- Scale: one site day is one real day. The player queues work and checks in a few times a day.
- Starting funding is enough to rush the first handful of rooms, so a new game never waits.
- Not built: a pending breach freezes site time until the player deals with it, and away time
  after the breach began is not banked. Hardcore mode (no cap) is a later option.

## Resources

Funding, research and D-class are built (M2).

- **Funding.** Payday at every site-day boundary (`t % DAY === 0`): plus the allowance of every
  held anomaly, minus the salary of every researcher on site. It pays for building, hiring,
  requisitions and rushes. No game over: payday may push funding below zero, nothing else may;
  below zero, building, rushing, hiring and requisitioning fail on `funds` until it recovers.
  Starting a test costs no funding.
- **Research.** From routine study and test orders. It has no shop yet: it accumulates, is
  shown in the HUD, and study research unlocks the `description` file section. Upgrades,
  protocols and training that spend it arrive in M4.
- **D-class.** A stock used up by tests (and later breaches). A free batch arrives at every
  site-day boundary, filling free D-class beds up to the batch size; more can be requisitioned
  one at a time for a rising price.
- No survival resources.

## Staff

M2 builds researchers and D-class, M3 security and health. Ranks and training arrive with
M4. Staff records carry `rank: 1`.

- Hiring a researcher (100 funding, salary 40 a day) or a security officer (120 funding,
  salary 50 a day) needs a free staff bed (quarters) and a desk under the staff cap, which
  counts both kinds; a pending hire holds both. Hires arrive at the visitor entrance after
  60 min; hires cannot be rushed. Payday pays both kinds, hurt staff included.
- The visitor entrance sheet shows counts and both hire buttons; its Staff list button lists
  every researcher and security officer (code, rank, assignment, test, arrival time, "injured
  until") and every D-class by code.
- **Guard posts:** a security officer is posted at a finished security post (up to 2 a post)
  from the post's sheet; only officers on site and not hurt can be posted. Demolishing or
  relocating a post stands its guards down; a relocating post keeps none and covers nothing.
- **Coverage:** a room is covered when a finished post on the same level with at least one
  able guard has a tile within Manhattan distance 2 of any of the room's tiles. A post's
  sheet lists the rooms in its reach; a held cell's sheet says whether it is covered.
- **Health:** every staff record has `hurt` (site time the person is fit again, or none).
  Hurt staff do not study, guard, run tests or get assigned, and heal on their own when site
  time passes `hurt`.
- **Occupancy at a glance:** room tiles show what they hold without a tap: quarters and
  D-class blocks `people/beds`, security posts `guards/2`, a lab the number of running tests,
  cells the held anomaly. Beds are pooled, so the people holding one (pending hires too) are
  counted into rooms in room-id order; this split is for display only. Running tests show in
  the first finished lab. The room's sheet repeats the count and lists the codes, and keeps
  the room's own actions (rush, demolish; in plan mode move and remove).
- Researchers are assigned to an anomaly (up to its `maxStudy`) in its cell sheet. Only
  researchers on site can be assigned, and not while running a test.

Design for later:

- **Researchers**: routine study, test orders, training. Scarce and costly.
- **Security**: teams at Security Posts covering nearby tiles; resolve incidents, unlock
  breach options.
- **D-class**: expendable test subjects, bait, labour in emergencies.
- Ranks 1 to 3 for researchers and security, raised by training in a lab. Higher-class
  anomalies need higher ranks.
- Hires cost funding and arrive at the Visitor Entrance after a delay. Staff need beds, can be
  injured or killed. Individuals have a name or number (D-class: "D-4127"), a health state and
  one room.
- Away teams come in a later version.

## Anomalies

Built in M2: SCP-999. Not built: SCP-049 and SCP-106 (M4).

- **Intake (M2).** The transfer pool is every anomaly in data that is not held; the delivery
  bay shows a badge while a request waits. Accepting puts it into the first built, empty cell
  of its `cell` type. No deadlines in M2. **Transfer out** asks to confirm, pays `fee`, frees
  the cell and unassigns its researchers; refused while a test runs. File progress is kept.
- **SCP-999 numbers:** Safe, Safe cell, allowance 150 per day, transfer fee 400, study 2
  research per researcher-hour, `maxStudy` 2, `describeAt` 20.
- **The file (M2).** Full-screen, typewritten. `intro` is always read; `description` once
  `files.studied` (the research points routine study has paid for this anomaly) reaches
  `describeAt`, which with two researchers takes 5 hours; every other section by its test.
  Unread sections show as black bars of the same shape with what unlocks them; the test log
  for the anomaly follows, newest first.

Design:

- **Intake.** Other sites send transfer requests: anomaly, class, allowance, deadline.
  Accepting needs a free suitable cell. **Transfer out** ends the allowance for a one-time fee.
  New anomalies in later versions join the pool.
- **The anomaly file.** A Foundation-style document, heavily redacted at first. Test orders
  remove redactions one section at a time; sections reveal useful facts and the odds of
  breach options.
- **First slice:**
  - SCP-999 (Safe, Safe cell): harmless wanderings with small benefits. The tutorial anomaly.
  - SCP-049 (Euclid, Humanoid cell): its touch kills and raises instances. Sealing off areas
    matters.
  - SCP-106 (Keter, Keter vault on level -2): ignores corridors and doors; blast doors do not
    stop it. Recall protocol uses an adult D-class as a lure. Vault upgrades lower its risk.
- Each anomaly is a data file. Anomaly-specific mechanics are named behaviours in the rules
  that data files switch on.

## Tests

Built (M2).

- **Routine study:** at every site-hour boundary, each researcher on site, assigned to an
  anomaly and not running a test, adds that anomaly's `study` research (to the site and to the
  anomaly's `files.studied`).
- **Test orders:** one running test per anomaly. Needs a built `lab` anywhere, a free assigned
  researcher (busy for the duration) and the test's D-class. Starting costs no funding. The
  outcome is picked seeded by `rngFor(seed, anomalyIndex, testIndex, runs)`, so reloading never
  rerolls. When a test finishes, either outcome pays its research, writes a log entry and
  reveals its file section the first time (the log of either outcome is what the section is
  written from). A read test can be run again. Tests can be rushed at the room rush price.
  A lab can be demolished while a test runs; the test continues.
- SCP-999 tests (mins, D-class, research, section): observe 30, 0, 5, `appearance`; contact
  60, 1, 10, `effects`; feeding 120, 0, 12, `diet`; agitation 240, 1, 25, `temperament`
  (one outcome in two loses the D-class: reassigned off-site).
- No test queue yet.

Design:

- **Routine study**: assigned researchers produce a trickle of research, almost no risk, also
  while away. It never removes redactions beyond the first harmless lines.
- **Test orders**: pick one from a short list per anomaly (observe, expose a D-class,
  interview, stress test). Each costs D-class and/or researcher time, takes site time, can be
  queued, pays research, makes a test log, removes redactions from one section. Riskier tests
  teach more and can cause incidents or breaches. About four to six per anomaly.
- Outcomes are seeded; reloading never rerolls them.

## Incidents and breaches

M3 builds incidents (the site report comes with them); breaches arrive with M4.

Incidents roll once per site hour, at the hour boundary, after tests finish and before study,
also during a catch-up (24 single hours give the same incidents as one 24-hour step). Each
resolves at once against security coverage, is kept as a record (the last 50) and becomes a
memo line in the site report. Numbers are first guesses in `src/data/incidents.js`, per hour:

- **Containment fault**: each held anomaly's cell, chance by class (`safe` 0.004). Covered:
  repair 40 funding. Uncovered: repair 120 funding. Repairs may push funding below zero.
- **D-class unrest**: each built D-class block with D-class at home (present, not on a test;
  counted into blocks in room-id order, 6 a block), chance 0.002 per D-class. Covered: the
  first able guard of a covering post is hurt for 12 h with chance 0.25. Uncovered: one D-class
  lost.
- **Lab accident**: each running test, chance 0.02. Its researcher is hurt for 12 h; the test
  still finishes. Coverage does not matter.
- **Hug**: SCP-999 leaves its cell to greet staff, chance 0.01 while it is held. No cost.
  Covered: back in its cell in minutes. Uncovered: that hour's study of SCP-999 is lost.

A transferred-out anomaly stops producing faults and hugs.

- **Preparedness**: security coverage, containment upgrades, blast doors, checkpoints,
  elevator upgrades and standing orders unlocked by research.
- **Incidents**: small events rolled against each anomaly's risk and the site's state; they
  resolve on their own, also while away, and appear in the report.
- **Breaches**: a warning that freezes site time. They play as three to five crisis cards, no
  timer, saved after each card so the game can be closed mid-breach. Each card is one step from
  one zone to the next. Options depend on what is built and staffed nearby; odds show as numbers
  or black bars. An elevator lockdown keeps the breach on its level but does not end it.
  The breach ends when the anomaly is recontained or reaches the surface, which loses the
  anomaly and costs a large funding penalty.
- Distance matters: layout is preparation.

## Reports and documents

M3 builds the site report. It shows when the game opens or comes back to the foreground and
the catch-up advanced site time by at least 15 minutes (never after the testing build's skip
buttons, never for a new site). It lists time away (and a line when the 24 h cap cut it
short), funding and research change, D-class received and lost, staff arrived, tests
finished (their log lines), incidents (memo lines) and staff hurt, or a "nothing to report"
memo, then one Continue button. It is not saved: a reload during the report loses it. The
Administration sheet shows salaries by kind and the last 5 incidents.

Design:

- On opening after an absence, the **site report** sums up the time away: funding and research
  earned, D-class used, incidents, test logs, deaths, pending breaches.
- Tone: clinical Foundation style, dry humour in routine paperwork (memos, requisitions).
  Breach cards and deaths stay clinical.
- Redaction bars in files, logs, odds and reports.

## Look

Built (M1) as a placeholder: a schematic blueprint look in plain CSS, rooms as labelled boxes
on the grid, IBM Plex Mono, black redaction bars. No art yet. Art comes in a later pass via
Google AI Studio prompts. No image may resemble the restricted SCP-173 sculpture; SCP-173 is
not in the game.

## Updates and contributions

- The repository is public; others may contribute anomalies, rooms and events as data and text.
- The service worker is network-first, so new content appears without a reset. Saves store
  content by id; a removed or renamed id needs a migration.

## Licensing and credits

- Code: PolyForm Noncommercial 1.0.0 (`LICENSE.md`).
- SCP material (text, translations, later images) lives in its own folder `scp/` under
  CC BY-SA 3.0 with its own license file (`scp/LICENSE.md`) and a credit per article
  (`scp/CREDITS.md`, and Settings, Credits). Added in M2 for SCP-999. Format:
  the work's name, the author's name in quotes, a link, and credit to the SCP Wiki.
- Checked on 2026-12-11, no special notes: SCP-999 by "ProfSnider"; SCP-049 by "Gabriel
  Jade", rewritten by "djkaktus" and "Gabriel Jade"; SCP-106 by "Dr Gears".
- Never use the original SCP-173 image or any SCP with a non-standard license. Only article
  text is used; no wiki images or audio. This is not legal advice.

## Ideas for later

- "Need to Know" as clearance levels that gate what the player sees, or as the name of a mode,
  a chapter or a menu. Today it only names the hidden odds behind unread file sections.

## Prior art

Orientation only. Found on Steam in December 2026, mostly unreleased: SCP Foundation
Simulator, SCP: Facility Manager, SCP: Site Director, an untitled SCP facility management game
(app 3038260) and SCP Idle (an incremental game with D-class experiments and breaches, demo
out). Also the fan project SCP Foundation: Site-19. None seemed to be a free, ad-free phone
game. itch.io and the mobile app stores were not checked.

## Left to the builder

All numbers (costs, yields, risks, durations, team sizes, ranks). Tune them so a first SCP-049
breach is survivable for a player who built some security, and an unprepared site loses
people. Add `tools/sim.mjs` once the economy runs.

## Decision log

- 2026-12-11: building and the clock first (M1). Keter vault unaffordable until income exists.
- 2026-12-11: after a backwards clock jump, no time is applied and site time resumes from
  the corrected clock (replaces waiting until the clock passes the old time).
- 2026-12-11: two channels, release and testing, with separate prefixes.
- 2026-12-11: M2: researchers and D-class only; research has no shop yet; payday at day
  boundaries may go negative; study each hour; daily D-class batch (was weekly, 4; changed
  2026-12-15 so the supply is steady and testable); beds and staff cap;
  occupied cells cannot be removed; both test outcomes reveal the section; starting a test is
  free; a lab can be demolished under a running test.
- 2026-12-15: M3: security staff (120, salary 50), up to 2 guards a post, coverage within
  distance 2 on the same level, health as a `hurt` time with no healing event, four hourly
  incident kinds with first-guess chances, the site report kept in memory only, occupancy on
  tiles (owner request). No standing orders, upgrades or training before M4.
- 2026-12-11: plan mode: a draft layout in the save, checked once on confirm. Relocation
  costs a quarter of the room's price and build time, rounded up. While a draft is open,
  build and demolish go through the draft; rush and excavation stay.
