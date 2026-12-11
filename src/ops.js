// Operations rules: staff, beds, the economy and the event-stepping clock. Pure: never mutates a site.
import { built, beds } from './site.js';
import { STAFF, CAP, DCLASS } from './data/ops.js';
import { rngFor } from './rng.js';

export { beds };
const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, WEEK = 7 * DAY;
const CODE = 0xc0de;   // seed stream for staff codes
const R = 'researcher', D = 'dclass';
const fail = reason => { throw new Error(reason) };
const count = (site, kind) => site.staff.filter(s => s.kind === kind).length;

export const cap = site => CAP.base + CAP.perOffice * site.rooms.filter(r => r.type === 'offices' && built(site, r)).length;
export const present = (site, s) => s.arrive <= site.t;

// codes depend only on seed and serial number, so replays give the same people
const person = (site, seed, kind, arrive) =>
  ({ id: 's' + site.sn, kind, code: 1000 + Math.floor(rngFor(seed, CODE, site.sn)() * 9000), rank: 1, at: null, arrive });
const add = (site, seed, kind, arrive) => ({ ...site, sn: site.sn + 1, staff: [...site.staff, person(site, seed, kind, arrive)] });

// pending hires count toward beds and cap
export function whyNotHire(site) {
  const n = count(site, R);
  if (beds(site).staff <= n) return 'beds';
  if (cap(site) <= n) return 'cap';
  return site.funding < STAFF.researcher.hire ? 'funds' : null;
}
export function hire(site, seed) {
  const why = whyNotHire(site);
  if (why) fail(why);
  const { hire: cost, mins } = STAFF.researcher;
  return add({ ...site, funding: site.funding - cost }, seed, R, site.t + mins * MIN);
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

// Task 3 adds the anomaly side: `full` against maxStudy
export function assign(site, staffId, anomalyId) {
  const s = site.staff.find(s => s.id === staffId && s.kind === R) ?? fail('missing');
  if (anomalyId !== null && !site.held.some(h => h.anomaly === anomalyId)) fail('missing');
  if (!present(site, s)) fail('arriving');
  if (site.tests.some(x => x.staff === staffId)) fail('busy');
  return { ...site, staff: site.staff.map(o => o === s ? { ...o, at: anomalyId } : o) };
}

// may push funding below zero; nothing else may
export const payday = site => ({ ...site, funding: site.funding - STAFF.researcher.salary * site.staff.filter(s => s.kind === R && present(site, s)).length });

const finish = (site, test, seed) => site;   // Task 3: outcome, research, file section, log
const study = site => site;                  // Task 3: assigned researchers not testing add the anomaly's study
const batch = (site, seed) => {
  let s = { ...site, reqs: 0 };
  for (let n = Math.min(DCLASS.batch, beds(s).dclass - count(s, D)); n > 0; n--) s = add(s, seed, D, s.t);
  return s;
};

// Steps from event to event. Clock boundaries count in (t, t + ms]; a test is due once done <= now, so a rushed test
// finishes on advance(site, 0). Order at one instant: tests done, study (hour), payday (day), batch (week).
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
    if (tick && at % HOUR === 0) s = study(s);
    if (tick && at % DAY === 0) s = payday(s);
    if (tick && at % WEEK === 0) s = batch(s, seed);
  }
  return { ...s, t: end };
}

// Trust boundary for imported saves: never throws. Task 3 tightens held and tests against src/data/anomalies.js.
const obj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const cnt = n => Number.isInteger(n) && n >= 0;
const str = x => typeof x === 'string' && x.length > 0;
export const validOps = site => {
  if (!obj(site) || !cnt(site.research) || !cnt(site.reqs) || !Number.isInteger(site.sn) || site.sn < 1) return false;
  const { staff, held, tests, files, log } = site;
  if (!Array.isArray(staff) || !Array.isArray(held) || !Array.isArray(tests) || !obj(files) || !Array.isArray(log)) return false;
  if (held.length || tests.length || log.length > 50) return false;
  const ids = new Set();
  for (const s of staff) {
    if (!obj(s) || typeof s.id !== 'string' || !/^s[1-9]\d*$/.test(s.id) || +s.id.slice(1) >= site.sn || ids.has(s.id)) return false;
    ids.add(s.id);
    if ((s.kind !== R && s.kind !== D) || !Number.isInteger(s.code) || s.code < 1000 || s.code > 9999 || s.rank !== 1 || !cnt(s.arrive)) return false;
    if (s.at !== null && (s.kind !== R || !held.some(h => h.anomaly === s.at))) return false;
  }
  return Object.values(files).every(f => obj(f) && Array.isArray(f.read) && f.read.every(str) && cnt(f.studied) && cnt(f.runs))
    && log.every(e => obj(e) && cnt(e.t) && str(e.anomaly) && str(e.test) && str(e.outcome));
};
