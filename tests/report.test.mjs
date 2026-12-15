import test from 'node:test';
import assert from 'node:assert/strict';
import { REPORT_MIN_MS, shouldReport, report } from '../src/report.js';
import { catchUp, CAP_MS } from '../src/time.js';
import { newSite } from '../src/site.js';

const M = 60000, H = 60 * M;
const p = (id, kind, arrive) => ({ id, kind, code: id, rank: 1, at: null, arrive, hurt: null });
const site = o => ({ t: 0, funding: 0, research: 0, staff: [], log: [], incidents: [], ...o });
// before at 1 h; after at 5 h. Agitation B loses one D-class, an open unrest another.
const before = site({ t: H, funding: 500, research: 10, staff: [p('s1', 'researcher', 0), p('s2', 'dclass', 0), p('s3', 'dclass', 0), p('s4', 'security', 2 * H)],
  log: [{ t: H, anomaly: 'scp999', test: 'agitation', outcome: 'B' }], incidents: [{ t: H, kind: 'fault', room: 'r8', covered: false, lost: [], hurt: [] }] });
const after = site({ t: 5 * H, funding: 380, research: 25,
  staff: [p('s1', 'researcher', 0), p('s4', 'security', 2 * H), p('s5', 'researcher', 6 * H), p('s6', 'dclass', 3 * H)],
  log: [...before.log, { t: 2 * H, anomaly: 'scp999', test: 'agitation', outcome: 'B' }, { t: 3 * H, anomaly: 'scp999', test: 'observe', outcome: 'A' }],
  incidents: [...before.incidents, { t: 4 * H, kind: 'unrest', room: 'r10', covered: false, lost: ['s3'], hurt: [] },
    { t: 5 * H, kind: 'accident', room: 'r8', covered: false, lost: [], hurt: ['s1'], anomaly: 'scp999' }] });

test('shouldReport: from 15 minutes on', () => {
  assert.equal(REPORT_MIN_MS, 15 * M);
  for (const ms of [0, M, 14 * M, 15 * M - 1]) assert.equal(shouldReport(ms), false);
  assert.equal(shouldReport(15 * M), true);
  assert.equal(shouldReport(CAP_MS), true);
});

test('report: window, changes, arrivals and losses', () => {
  const r = report(before, after, 0);
  assert.equal(r.away, 4 * H);
  assert.equal(r.capped, 0);
  assert.equal(r.funding, -120);
  assert.equal(r.research, 15);
  assert.deepEqual(r.tests, after.log.slice(1));        // the entry at before.t is excluded
  assert.deepEqual(r.incidents, after.incidents.slice(1));
  assert.equal(r.dclassLost, 2);                        // one in a test, one in unrest
  assert.equal(r.dclassIn, 1);                          // s6
  assert.deepEqual(r.staffIn, ['s4']);                  // s5 has not arrived yet; D-class are counted, not listed
  assert.deepEqual(r.hurt, ['s1']);
});

test('report: nothing happened', () => {
  const r = report(before, { ...before, t: 1.5 * H }, 0);
  assert.deepEqual([r.funding, r.research, r.dclassIn, r.dclassLost, r.staffIn, r.hurt, r.tests, r.incidents], [0, 0, 0, 0, [], [], [], []]);
});

test('report: a D-class who arrives and is lost in the window counts both ways', () => {
  const a = { ...before, t: 3 * H, staff: before.staff, incidents: [...before.incidents, { t: 3 * H, kind: 'unrest', room: 'r10', covered: false, lost: ['s9'], hurt: [] }] };
  const r = report(before, a, 0);
  assert.equal(r.dclassLost, 1);
  assert.equal(r.dclassIn, 1);
});

test('catchUp: dropped is the real time beyond the cap', () => {
  const R = 1_700_000_000_000, d = { real: R, seed: 1, site: newSite() };
  assert.equal(catchUp(d, R + 90 * M).dropped, 0);
  assert.equal(catchUp(d, R + CAP_MS).dropped, 0);
  assert.equal(catchUp(d, R - H).dropped, 0);
  const c = catchUp(d, R + 3 * CAP_MS);
  assert.equal(c.dropped, 2 * CAP_MS);
  assert.equal(report(d.site, c.doc.site, c.dropped).capped, 2 * CAP_MS);
  assert.equal(report(d.site, c.doc.site, c.dropped).away, CAP_MS);
  assert.equal(shouldReport(catchUp(d, R).away), false);   // a new site
});

test('report: counts never go below zero when records fell out of the capped lists', () => {
  const r = report(before, { ...before, t: 1.5 * H, staff: before.staff.filter(p => p.kind !== 'dclass') }, 0);
  assert.equal(r.dclassIn, 0);
  assert.equal(r.dclassLost, 0);
});
