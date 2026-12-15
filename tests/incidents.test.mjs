import test from 'node:test';
import assert from 'node:assert/strict';
import { newSite, place } from '../src/site.js';
import { hire, requisition, assign, guard, accept, transfer, startTest, advance, validOps } from '../src/ops.js';
import { roll } from '../src/incidents.js';
import { INCIDENTS } from '../src/data/incidents.js';
import { newSave, validSave } from '../src/save.js';

const M = 60000, H = 60 * M, DAY = 24 * H, SEED = 7;
const deepFreeze = o => { for (const v of Object.values(o)) if (v && typeof v === 'object') deepFreeze(v); return Object.freeze(o) };
const go = (s, ms, seed = SEED) => advance(s, ms, seed);
const dc = s => s.staff.filter(p => p.kind === 'dclass').length;
// one kind only, certain to happen
const only = (kind, extra = {}) => ({ [kind]: { ...INCIDENTS[kind], chance: kind === 'fault' ? { safe: 1 } : 1, ...extra } });

// depth -1: quarters r7 (2,3), safe cell r8 (2,1), lab r9 (1,2), D-block r10 (3,2), post r12 (3,1); offices r11 on the surface.
// The post reaches the cell and the D-block. s1, s2 researchers on SCP-999, s3 a guard (not posted), s4, s5 D-class; t = 2 h.
const base = () => {
  let s = { ...newSite(), funding: 5000 };
  for (const [type, d, x, y] of [['quarters', -1, 2, 3], ['cellSafe', -1, 2, 1], ['lab', -1, 1, 2], ['dblock', -1, 3, 2], ['offices', 0, 2, 3], ['security', -1, 3, 1]])
    s = place(s, type, d, x, y);
  s = go(s, H);
  s = go(hire(hire(hire(s, SEED), SEED), SEED, 'security'), H);
  s = assign(assign(accept(s, 'scp999', 'r8'), 's1', 'scp999'), 's2', 'scp999');
  return requisition(requisition(s, SEED), SEED);
};
const posted = () => guard(base(), 's3', 'r12');
const rec = (kind, o) => ({ t: 2 * H, kind, room: 'r8', covered: false, lost: [], hurt: [], ...o });

test('fault: repair 40 covered, 120 uncovered, may push funding below zero', () => {
  const s = base(), p = posted();
  assert.equal(s.t, 2 * H);
  const u = roll(s, SEED, only('fault'));
  assert.equal(u.funding, s.funding - 120);
  assert.deepEqual(u.incidents, [rec('fault', { anomaly: 'scp999' })]);
  const c = roll(p, SEED, only('fault'));
  assert.equal(c.funding, p.funding - 40);
  assert.deepEqual(c.incidents, [rec('fault', { anomaly: 'scp999', covered: true })]);
  assert.equal(roll({ ...s, funding: 50 }, SEED, only('fault')).funding, -70);
  assert.ok(validOps(u) && validOps(c));
});

test('unrest: uncovered loses one D-class; covered may hurt the posted guard', () => {
  const s = base(), p = posted();
  const u = roll(s, SEED, only('unrest'));
  assert.equal(dc(u), 1);
  assert.deepEqual(u.incidents, [rec('unrest', { room: 'r10', lost: ['s4'] })]);
  const c = roll(p, SEED, only('unrest', { covered: { hurt: 1, hours: 12 } }));
  assert.equal(dc(c), 2);
  assert.equal(c.staff.find(x => x.id === 's3').hurt, p.t + 12 * H);
  assert.deepEqual(c.incidents, [rec('unrest', { room: 'r10', covered: true, hurt: ['s3'] })]);
  const calm = roll(p, SEED, only('unrest', { covered: { hurt: 0, hours: 12 } }));
  assert.deepEqual(calm.staff, p.staff);
  assert.deepEqual(calm.incidents, [rec('unrest', { room: 'r10', covered: true })]);
  // D-class out on a test are not in the block
  const busy = { ...s, staff: s.staff.filter(x => x.id !== 's5') };
  assert.deepEqual(roll(startTest(busy, 'scp999', 'contact'), SEED, only('unrest')).incidents, []);
  assert.ok(validOps(u) && validOps(c));
});

test('accident: the test’s researcher is hurt for 12 h, the test still finishes', () => {
  const s = startTest(base(), 'scp999', 'observe');   // s1, 30 min
  const a = roll(s, SEED, only('accident'));
  assert.equal(a.staff[0].hurt, s.t + 12 * H);
  assert.deepEqual(a.incidents, [rec('accident', { anomaly: 'scp999', hurt: ['s1'] })]);
  const later = go(a, H);
  assert.equal(later.log.length, 1);
  assert.equal(later.tests.length, 0);
  assert.equal(later.research - a.research, 5 + 2);   // the test's 5, then only s2 studies at 3 h
  assert.equal(go(s, H).research - s.research, 5 + 4);
});

test('hug: covered costs nothing; uncovered loses the next study of SCP-999 only', () => {
  const s = base(), p = posted();
  const u = roll(s, SEED, only('hug'));
  assert.equal(u.funding, s.funding);
  assert.deepEqual(u.incidents, [rec('hug', { anomaly: 'scp999' })]);
  assert.deepEqual(roll(p, SEED, only('hug')).incidents, [rec('hug', { anomaly: 'scp999', covered: true })]);
  // the hour's roll lands just before study at the same instant
  const at3 = h => ({ ...s, incidents: [rec('hug', { t: 3 * H, anomaly: 'scp999', covered: !h })] });
  assert.equal(go(s, H).research - s.research, 4);
  assert.equal(go(at3(true), H).research - s.research, 0);
  assert.equal(go(at3(true), 2 * H).research - s.research, 4);   // back to work at 4 h
  assert.equal(go(at3(false), H).research - s.research, 4);
});

test('a transferred-out anomaly has no faults or hugs', () => {
  const s = transfer(base(), 'scp999');
  assert.deepEqual(roll(s, SEED, { ...only('fault'), ...only('hug') }).incidents, []);
});

test('roll is pure and deterministic, and caps the record at 50', () => {
  const s = deepFreeze(posted());
  assert.deepEqual(roll(s, SEED), roll(s, SEED));
  const full = { ...s, incidents: Array.from({ length: 50 }, (_, i) => rec('fault', { t: i, anomaly: 'scp999' })) };
  const r = roll(full, SEED, only('fault'));
  assert.equal(r.incidents.length, 50);
  assert.equal(r.incidents[49].t, 2 * H);
  assert.equal(r.incidents[0].t, 1);
  let seed = 1;
  while (!go(s, DAY, seed).incidents.length) seed++;
  assert.deepEqual(go(s, DAY, seed), go(s, DAY, seed));
});

test('advance 24 h equals 24 advances of 1 h with incidents, a post and a running test', () => {
  const s = startTest(posted(), 'scp999', 'agitation');
  let seed = 1;
  while (!go(s, DAY, seed).incidents.length) seed++;
  let step = s;
  for (let i = 0; i < 24; i++) step = go(step, H, seed);
  assert.deepEqual(go(s, DAY, seed), step);
});

test('validOps checks incident records and never throws', () => {
  const s = base(), ok = rec('unrest', { room: 'r10', lost: ['s9'] });
  assert.ok(validOps({ ...s, incidents: [ok, rec('hug', { anomaly: 'scp999' })] }));
  for (const bad of [null, 5, [], { ...ok, kind: 'riot' }, { ...ok, kind: 'toString' }, { ...ok, t: -1 }, { ...ok, t: 1.5 }, { ...ok, room: 5 },
    { ...ok, covered: 1 }, { ...ok, lost: null }, { ...ok, hurt: [5] }, { ...ok, lost: ['x'] }, { ...ok, anomaly: 'scp000' }])
    assert.equal(validOps({ ...s, incidents: [bad] }), false, JSON.stringify(bad));
  // hurt ids must be staff on the payroll who are not D-class; lost ids are removed D-class and need not exist
  assert.ok(validOps({ ...s, incidents: [rec('accident', { anomaly: 'scp999', hurt: ['s1'] }), rec('unrest', { room: 'r10', hurt: ['s3'] })] }));
  for (const hurt of [['s9'], ['s4'], ['s1', 's99']])
    assert.equal(validOps({ ...s, incidents: [rec('unrest', { room: 'r10', hurt })] }), false, JSON.stringify(hurt));
  const d = newSave(() => [1, 2, 3], 0);
  assert.ok(validSave({ ...d, site: { ...d.site, incidents: [rec('fault', { room: 'r1' })] } }));
  assert.equal(validSave({ ...d, site: { ...d.site, incidents: [rec('accident', { room: 'r1', hurt: ['s1'] })] } }), false);
  assert.equal(validSave({ ...d, site: { ...d.site, incidents: [{ ...rec('fault'), kind: 'riot' }] } }), false);
});
