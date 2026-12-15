// Operations rules: staff, beds, the economy and the event-stepping clock. Pure: never mutates a site.
import { built, beds, rushCost, tiles } from './site.js';
import { STAFF, CAP, DCLASS } from './data/ops.js';
import { ANOMALIES } from './data/anomalies.js';
import { rngFor } from './rng.js';
import { roll, validIncident } from './incidents.js';

export { beds };
const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const CODE = 0xc0de;   // seed stream for staff codes
const R = 'researcher', D = 'dclass', G = 'security';
const fail = reason => { throw new Error(reason) };
const count = (site, kind) => site.staff.filter(s => s.kind === kind).length;

export const cap = site => CAP.base + CAP.perOffice * site.rooms.filter(r => r.type === 'offices' && built(site, r)).length;
export const present = (site, s) => s.arrive <= site.t;
// hurt staff heal on their own once site time passes s.hurt
export const able = (site, s) => present(site, s) && !(s.hurt > site.t);

// codes depend only on seed and serial number, so replays give the same people
const person = (site, seed, kind, arrive) =>
  ({ id: 's' + site.sn, kind, code: 1000 + Math.floor(rngFor(seed, CODE, site.sn)() * 9000), rank: 1, at: null, arrive, hurt: null });
const add = (site, seed, kind, arrive) => ({ ...site, sn: site.sn + 1, staff: [...site.staff, person(site, seed, kind, arrive)] });

// pending hires count toward beds and cap
export function whyNotHire(site, kind = R) {
  const n = count(site, R) + count(site, G);
  if (beds(site).staff <= n) return 'beds';
  if (cap(site) <= n) return 'cap';
  return site.funding < STAFF[kind].hire ? 'funds' : null;
}
export function hire(site, seed, kind = R) {
  const why = whyNotHire(site, kind);
  if (why) fail(why);
  const { hire: cost, mins } = STAFF[kind];
  return add({ ...site, funding: site.funding - cost }, seed, kind, site.t + mins * MIN);
}

export const requisitionCost = site => DCLASS.req.base + DCLASS.req.step * site.reqs;
export function whyNotRequisition(site) {
  if (beds(site).dclass <= count(site, D)) return 'beds';
  return site.funding < requisitionCost(site) ? 'funds' : null;
}
export function requisition(site, seed) {
  const why = whyNotRequisition(site);
  if (why) fail(why);
  return add({ ...site, funding: site.funding - requisitionCost(site), reqs: site.reqs + 1 }, seed, D, site.t);
}

const isHeld = (site, a) => site.held.some(h => h.anomaly === a);
const assigned = (site, a) => site.staff.filter(s => s.kind === R && s.at === a);

export function assign(site, staffId, anomalyId) {
  const s = site.staff.find(s => s.id === staffId && s.kind === R) ?? fail('missing');
  if (anomalyId !== null && !isHeld(site, anomalyId)) fail('missing');
  if (!present(site, s)) fail('arriving');
  if (anomalyId !== null && !able(site, s)) fail('hurt');
  if (site.tests.some(x => x.staff === staffId)) fail('busy');
  if (anomalyId !== null && s.at !== anomalyId && assigned(site, anomalyId).length >= ANOMALIES[anomalyId].maxStudy) fail('full');
  return { ...site, staff: site.staff.map(o => o === s ? { ...o, at: anomalyId } : o) };
}

// Guard posts: a security guard stands at a finished (or relocating) security room, at most 2 per post.
const GUARDS = 2, REACH = 2;
const isPost = (site, r) => r?.type === G && (built(site, r) || r.moved === true);
const guardsAt = (site, roomId) => site.staff.filter(s => s.kind === G && s.at === roomId);
export const posts = site => site.rooms.filter(r => isPost(site, r)).map(r => ({ room: r.id, guards: guardsAt(site, r.id).map(s => s.id) }));
export function guard(site, staffId, roomId) {
  const s = site.staff.find(s => s.id === staffId && s.kind === G) ?? fail('missing');
  if (roomId !== null && !isPost(site, site.rooms.find(r => r.id === roomId))) fail('missing');
  if (!present(site, s)) fail('arriving');
  if (roomId !== null && !able(site, s)) fail('hurt');
  if (roomId !== null && s.at !== roomId && guardsAt(site, roomId).length >= GUARDS) fail('full');
  return { ...site, staff: site.staff.map(o => o === s ? { ...o, at: roomId } : o) };
}
// a room is covered by a finished post on its level with an able guard, within Manhattan distance 2 tile to tile;
// a relocating post keeps its guards but is out of service like any moving room.
// cover gives the covering guard first in staff (id) order, or undefined.
const near = (a, b) => a.depth === b.depth && tiles(a).some(([x, y]) => tiles(b).some(([u, v]) => Math.abs(x - u) + Math.abs(y - v) <= REACH));
// the other rooms a post would cover (whether or not a guard stands there)
export const reach = (site, postId) => { const p = site.rooms.find(r => r.id === postId); return p ? site.rooms.filter(r => r !== p && near(p, r)) : [] };
export function cover(site, roomId) {
  const room = site.rooms.find(r => r.id === roomId);
  if (!room) return undefined;
  const inReach = new Set(site.rooms.filter(p => p.type === G && built(site, p) && near(p, room)).map(p => p.id));
  return site.staff.find(s => s.kind === G && inReach.has(s.at) && able(site, s));
}
export const covered = (site, roomId) => !!cover(site, roomId);

// What a room holds, for display only: { n, of, who: [staff ids] }, or null for an unbuilt room or one that holds no one.
// Beds are pooled, so the people holding one (pending hires too) are counted into rooms of the type in room-id order.
// Tests run in no particular lab: all of them show in the first finished lab (of: null, no limit).
const rid = r => +r.id.slice(1);
export function occupancy(site, roomId) {
  const r = site.rooms.find(r => r.id === roomId);
  if (!r || !(built(site, r) || r.moved === true)) return null;
  if (r.type === G) { const who = guardsAt(site, r.id).map(s => s.id); return { n: who.length, of: GUARDS, who }; }
  if (r.type === 'lab') {
    const first = site.rooms.filter(o => o.type === 'lab' && built(site, o)).sort((a, b) => rid(a) - rid(b))[0];
    const who = first === r ? site.tests.map(x => x.staff) : [];
    return { n: who.length, of: null, who };
  }
  const kind = { quarters: 'staff', dblock: 'dclass' }[r.type];
  if (!kind) return null;
  const of = beds(site, [r])[kind], before = beds(site, site.rooms.filter(o => o.type === r.type && rid(o) < rid(r)))[kind];
  const who = site.staff.filter(s => kind === 'dclass' ? s.kind === D : s.kind !== D).slice(before, before + of).map(s => s.id);
  return { n: who.length, of, who };
}

// may push funding below zero; nothing else may. Hurt staff are paid too.
export const payday = site => ({ ...site, funding: site.funding
  + site.held.reduce((n, h) => n + ANOMALIES[h.anomaly].allowance, 0)
  - site.staff.filter(s => s.kind !== D && present(site, s)).reduce((n, s) => n + STAFF[s.kind].salary, 0) });

// Intake: every anomaly in data that is not held waits as a transfer request.
const known = a => Object.hasOwn(ANOMALIES, a);
const blank = { read: [], studied: 0, runs: 0 };
export const requests = site => Object.keys(ANOMALIES).filter(a => !isHeld(site, a));
export function whyNotAccept(site, anomaly, roomId) {
  const room = site.rooms.find(r => r.id === roomId);
  if (!known(anomaly) || isHeld(site, anomaly) || !room) return 'missing';
  return room.type !== ANOMALIES[anomaly].cell || !built(site, room) || site.held.some(h => h.room === roomId) ? 'cell' : null;
}
export function accept(site, anomaly, roomId) {
  const why = whyNotAccept(site, anomaly, roomId);
  if (why) fail(why);
  return { ...site, held: [...site.held, { anomaly, room: roomId }], files: { ...site.files, [anomaly]: site.files[anomaly] ?? blank } };
}
// transfer out: pays the fee, frees the cell and its researchers, keeps the file
export function whyNotTransfer(site, anomaly) {
  if (!isHeld(site, anomaly)) return 'missing';
  return site.tests.some(x => x.anomaly === anomaly) ? 'busy' : null;
}
export function transfer(site, anomaly) {
  const why = whyNotTransfer(site, anomaly);
  if (why) fail(why);
  return { ...site, funding: site.funding + ANOMALIES[anomaly].fee, held: site.held.filter(h => h.anomaly !== anomaly),
    staff: site.staff.map(s => s.at === anomaly ? { ...s, at: null } : s) };
}

// Test orders: one running test per anomaly, a built lab, a free assigned researcher and the test's D-class.
const testing = site => new Set(site.tests.flatMap(x => [x.staff, ...x.dclass]));
const freeR = (site, a) => assigned(site, a).filter(s => able(site, s) && !testing(site).has(s.id));
const freeD = site => site.staff.filter(s => s.kind === D && able(site, s) && !testing(site).has(s.id));
const testDef = (a, id) => known(a) ? ANOMALIES[a].tests.find(x => x.id === id) : undefined;
export function whyNotTest(site, anomaly, testId) {
  const def = testDef(anomaly, testId);
  if (!def || !isHeld(site, anomaly)) return 'missing';
  if (site.tests.some(x => x.anomaly === anomaly)) return 'busy';
  if (!site.rooms.some(r => r.type === 'lab' && built(site, r))) return 'lab';
  if (!freeR(site, anomaly).length) return 'staff';
  return freeD(site).length < def.dclass ? 'dclass' : null;
}
export function startTest(site, anomaly, testId) {
  const why = whyNotTest(site, anomaly, testId);
  if (why) fail(why);
  const def = testDef(anomaly, testId);
  return { ...site, tests: [...site.tests, { anomaly, test: testId, staff: freeR(site, anomaly)[0].id,
    dclass: freeD(site).slice(0, def.dclass).map(s => s.id), done: site.t + def.mins * MIN }] };
}
const running = (site, anomaly) => site.tests.find(x => x.anomaly === anomaly);
export const testMinsLeft = (site, anomaly) => { const x = running(site, anomaly); return x ? Math.max(0, Math.ceil((x.done - site.t) / MIN)) : 0 };
// a rushed test is due now and finishes on the next advance, even advance(site, 0)
export function rushTest(site, anomaly) {
  const x = running(site, anomaly) ?? fail('missing'), cost = rushCost(testMinsLeft(site, anomaly));
  if (!cost) fail('built');
  if (site.funding < cost) fail('funds');
  return { ...site, funding: site.funding - cost, tests: site.tests.map(o => o === x ? { ...o, done: site.t } : o) };
}
export function isRead(site, anomaly, section) {
  const f = site.files[anomaly] ?? blank;
  return section === 'intro' || (section === 'description' && f.studied >= ANOMALIES[anomaly].describeAt) || f.read.includes(section);
}

// Both outcomes read the test's section: the log of either is what the section is written from.
const finish = (site, x, seed) => {
  const a = Object.keys(ANOMALIES).indexOf(x.anomaly), ti = ANOMALIES[x.anomaly].tests.findIndex(d => d.id === x.test);
  const def = ANOMALIES[x.anomaly].tests[ti], f = site.files[x.anomaly] ?? blank;
  let r = rngFor(seed, a, ti, f.runs)() * def.outcomes.reduce((n, o) => n + o.w, 0), out = def.outcomes[0];
  for (const o of def.outcomes) if ((r -= o.w) < 0) { out = o; break }
  const lost = new Set(x.dclass.slice(0, out.lost));
  return { ...site, research: site.research + def.research, staff: site.staff.filter(s => !lost.has(s.id)),
    files: { ...site.files, [x.anomaly]: { ...f, read: f.read.includes(def.section) ? f.read : [...f.read, def.section], runs: f.runs + 1 } },
    log: [...site.log, { t: site.t, anomaly: x.anomaly, test: x.test, outcome: out.key }].slice(-50) };
};
// each able researcher assigned to an anomaly and not running a test adds its study, except where an uncovered
// hug rolled at this same instant kept everyone busy
const study = site => {
  const busy = testing(site), hugged = new Set(site.incidents.filter(i => i.kind === 'hug' && !i.covered && i.t === site.t).map(i => i.anomaly));
  let s = site;
  for (const p of site.staff) if (p.kind === R && p.at !== null && able(site, p) && !busy.has(p.id) && !hugged.has(p.at)) {
    const n = ANOMALIES[p.at].study, f = s.files[p.at] ?? blank;
    s = { ...s, research: s.research + n, files: { ...s.files, [p.at]: { ...f, studied: f.studied + n } } };
  }
  return s;
};
const batch = (site, seed) => {
  let s = { ...site, reqs: 0 };
  for (let n = Math.min(DCLASS.batch, beds(s).dclass - count(s, D)); n > 0; n--) s = add(s, seed, D, s.t);
  return s;
};

// Steps from event to event. Clock boundaries count in (t, t + ms]; a test is due once done <= now, so a rushed test
// finishes on advance(site, 0). Order at one instant: tests done, incidents (hour), study (hour), payday (day), batch (day).
export function advance(site, ms, seed) {
  const end = site.t + Math.max(0, ms);
  let s = site;
  for (;;) {
    const at = Math.max(s.t, Math.min(Math.floor(s.t / HOUR) * HOUR + HOUR, ...s.tests.map(x => x.done)));
    if (at > end) break;
    const tick = at > s.t;
    s = { ...s, t: at };
    const due = s.tests.filter(x => x.done <= at);
    s = { ...s, tests: s.tests.filter(x => x.done > at) };
    for (const x of due) s = finish(s, x, seed);
    if (tick && at % HOUR === 0) s = study(roll(s, seed));
    if (tick && at % DAY === 0) s = batch(payday(s), seed);
  }
  return { ...s, t: end };
}

// Trust boundary for imported saves: never throws.
const obj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const cnt = n => Number.isSafeInteger(n) && n >= 0;
const uniq = xs => new Set(xs).size === xs.length;
export const validOps = site => {
  if (!obj(site) || !Array.isArray(site.rooms) || !cnt(site.research) || !cnt(site.reqs) || !Number.isSafeInteger(site.sn) || site.sn < 1) return false;
  const { staff, held, tests, files, log, incidents } = site;
  if (!Array.isArray(staff) || !Array.isArray(held) || !Array.isArray(tests) || !obj(files) || !Array.isArray(log) || log.length > 50) return false;
  if (!Array.isArray(incidents) || incidents.length > 50 || !incidents.every(validIncident)) return false;
  // held: known anomaly, each at most once, in its own existing room of the anomaly's cell type
  if (!held.every(h => obj(h) && known(h.anomaly) && site.rooms.some(r => r.id === h.room && r.type === ANOMALIES[h.anomaly].cell))) return false;
  if (!uniq(held.map(h => h.anomaly)) || !uniq(held.map(h => h.room))) return false;
  const ids = new Map();
  for (const s of staff) {
    if (!obj(s) || typeof s.id !== 'string' || !/^s[1-9]\d*$/.test(s.id) || +s.id.slice(1) >= site.sn || ids.has(s.id)) return false;
    ids.set(s.id, s);
    if (![R, D, G].includes(s.kind) || !Number.isInteger(s.code) || s.code < 1000 || s.code > 9999 || s.rank !== 1 || !cnt(s.arrive)) return false;
    if (s.hurt !== null && !cnt(s.hurt)) return false;
    if (s.at !== null && (s.kind === D || (s.kind === R ? !isHeld(site, s.at) : !isPost(site, site.rooms.find(r => r.id === s.at))))) return false;
  }
  if (site.rooms.some(r => guardsAt(site, r.id).length > GUARDS)) return false;
  // an incident's hurt are researchers or guards, never removed; its lost are D-class, removed by design and never looked up
  if (!incidents.every(i => i.hurt.every(id => ids.has(id) && ids.get(id).kind !== D))) return false;
  // tests: one per held anomaly, a known test, a present researcher assigned to it, its number of distinct present D-class
  const here = (id, kind) => ids.has(id) && ids.get(id).kind === kind && present(site, ids.get(id));
  for (const x of tests) {
    const def = obj(x) && isHeld(site, x.anomaly) && testDef(x.anomaly, x.test);
    if (!def || !cnt(x.done) || !here(x.staff, R) || ids.get(x.staff).at !== x.anomaly) return false;
    if (!Array.isArray(x.dclass) || x.dclass.length !== def.dclass || !x.dclass.every(id => here(id, D))) return false;
  }
  if (!uniq(tests.map(x => x.anomaly)) || !uniq(tests.flatMap(x => x.dclass))) return false;
  for (const [a, f] of Object.entries(files)) {
    if (!known(a) || !obj(f) || !Array.isArray(f.read) || !uniq(f.read) || !cnt(f.studied) || !cnt(f.runs)) return false;
    if (!f.read.every(id => ANOMALIES[a].sections.some(c => c.id === id))) return false;
  }
  return log.every(e => obj(e) && cnt(e.t) && testDef(e.anomaly, e.test)?.outcomes.some(o => o.key === e.outcome));
};
