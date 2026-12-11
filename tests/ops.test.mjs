import test from 'node:test';
import assert from 'node:assert/strict';
import { newSite, place } from '../src/site.js';
import { beds, cap, present, whyNotHire, hire, whyNotRequisition, requisitionCost, requisition, assign, payday, advance, validOps } from '../src/ops.js';

const M = 60000, H = 60 * M, DAY = 24 * H, WEEK = 7 * DAY, SEED = 7;
const deepFreeze = o => { for (const v of Object.values(o)) if (v && typeof v === 'object') deepFreeze(v); return Object.freeze(o) };
const go = (s, ms) => advance(s, ms, SEED);
const withQuarters = () => go(place(newSite(), 'quarters', -1, 2, 3), 30 * M);   // built at 30 min
const withDblock = () => go(place(newSite(), 'dblock', -1, 2, 3), 45 * M);
const researchers = n => { let s = withQuarters(); for (let i = 0; i < n; i++) s = hire(s, SEED); return go(s, 60 * M) };

test('new site has no staff and validates', () => {
  const s = newSite();
  assert.deepEqual(beds(s), { staff: 0, dclass: 0 });
  assert.equal(cap(s), 2);
  assert.ok(validOps(s));
});

test('hiring needs a built quarters, respects the cap and costs 100', () => {
  assert.equal(whyNotHire(newSite()), 'beds');
  assert.equal(whyNotHire(place(newSite(), 'quarters', -1, 2, 3)), 'beds');
  let s = withQuarters();
  assert.deepEqual(beds(s), { staff: 4, dclass: 0 });
  assert.equal(whyNotHire({ ...s, funding: 99 }), 'funds');
  const h = hire(s, SEED), r = h.staff[0];
  assert.equal(h.funding, s.funding - 100);
  assert.deepEqual({ ...r, code: 0 }, { id: 's1', kind: 'researcher', code: 0, rank: 1, at: null, arrive: s.t + 60 * M });
  assert.ok(r.code >= 1000 && r.code <= 9999);
  assert.equal(present(h, r), false);
  assert.equal(present(go(h, 59 * M), r), false);
  assert.equal(present(go(h, 60 * M), r), true);
  s = hire(h, SEED);   // pending hires count toward the cap
  assert.equal(whyNotHire(s), 'cap');
  assert.throws(() => hire(s, SEED), { message: 'cap' });
  const o = go(place({ ...s, funding: 2000 }, 'offices', 0, 2, 3), 30 * M);
  assert.equal(cap(o), 5);
  assert.equal(whyNotHire(hire(hire(o, SEED), SEED)), 'beds');
});

test('codes are deterministic for the same seed', () => {
  const s = withQuarters();
  assert.deepEqual(hire(s, SEED), hire(s, SEED));
  assert.deepEqual(hire(hire(s, 3), 3).staff.map(r => r.code), hire(hire(s, 3), 3).staff.map(r => r.code));
});

test('payday after one day with 2 researchers and nothing held is -80', () => {
  const s = researchers(2), d = go(s, DAY - s.t);
  assert.equal(d.funding - s.funding, -80);
  assert.equal(payday(s).funding, s.funding - 80);
});

test('payday may push funding below zero; hiring then fails funds', () => {
  const s = { ...researchers(1), funding: 10 }, d = go(s, DAY - s.t);
  assert.equal(d.funding, -30);
  assert.equal(whyNotHire(d), 'funds');
});

test('a boundary at the start of an advance was already processed', () => {
  const d = go(researchers(2), DAY - researchers(2).t);
  assert.equal(go(d, 0).funding, d.funding);
  assert.equal(go(d, H).funding, d.funding);
  assert.equal(go(d, DAY).funding, d.funding - 80);
});

test('requisition prices 60, 90, then 60 again after a week boundary', () => {
  assert.equal(whyNotRequisition(newSite()), 'beds');
  let s = withDblock();
  assert.equal(requisitionCost(s), 60);
  s = requisition(s, SEED);
  assert.equal(s.funding, withDblock().funding - 60);
  assert.deepEqual(s.staff.map(p => [p.kind, present(s, p)]), [['dclass', true]]);
  assert.equal(requisitionCost(s), 90);
  s = requisition(s, SEED);
  assert.equal(s.reqs, 2);
  assert.equal(whyNotRequisition({ ...s, funding: 119 }), 'funds');
  s = go(s, WEEK - s.t);
  assert.equal(s.reqs, 0);
  assert.equal(requisitionCost(s), 60);
  assert.equal(whyNotRequisition(s), 'beds');   // 2 requisitioned + 4 from the batch fill all 6 beds
  assert.throws(() => requisition(s, SEED), { message: 'beds' });
});

test('weekly batch fills free D-class beds up to 4', () => {
  let s = go(withDblock(), WEEK - 45 * M - 1);
  assert.equal(s.staff.length, 0);
  s = go(s, 1);
  assert.deepEqual(s.staff.map(p => p.kind), Array(4).fill('dclass'));
  assert.deepEqual(s.staff.map(p => p.id), ['s1', 's2', 's3', 's4']);
  assert.equal(s.sn, 5);
  s = go(s, WEEK);
  assert.equal(s.staff.length, 6);
  assert.equal(go(s, WEEK).staff.length, 6);
});

test('advance 24 h equals 24 advances of 1 h', () => {
  const r = researchers(1);   // a hire still arriving, a D-class, 4 h 17 min before the first week boundary
  const s = { ...requisition(hire(go(place(r, 'dblock', -1, 2, 4), WEEK - 4 * H - r.t - 17 * M), SEED), SEED), funding: 1000 };
  let step = s;
  for (let i = 0; i < 24; i++) step = go(step, H);
  const once = go(s, DAY);
  assert.deepEqual(once, step);
  assert.ok(once.staff.filter(p => p.kind === 'dclass').length > 1);   // the week boundary was crossed
});

test('assign', () => {
  const s = hire(researchers(1), SEED);
  assert.throws(() => assign(s, 's9', null), { message: 'missing' });
  assert.throws(() => assign(s, 's1', 'scp999'), { message: 'missing' });
  assert.throws(() => assign(s, 's2', null), { message: 'arriving' });
  assert.equal(assign(s, 's1', null).staff[0].at, null);
  const held = { ...s, held: [{ anomaly: 'scp999', room: 'r7' }] };
  assert.equal(assign(held, 's1', 'scp999').staff[0].at, 'scp999');
  assert.throws(() => assign({ ...held, tests: [{ anomaly: 'scp999', test: 'observe', staff: 's1', dclass: [], done: s.t + H }] }, 's1', null), { message: 'busy' });
});

test('pure', () => {
  const s = deepFreeze(researchers(1));
  hire(s, SEED); payday(s); go(s, WEEK);
  const d = deepFreeze(withDblock());
  requisition(d, SEED); go(d, WEEK);
});
