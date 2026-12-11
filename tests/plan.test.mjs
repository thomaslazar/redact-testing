import test from 'node:test';
import assert from 'node:assert/strict';
import { newSite, place, advance, dig, built, rush, rushCost, roomAt } from '../src/site.js';
import { hire } from '../src/ops.js';
import { startPlan, whyNotPut, planAdd, planMove, planRemove, summary, applyPlan, validPlan } from '../src/plan.js';

const M = 60000;
const dug = s => advance(dig(s), 240 * M);
const deepFreeze = o => { for (const v of Object.values(o)) if (v && typeof v === 'object') deepFreeze(v); return Object.freeze(o) };
const withLab = () => place(newSite(), 'lab', -1, 2, 3);   // r7, building 60 minutes
const builtLab = () => advance(withLab(), 60 * M);

test('start copies the layout', () => {
  const s = newSite(), p = startPlan(s);
  assert.equal(p.rooms.length, 6);
  assert.deepEqual(p.rooms.map(r => r.id), ['r1', 'r2', 'r3', 'r4', 'r5', 'r6']);
  assert.equal(p.next, 1);
  assert.equal(summary(s, p).why, 'same');
});

test('add without link is allowed in the draft but blocks confirm', () => {
  const s = newSite(), p = planAdd(s, startPlan(s), 'lab', -1, 0, 0);
  const sum = summary(s, p);
  assert.deepEqual(sum.bad, { n1: 'link' });
  assert.equal(sum.why, 'link');
  const before = JSON.stringify(s);
  assert.throws(() => applyPlan(s, p), { message: 'link' });
  assert.equal(JSON.stringify(s), before);
});

test('chain added in any order confirms', () => {
  const s = newSite();
  let p = startPlan(s);
  for (const y of [5, 4, 3]) p = planAdd(s, p, 'corridor', -1, 2, y);
  const sum = summary(s, p);
  assert.equal(sum.why, null);
  assert.equal(sum.cost, 60);
  const t = applyPlan(s, p);
  assert.equal(t.funding, 1440);
  const fresh = t.rooms.filter(r => r.type === 'corridor');
  assert.deepEqual(fresh.map(r => r.id), ['r7', 'r8', 'r9']);
  assert.equal(t.next, 10);
  assert.ok(fresh.every(r => !built(t, r) && r.done === 5 * M));
});

test('move a built lab', () => {
  const s = builtLab(), p = planMove(s, startPlan(s), 'r7', -1, 3, 2);
  assert.equal(summary(s, p).fees, 63);
  const t = applyPlan(s, p), lab = roomAt(t, -1, 3, 2);
  assert.equal(lab.id, 'r7');
  assert.equal(t.funding, s.funding - 63);
  assert.equal(built(t, lab), false);
  assert.equal(built(advance(t, 15 * M), lab), true);
  assert.equal(rushCost(15), 8);
  assert.equal(rush(t, 'r7').funding, t.funding - 8);
});

test('move an unbuilt lab is free and keeps its time', () => {
  const s = advance(withLab(), 10 * M), p = planMove(s, startPlan(s), 'r7', -1, 3, 2);
  assert.equal(summary(s, p).fees, 0);
  const t = applyPlan(s, p);
  assert.equal(roomAt(t, -1, 3, 2).done, s.rooms.find(r => r.id === 'r7').done);
  assert.equal(t.funding, s.funding);
});

test('remove refunds like demolish', () => {
  const a = withLab(), b = builtLab();
  assert.equal(summary(a, planRemove(a, startPlan(a), 'r7')).refunds, 250);
  const sum = summary(b, planRemove(b, startPlan(b), 'r7'));
  assert.equal(sum.refunds, 125);
  assert.equal(sum.net, -125);
  const t = applyPlan(b, planRemove(b, startPlan(b), 'r7'));
  assert.equal(t.funding, b.funding + 125);
  assert.equal(t.rooms.length, 6);
});

test('fixed rooms cannot be moved or removed', () => {
  const s = newSite(), p = startPlan(s);
  assert.throws(() => planMove(s, p, 'r1', 0, 0, 0), { message: 'fixed' });
  assert.throws(() => planRemove(s, p, 'r1'), { message: 'fixed' });
  assert.throws(() => planAdd(s, p, 'elevator', -1, 0, 0), { message: 'fixed' });
  assert.throws(() => planMove(s, p, 'r99', -1, 0, 0), { message: 'missing' });
  assert.throws(() => planRemove(s, p, 'r99'), { message: 'missing' });
});

test('put reasons', () => {
  const s = newSite(), p = startPlan(s);
  assert.equal(whyNotPut(s, p, 'lab', -2, 0, 0), 'level');
  assert.equal(whyNotPut(s, p, 'offices', -1, 0, 0), 'zone');
  const d = dug(s);
  assert.equal(whyNotPut(d, startPlan(d), 'vaultKeter', -2, 5, 5), 'bounds');
  assert.equal(whyNotPut(s, p, 'lab', -1, 2, 2), 'taken');
  assert.equal(whyNotPut(s, p, 'lab', -1, 0, 0), null);
  const m = planAdd(s, p, 'lab', -1, 2, 3);
  assert.equal(whyNotPut(s, m, 'lab', -1, 2, 3), 'taken');
  assert.equal(whyNotPut(s, m, 'lab', -1, 2, 3, 'n1'), null);
});

test('funds', () => {
  const s = { ...newSite(), funding: 100 }, p = planAdd(s, startPlan(s), 'lab', -1, 2, 3);
  assert.equal(summary(s, p).why, 'funds');
  assert.throws(() => applyPlan(s, p), { message: 'funds' });
});

test('site changes under the draft', () => {
  const s = withLab(), p = planMove(s, startPlan(s), 'r7', -1, 3, 2);
  assert.equal(summary(s, p).fees, 0);
  assert.equal(summary(advance(s, 60 * M), p).fees, 63);
});

test('pure', () => {
  const s = deepFreeze(builtLab());
  let p = deepFreeze(startPlan(s));
  p = deepFreeze(planAdd(s, p, 'corridor', -1, 1, 2));
  p = deepFreeze(planMove(s, p, 'r7', -1, 3, 2));
  p = deepFreeze(planRemove(s, p, 'n1'));
  p = deepFreeze(planAdd(s, p, 'corridor', -1, 1, 2));
  whyNotPut(s, p, 'lab', -1, 0, 0);
  assert.equal(summary(s, p).why, null);
  assert.ok(applyPlan(s, p));
});

test('a crafted plan on a closed level or wrong zone is flagged', () => {
  const s = newSite(), mk = (type, depth) => ({ rooms: [...startPlan(s).rooms, { id: 'n1', type, depth, x: 3, y: 2 }], next: 2 });
  const a = summary(s, mk('lab', -2)), b = summary(s, mk('offices', -1));
  assert.deepEqual([a.bad.n1, a.why], ['level', 'level']);
  assert.deepEqual([b.bad.n1, b.why], ['zone', 'zone']);
});

test('relocated room refunds half when removed, even mid-move', () => {
  const b = builtLab(), t = applyPlan(b, planMove(b, startPlan(b), 'r7', -1, 3, 2));
  assert.equal(roomAt(t, -1, 3, 2).moved, true);
  assert.ok(!built(t, roomAt(t, -1, 3, 2)));
  const p = planRemove(t, startPlan(t), 'r7');
  assert.equal(summary(t, p).refunds, 125);
  assert.equal(applyPlan(t, p).funding, t.funding + 125);
});

test('validPlan refuses an existing id retyped', () => {
  const s = withLab(), p = startPlan(s);
  assert.ok(validPlan(s, p));
  assert.equal(validPlan(s, { ...p, rooms: p.rooms.map(r => r.id === 'r7' ? { ...r, type: 'corridor' } : r) }), false);
});

test('a draft dropping beds below need does not confirm; moving the bed room or adding new beds is no help', () => {
  const s = hire(advance(place(newSite(), 'quarters', -1, 2, 3), 30 * M), 1);   // r7, one hire on the way
  const p = planRemove(s, startPlan(s), 'r7');
  assert.equal(summary(s, p).why, 'beds');
  assert.throws(() => applyPlan(s, p), { message: 'beds' });
  assert.equal(summary(s, planAdd(s, p, 'quarters', -1, 2, 3)).why, 'beds');
  assert.equal(summary(s, planMove(s, startPlan(s), 'r7', -1, 3, 2)).why, null);
});

test('held cells cannot be moved or removed in a draft', () => {
  const c = place(newSite(), 'cellSafe', -1, 2, 3), s = { ...c, held: [{ anomaly: 'scp999', room: 'r7' }] }, p = startPlan(s);
  assert.throws(() => planMove(s, p, 'r7', -1, 3, 2), { message: 'occupied' });
  assert.throws(() => planRemove(s, p, 'r7'), { message: 'occupied' });
  // a draft made before the anomaly arrived
  for (const d of [planRemove(c, p, 'r7'), planMove(c, p, 'r7', -1, 3, 2)]) {
    assert.equal(summary(s, d).why, 'occupied');
    assert.throws(() => applyPlan(s, d), { message: 'occupied' });
  }
});
