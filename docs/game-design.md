# Redact game design

The rules, decisions and plans for the game, in one place. Update it whenever a rule or
decision changes. The full reasoning is in
`superpowers/specs/2026-12-11-first-version-design.md` (the spec). Lines marked *(call)*
there were proposed by the agent and not objected to.

Status: milestone 1 (site building) and plan mode are built and merged into `master`.
Everything else below is
designed and not built yet. Each section says which. Numbers are first guesses, to be tuned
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

Built in M1: the site and spending funding on it. The rest of the loop arrives with the
milestones below.

## Milestones (spec section 16)

1. **M1, built:** shell, save layer, an empty site with building, real-time clock. Plan mode
   and the level dropdown were added on top.
2. Not built: SCP-999 with staff, routine study and tests; funding income.
3. Not built: incidents, time away report (the site report).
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
- **Rooms do nothing yet** beyond existing. Their jobs arrive in later milestones.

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

Zones: `surface` is depth 0 only, `under` is depth -1 or -2, `deep` is depth -2 only.

| id | size | zone | cost | mins | note |
|---|---|---|---|---|---|
| `elevator` | 1x1 | all | - | - | fixed, at the elevator tile on each level |
| `admin` | 1x1 | surface | - | - | fixed at (2,1); funding arrives here (later) |
| `visitors` | 1x1 | surface | - | - | fixed at (1,2); new hires arrive here (later) |
| `delivery` | 1x1 | surface | - | - | fixed at (3,2); anomalies and D-class arrive here (later) |
| `offices` | 1x1 | surface | 150 | 30 | will raise the staff cap |
| `corridor` | 1x1 | under | 20 | 5 | will hold blast doors and checkpoints |
| `security` | 1x1 | under | 150 | 30 | will house a security team |
| `quarters` | 1x1 | under | 120 | 30 | beds for researchers and security |
| `dblock` | 1x1 | under | 150 | 45 | beds for D-class |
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

Funding is built. Research and D-class are not.

- **Funding** (built as a balance only). Later the Foundation pays a daily allowance per
  anomaly held, more for dangerous classes. It pays for building, hiring and salaries.
  No game over: funding below zero blocks building and hiring until it recovers.
- **Research** (not built). From routine study and test orders. Spent on upgrades,
  protocols and staff training.
- **D-class** (not built). A stock used up by tests and breaches. A small batch arrives each
  site week; more can be requisitioned for a rising price.
- No survival resources.

## Staff

Not built (M2 and later).

- **Researchers**: routine study, test orders, training. Scarce and costly.
- **Security**: teams at Security Posts covering nearby tiles; resolve incidents, unlock
  breach options.
- **D-class**: expendable test subjects, bait, labour in emergencies.
- Ranks 1 to 3 for researchers and security, raised by training in a lab. Higher-class
  anomalies need higher ranks.
- Hires cost funding and arrive at the Visitor Entrance after a delay. Staff need beds, can be
  injured or killed. Individuals have a name or number (D-class: "D-4127"), a health state and
  one room. The UI shows counts per room, with the list one tap away.
- Away teams come in a later version.

## Anomalies

Not built (M2: SCP-999; M4: SCP-049 and SCP-106).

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

Not built (M2).

- **Routine study**: assigned researchers produce a trickle of research, almost no risk, also
  while away. It never removes redactions beyond the first harmless lines.
- **Test orders**: pick one from a short list per anomaly (observe, expose a D-class,
  interview, stress test). Each costs D-class and/or researcher time, takes site time, can be
  queued, pays research, makes a test log, removes redactions from one section. Riskier tests
  teach more and can cause incidents or breaches. About four to six per anomaly.
- Outcomes are seeded; reloading never rerolls them.

## Incidents and breaches

Not built (M3 incidents, M4 breaches).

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

Not built (M3).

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
  CC BY-SA 3.0 with its own license file and a credit per article. Not added yet. Format:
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
- 2026-12-11: plan mode: a draft layout in the save, checked once on confirm. Relocation
  costs a quarter of the room's price and build time, rounded up. While a draft is open,
  build and demolish go through the draft; rush and excavation stay.
