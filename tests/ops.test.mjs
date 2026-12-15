import test from 'node:test';
import assert from 'node:assert/strict';
import { newSite, place, remove } from '../src/site.js';
import { startPlan, planMove, applyPlan } from '../src/plan.js';
import { beds, cap, present, whyNotHire, hire, whyNotRequisition, requisitionCost, requisition, assign, payday, advance, validOps, able, guard, covered, posts, whyNotTest, startTest, occupancy } from '../src/ops.js';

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
  assert.deepEqual({ ...r, code: 0 }, { id: 's1', kind: 'researcher', code: 0, rank: 1, at: null, arrive: s.t + 60 * M, hurt: null });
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

test('requisition prices 60, 90, then 60 again after a day boundary', () => {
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
  s = go(s, DAY - s.t);
  assert.equal(s.reqs, 0);
  assert.equal(requisitionCost(s), 60);
  assert.equal(s.staff.length, 3);   // 2 requisitioned + 1 from the batch
});

test('daily batch adds 1 D-class while beds are free', () => {
  // unrest in an unguarded block may lose D-class; take a seed with a quiet week
  let seed = 1;
  while (advance(withDblock(), WEEK, seed).incidents.length) seed++;
  const run = (s, ms) => advance(s, ms, seed);
  let s = run(withDblock(), DAY - 45 * M - 1);
  assert.equal(s.staff.length, 0);
  s = run(s, 1);
  assert.deepEqual(s.staff.map(p => [p.id, p.kind]), [['s1', 'dclass']]);
  assert.equal(s.sn, 2);
  s = run(s, 5 * DAY);
  assert.equal(s.staff.length, 6);
  assert.equal(run(s, DAY).staff.length, 6);   // all 6 beds full
});

test('advance 24 h equals 24 advances of 1 h', () => {
  const r = researchers(1);   // a hire still arriving, a D-class, 4 h 17 min before a day boundary
  const s = { ...requisition(hire(go(place(r, 'dblock', -1, 2, 4), 2 * DAY - 4 * H - r.t - 17 * M), SEED), SEED), funding: 1000 };
  let step = s;
  for (let i = 0; i < 24; i++) step = go(step, H);
  const once = go(s, DAY);
  assert.deepEqual(once, step);
  assert.ok(once.staff.filter(p => p.kind === 'dclass').length > 1);   // the day boundary brought the batch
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
  const g = deepFreeze(guard(go(hire(guarded(), SEED, 'security'), H), 's1', 'r8'));
  guard(g, 's1', null); covered(g, 'r9'); posts(g); remove(g, 'r8'); applyPlan(g, planMove(g, startPlan(g), 'r8', -1, 1, 2)); go(g, WEEK);
});

// quarters r7 (-1,3,2), post r8 (-1,2,1), corridors r9 (-1,2,3, distance 2) and r10 (-1,2,4, distance 3), offices r11 (0,1,1)
const guarded = () => {
  let s = newSite();
  for (const [type, d, x, y] of [['quarters', -1, 3, 2], ['security', -1, 2, 1], ['corridor', -1, 2, 3], ['corridor', -1, 2, 4], ['offices', 0, 1, 1]]) s = place(s, type, d, x, y);
  return go(s, 30 * M);
};
const hurt = (s, id, until) => ({ ...s, staff: s.staff.map(p => p.id === id ? { ...p, hurt: until } : p) });

test('security hires need a bed, share the cap with researchers and cost 120', () => {
  assert.equal(whyNotHire(newSite(), 'security'), 'beds');
  const s = withQuarters();
  assert.equal(whyNotHire({ ...s, funding: 119 }, 'security'), 'funds');
  assert.equal(whyNotHire({ ...s, funding: 119 }), null);
  const h = hire(s, SEED, 'security');
  assert.equal(h.funding, s.funding - 120);
  assert.deepEqual({ ...h.staff[0], code: 0 }, { id: 's1', kind: 'security', code: 0, rank: 1, at: null, arrive: s.t + 60 * M, hurt: null });
  const two = hire(h, SEED);
  assert.equal(whyNotHire(two, 'security'), 'cap');
  assert.equal(whyNotHire(two), 'cap');
  let g = guarded();   // cap 5, 4 beds
  for (const k of ['security', 'researcher', 'security', 'researcher']) g = hire(g, SEED, k);
  assert.equal(whyNotHire(g, 'security'), 'beds');
});

test('guard errors and the two-guard limit', () => {
  let s = guarded();
  for (let i = 0; i < 3; i++) s = hire(s, SEED, 'security');
  s = hire(s, SEED);   // s4, a researcher
  assert.deepEqual(s.staff.map(p => p.kind), ['security', 'security', 'security', 'researcher']);
  assert.throws(() => guard(s, 's1', 'r8'), { message: 'arriving' });
  s = go(s, H);
  assert.throws(() => guard(s, 's9', 'r8'), { message: 'missing' });
  assert.throws(() => guard(s, 's4', 'r8'), { message: 'missing' });
  assert.throws(() => guard(s, 's1', 'r9'), { message: 'missing' });
  assert.throws(() => guard(s, 's1', 'r99'), { message: 'missing' });
  assert.throws(() => guard(hurt(s, 's1', s.t + H), 's1', 'r8'), { message: 'hurt' });
  s = guard(guard(s, 's1', 'r8'), 's2', 'r8');
  assert.deepEqual(posts(s), [{ room: 'r8', guards: ['s1', 's2'] }]);
  assert.throws(() => guard(s, 's3', 'r8'), { message: 'full' });
  assert.equal(guard(s, 's1', 'r8').staff[0].at, 'r8');   // already there
  assert.deepEqual(posts(guard(s, 's1', null)), [{ room: 'r8', guards: ['s2'] }]);
  assert.equal(guard(hurt(s, 's1', s.t + H), 's1', null).staff[0].at, null);   // a hurt guard can stand down
});

test('coverage: distance 2 on the same level, an able guard', () => {
  let s = hire(guarded(), SEED, 'security');
  assert.equal(covered(s, 'r9'), false);
  s = guard(go(s, H), 's1', 'r8');
  assert.equal(able(s, s.staff[0]), true);
  assert.equal(covered(s, 'r8'), true);
  assert.equal(covered(s, 'r9'), true);
  assert.equal(covered(s, 'r10'), false);
  assert.equal(covered(s, 'r4'), false);   // admin, right above the post
  assert.equal(covered(s, 'r99'), false);
  const h = hurt(s, 's1', s.t + 30 * M);
  assert.equal(able(h, h.staff[0]), false);
  assert.equal(covered(h, 'r9'), false);
  assert.equal(covered(go(h, 30 * M), 'r9'), true);   // healed without an event
  const late = { ...s, staff: s.staff.map(p => ({ ...p, arrive: s.t + M })) };
  assert.equal(covered(late, 'r9'), false);
});

test('a hurt researcher neither studies, gets assigned nor starts a test, then recovers', () => {
  const s = go(place(researchers(1), 'lab', -1, 3, 2), 60 * M);   // t = 2.5 h, lab built
  const held = assign({ ...s, held: [{ anomaly: 'scp999', room: 'r7' }] }, 's1', 'scp999');
  const h = hurt(held, 's1', held.t + H);   // fit again at 3.5 h
  assert.throws(() => assign(hurt({ ...held, staff: s.staff }, 's1', s.t + H), 's1', 'scp999'), { message: 'hurt' });
  assert.equal(whyNotTest(held, 'scp999', 'observe'), null);
  assert.equal(whyNotTest(h, 'scp999', 'observe'), 'staff');
  assert.throws(() => startTest(h, 'scp999', 'observe'), { message: 'staff' });
  assert.equal(go(held, 30 * M).research, held.research + 2);
  assert.equal(go(h, 30 * M).research, h.research);   // 3 h boundary: hurt
  assert.equal(go(h, 90 * M).research, h.research + 2);   // 4 h boundary: fit again, no event needed
});

test('payday pays security salaries too', () => {
  const s = go(hire(researchers(1), SEED, 'security'), H), d = go(s, DAY - s.t);
  assert.equal(d.funding - s.funding, -90);
  assert.equal(payday(hurt(s, 's2', s.t + DAY)).funding, s.funding - 90);   // hurt staff still get paid
});

test('demolishing or moving a post unassigns its guards', () => {
  const s = guard(go(hire(guarded(), SEED, 'security'), H), 's1', 'r8');
  assert.equal(remove(s, 'r8').staff[0].at, null);
  const m = applyPlan(s, planMove(s, startPlan(s), 'r8', -1, 1, 2));
  assert.equal(m.staff[0].at, null);
  assert.equal(m.staff.length, 1);
  assert.equal(applyPlan(s, planMove(s, startPlan(s), 'r10', -1, 1, 3)).staff[0].at, 'r8');   // other moves keep the post
});

test('a relocating post covers nothing until the move finishes, then covers from the new spot', () => {
  const s = guard(go(hire(guarded(), SEED, 'security'), H), 's1', 'r8');
  assert.equal(covered(s, 'r10'), false);   // distance 3 from (2,1)
  const m = guard(applyPlan(s, planMove(s, startPlan(s), 'r8', -1, 1, 3)), 's1', 'r8');   // re-posted while relocating
  assert.equal(m.staff[0].at, 'r8');
  assert.equal(covered(m, 'r8'), false);
  assert.equal(covered(m, 'r10'), false);
  const done = go(m, 8 * M);   // a move takes a quarter of 30 min
  assert.equal(covered(done, 'r10'), true);
  assert.equal(covered(done, 'r9'), true);
});

test('occupancy: pooled beds split in room-id order, posts, labs, nothing elsewhere', () => {
  let s = place(guarded(), 'quarters', -1, 4, 2);   // r12: 'r12' sorts before 'r7' as text, after it by number
  s = place(place(s, 'dblock', -1, 1, 2), 'lab', -1, 3, 3);   // r13, r14
  assert.equal(occupancy(s, 'r12'), null);   // not built yet
  s = { ...go(s, 60 * M), funding: 5000 };
  for (const k of ['security', 'researcher', 'security', 'researcher', 'researcher']) s = hire(s, SEED, k);
  assert.deepEqual(occupancy(s, 'r7'), { n: 4, of: 4, who: ['s1', 's2', 's3', 's4'] });   // pending hires hold their beds
  assert.deepEqual(occupancy(s, 'r12'), { n: 1, of: 4, who: ['s5'] });
  s = go(s, H);
  s = guard(s, 's1', 'r8');
  assert.deepEqual(occupancy(s, 'r8'), { n: 1, of: 2, who: ['s1'] });
  s = requisition(s, SEED);
  assert.deepEqual(occupancy(s, 'r13'), { n: 1, of: 6, who: ['s6'] });
  assert.deepEqual(occupancy(s, 'r14'), { n: 0, of: null, who: [] });
  const t = startTest(assign({ ...s, held: [{ anomaly: 'scp999', room: 'r9' }] }, 's2', 'scp999'), 'scp999', 'observe');
  assert.deepEqual(occupancy(t, 'r14'), { n: 1, of: null, who: ['s2'] });
  for (const id of ['r9', 'r11', 'r1', 'r99']) assert.equal(occupancy(s, id), null);
  const m = applyPlan(s, planMove(s, startPlan(s), 'r7', -1, 4, 3));   // a relocating room keeps its beds and people
  assert.deepEqual(occupancy(m, 'r7'), occupancy(s, 'r7'));
});
