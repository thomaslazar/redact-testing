import test from 'node:test';
import assert from 'node:assert/strict';
import { newSite, place, whyNotRemove, remove } from '../src/site.js';
import { hire, requisition, assign, advance, validOps, requests, whyNotAccept, accept, whyNotTransfer, transfer,
  whyNotTest, startTest, testMinsLeft, rushTest, isRead } from '../src/ops.js';
import { ANOMALIES } from '../src/data/anomalies.js';

const M = 60000, H = 60 * M, DAY = 24 * H, SEED = 7;
const deepFreeze = o => { for (const v of Object.values(o)) if (v && typeof v === 'object') deepFreeze(v); return Object.freeze(o) };
const go = (s, ms, seed = SEED) => advance(s, ms, seed);
const dc = s => s.staff.filter(p => p.kind === 'dclass').length;

// r7 quarters, r8 safe cell, r9 lab, r10 D-block, r11 offices; all built at 60 min, then 2 researchers arrive at 120 min
const site = ({ lab = true, n = 2 } = {}) => {
  let s = { ...newSite(), funding: 5000 };
  for (const [type, depth, x, y] of [['quarters', -1, 2, 3], ['cellSafe', -1, 2, 1], ['lab', -1, 1, 2], ['dblock', -1, 3, 2], ['offices', 0, 2, 3]])
    if (lab || type !== 'lab') s = place(s, type, depth, x, y);
  s = go(s, H);
  for (let i = 0; i < n; i++) s = hire(s, SEED);
  return go(s, H);
};
const cell = s => s.rooms.find(r => r.type === 'cellSafe').id;
const held = (o, ids = ['s1', 's2']) => { let s = accept(site(o), 'scp999', 'r8'); for (const id of ids) s = assign(s, id, 'scp999'); return s };
const withD = (s, n = 1) => { for (let i = 0; i < n; i++) s = requisition(s, SEED); return s };

test('SCP-999 waits as a request; accept needs a built, empty safe cell', () => {
  const s = site();
  assert.deepEqual(requests(newSite()), ['scp999']);
  assert.equal(cell(s), 'r8');
  assert.equal(whyNotAccept(place(newSite(), 'cellSafe', -1, 2, 1), 'scp999', 'r7'), 'cell');   // still building
  assert.equal(whyNotAccept(s, 'scp999', 'r7'), 'cell');   // quarters
  assert.equal(whyNotAccept(s, 'scp999', 'r99'), 'missing');
  assert.equal(whyNotAccept(s, 'nope', 'r8'), 'missing');
  const a = accept(s, 'scp999', 'r8');
  assert.deepEqual(a.held, [{ anomaly: 'scp999', room: 'r8' }]);
  assert.deepEqual(a.files.scp999, { read: [], studied: 0, runs: 0 });
  assert.deepEqual(requests(a), []);
  assert.equal(whyNotAccept(a, 'scp999', 'r8'), 'missing');
  assert.equal(whyNotAccept({ ...a, held: [{ anomaly: 'other', room: 'r8' }] }, 'scp999', 'r8'), 'cell');   // cell taken
  assert.throws(() => accept(s, 'scp999', 'r7'), { message: 'cell' });
  assert.equal(whyNotRemove(a, 'r8'), 'occupied');
  assert.throws(() => remove(a, 'r8'), { message: 'occupied' });
});

test('payday adds the allowance and takes salaries', () => {
  const s = held(), d = go(s, DAY - s.t);
  assert.equal(d.funding - s.funding, 150 - 80);
});

test('two researchers study 2 each per hour; a third fails full; description reads at 20', () => {
  const s = held({ n: 3 });
  assert.throws(() => assign(s, 's3', 'scp999'), { message: 'full' });
  assert.equal(assign(s, 's1', 'scp999').staff[0].at, 'scp999');   // reassigning to the same anomaly is fine
  assert.equal(assign(assign(s, 's1', null), 's3', 'scp999').staff[2].at, 'scp999');
  assert.ok(isRead(s, 'scp999', 'intro'));
  const h = go(s, H);
  assert.equal(h.research - s.research, 4);
  assert.equal(h.files.scp999.studied, 4);
  assert.equal(isRead(go(s, 4 * H), 'scp999', 'description'), false);
  assert.ok(isRead(go(s, 5 * H), 'scp999', 'description'));
  assert.equal(isRead(go(s, 5 * H), 'scp999', 'appearance'), false);
});

test('a test needs a lab, a free assigned researcher and its D-class; one at a time', () => {
  assert.equal(whyNotTest(held({ lab: false }), 'scp999', 'observe'), 'lab');
  assert.equal(whyNotTest(held({}, []), 'scp999', 'observe'), 'staff');
  assert.equal(whyNotTest(held(), 'scp999', 'nope'), 'missing');
  assert.equal(whyNotTest(site(), 'scp999', 'observe'), 'missing');
  const s = held();
  assert.equal(whyNotTest(s, 'scp999', 'contact'), 'dclass');
  assert.throws(() => startTest(s, 'scp999', 'contact'), { message: 'dclass' });
  const t = startTest(withD(s), 'scp999', 'contact');
  assert.deepEqual(t.tests, [{ anomaly: 'scp999', test: 'contact', staff: 's1', dclass: ['s3'], done: s.t + 60 * M }]);
  assert.equal(whyNotTest(t, 'scp999', 'observe'), 'busy');
  assert.equal(testMinsLeft(t, 'scp999'), 60);
  assert.throws(() => assign(t, 's1', null), { message: 'busy' });
});

test('a finished test pays research, reads its section, logs and frees the researcher', () => {
  const s = held(), t = startTest(s, 'scp999', 'observe'), d = go(t, 30 * M);
  assert.equal(d.research - s.research, 5);
  assert.ok(isRead(d, 'scp999', 'appearance'));
  assert.deepEqual(d.files.scp999, { read: ['appearance'], studied: 0, runs: 1 });
  assert.equal(d.log.length, 1);
  assert.deepEqual({ ...d.log[0], outcome: 'A' }, { t: s.t + 30 * M, anomaly: 'scp999', test: 'observe', outcome: 'A' });
  assert.ok(['A', 'B'].includes(d.log[0].outcome));
  assert.deepEqual(d.tests, []);
  assert.equal(whyNotTest(d, 'scp999', 'observe'), null);
  assert.equal(go(startTest(d, 'scp999', 'observe'), 30 * M).files.scp999.read.length, 1);   // a rerun reads nothing new
});

test('the testing researcher does not study', () => {
  const s = held(), t = startTest(s, 'scp999', 'feeding');
  assert.equal(go(t, H).research - s.research, 2);
});

test('agitation B loses the D-class; A keeps it', () => {
  const s = startTest(withD(held(), 2), 'scp999', 'agitation');
  const runs = Array.from({ length: 40 }, (_, seed) => go(s, 4 * H, seed));
  const b = runs.find(d => d.log[0].outcome === 'B'), a = runs.find(d => d.log[0].outcome === 'A');
  assert.ok(a && b);
  assert.equal(dc(s) - dc(b), 1);
  assert.ok(!b.staff.some(p => p.id === s.tests[0].dclass[0]));
  assert.equal(dc(a), dc(s));
});

test('same seed and state give the same outcome', () => {
  const s = startTest(withD(held(), 2), 'scp999', 'agitation');
  assert.deepEqual(go(s, DAY), go(s, DAY));
  const outs = seed => { let d = held(); for (let i = 0; i < 6; i++) d = go(startTest(d, 'scp999', 'observe'), H, seed); return d.log.map(e => e.outcome).join('') };
  assert.equal(outs(3), outs(3));
});

test('a long absence equals hourly steps, with a test and study running', () => {
  const s = startTest(withD(held(), 2), 'scp999', 'agitation');
  let step = s;
  for (let i = 0; i < 24; i++) step = go(step, H);
  assert.deepEqual(go(s, DAY), step);
});

test('rush finishes a test on the next advance(…, 0)', () => {
  const t = startTest(held(), 'scp999', 'observe');
  assert.throws(() => rushTest(held(), 'scp999'), { message: 'missing' });
  assert.throws(() => rushTest({ ...t, funding: 14 }, 'scp999'), { message: 'funds' });
  const r = rushTest(t, 'scp999');
  assert.equal(t.funding - r.funding, 15);
  assert.equal(testMinsLeft(r, 'scp999'), 0);
  assert.throws(() => rushTest(r, 'scp999'), { message: 'built' });
  const d = go(r, 0);
  assert.equal(d.t, t.t);
  assert.deepEqual(d.tests, []);
  assert.equal(d.log.length, 1);
});

test('transfer out pays 400, frees cell and researchers, keeps the file; busy while testing', () => {
  const s = go(held(), 5 * H);
  assert.equal(whyNotTransfer(startTest(s, 'scp999', 'observe'), 'scp999'), 'busy');
  assert.throws(() => transfer(startTest(s, 'scp999', 'observe'), 'scp999'), { message: 'busy' });
  assert.equal(whyNotTransfer(site(), 'scp999'), 'missing');
  const o = transfer(s, 'scp999');
  assert.equal(o.funding - s.funding, 400);
  assert.deepEqual(o.held, []);
  assert.ok(o.staff.every(p => p.at === null));
  assert.deepEqual(o.files, s.files);
  assert.deepEqual(requests(o), ['scp999']);
  assert.ok(isRead(o, 'scp999', 'description'));
  assert.deepEqual(accept(o, 'scp999', 'r8').files, s.files);   // taken back in, the file is where it was
  assert.equal(whyNotRemove(o, 'r8'), null);
});

test('validOps checks held, tests, files and log against the data, and never throws', () => {
  const s = startTest(withD(go(startTest(withD(held(), 1), 'scp999', 'observe'), H), 1), 'scp999', 'contact');
  assert.ok(validOps(s));
  const test0 = o => ({ ...s, tests: [{ ...s.tests[0], ...o }] });
  for (const bad of [
    { ...s, held: [{ anomaly: 'scp999', room: 'r7' }] }, { ...s, held: [{ anomaly: 'scp999', room: 'r99' }] }, { ...s, held: [...s.held, ...s.held] }, { ...s, held: [null] },
    test0({ done: -1 }), test0({ done: 1.5 }), test0({ done: null }), test0({ test: 'nope' }), test0({ anomaly: 'nope' }), test0({ staff: 's9' }),
    test0({ staff: 's3' }), test0({ dclass: [] }), test0({ dclass: ['s1'] }), test0({ dclass: 'x' }), { ...s, tests: [...s.tests, ...s.tests] }, { ...s, tests: [null] },
    { ...s, files: { nope: { read: [], studied: 0, runs: 0 } } }, { ...s, files: { scp999: { read: ['nope'], studied: 0, runs: 0 } } },
    { ...s, files: { scp999: { read: [], studied: -1, runs: 0 } } }, { ...s, files: { scp999: { read: [], studied: 0, runs: 0.5 } } },
    { ...s, log: [{ ...s.log[0], outcome: 'C' }] }, { ...s, log: [{ ...s.log[0], test: 'nope' }] }, { ...s, log: [{ ...s.log[0], anomaly: 'nope' }] },
    { ...s, log: Array(51).fill(s.log[0]) }, { ...s, rooms: null }, null])
    assert.equal(validOps(bad), false, JSON.stringify(bad?.tests ?? bad));
  assert.ok(validOps({ ...s, tests: [], log: Array(50).fill(s.log[0]) }));
});

test('pure', () => {
  const s = deepFreeze(withD(held(), 2));
  transfer(s, 'scp999');
  const t = deepFreeze(startTest(s, 'scp999', 'agitation'));
  go(t, DAY); rushTest(t, 'scp999');
  for (let seed = 0; seed < 10; seed++) go(t, DAY, seed);
});

test('every test names a section of its anomaly and both outcome kinds exist', () => {
  for (const a of Object.values(ANOMALIES)) for (const x of a.tests) {
    assert.ok(a.sections.some(c => c.id === x.section), x.id);
    assert.ok(x.outcomes.every(o => o.w > 0 && o.lost <= x.dclass), x.id);
  }
});

test('every file section of every anomaly can be unlocked', () => {
  for (const A of Object.values(ANOMALIES)) for (const c of A.sections) {
    if (c.id === 'intro') continue;
    const n = A.tests.filter(d => d.section === c.id).length;
    if (c.id === 'description') assert.ok(A.describeAt > 0 && A.maxStudy > 0);
    else assert.ok(n >= 1, `${A.nameKey} ${c.id}`);
  }
});
