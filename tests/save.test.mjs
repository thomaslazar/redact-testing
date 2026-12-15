import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CURRENT, newSave, validSave, migrate, startSession, markBackedUp, needsBackup, encodeCode, decodeCode } from '../src/save.js';
import { validPlan, startPlan } from '../src/plan.js';
import { built, roomAt, minsLeft, digMinsLeft } from '../src/site.js';
import { present, beds } from '../src/ops.js';

const rand = () => [1, 2, 3];
const now = Date.UTC(2026, 11, 11, 12);
const doc = () => newSave(rand, now);
const ops0 = { research: 0, staff: [], held: [], tests: [], files: {}, log: [], reqs: 0, sn: 1, incidents: [] };
const f = n => JSON.parse(readFileSync(new URL(`./fixtures/saves/${n}.json`, import.meta.url)));

test('newSave shape', () => {
  const d = doc();
  assert.equal(CURRENT, 4);
  assert.deepEqual(Object.keys(d), ['v', 'id', 'created', 'saved', 'real', 'seed', 'sessions', 'backedUp', 'site', 'plan', 'flags']);
  assert.equal(d.real, now); assert.equal(d.created, '2026-12-11T12:00:00.000Z'); assert.equal(d.seed, 3);
  assert.match(d.id, /^[0-9a-f]{16}$/);
  assert.ok(validSave(d));
});

test('validSave rejects bad docs', () => {
  const d = doc(), { id, ...noId } = d;
  for (const bad of [null, noId, { ...d, v: 5 }, { ...d, v: 3 }, { ...d, plan: 5 }, { ...d, sessions: -1 }, { ...d, site: null }, { ...d, real: -1 }, { ...d, real: 1.5 }, { ...d, real: NaN }, { ...d, real: undefined }, { ...d, flags: [] }])
    assert.equal(validSave(bad), false);
});

test('v1 fixture: a built lab, a corridor in progress, -2 being dug; unchanged by migrate', () => {
  const d = f('v1'), s = d.site;
  assert.ok(built(s, roomAt(s, -1, 3, 3)) && roomAt(s, -1, 3, 3).type === 'lab');
  assert.ok(!built(s, roomAt(s, -1, 1, 2)) && minsLeft(s, roomAt(s, -1, 1, 2)) > 0);
  assert.ok(digMinsLeft(s) > 0);
  const m = migrate(f('v1'));
  assert.equal(m.v, 4); assert.equal(m.plan, null);
  assert.deepEqual(m, { ...d, v: 4, plan: null, site: { ...s, ...ops0 } });
});

test('migrate newer throws, garbage is bad', () => {
  assert.throws(() => migrate({ ...doc(), v: 5 }), { message: 'newer' });
  assert.throws(() => migrate({ ...doc(), site: { t: -1 } }), { message: 'bad' });
});

test('backup reminder', () => {
  let d = doc();
  for (let i = 0; i < 5; i++) d = startSession(d);
  assert.equal(needsBackup(d), 5);
  assert.equal(needsBackup(markBackedUp(d)), 0);
});

test('code roundtrip', async () => {
  for (const d of [doc(), migrate(f('v3')), { ...doc(), plan: startPlan(doc().site) }]) {
    const c = await encodeCode(d);
    assert.ok(c.startsWith('RD1.'));
    assert.deepEqual(await decodeCode(c), d);
    assert.deepEqual(await decodeCode(c.replace(/(.{10})/g, '$1\n ')), d);
  }
});

test('decodeCode errors', async () => {
  await assert.rejects(decodeCode('hello'), { message: 'bad' });
  await assert.rejects(decodeCode('FR1.abc'), { message: 'bad' });
  await assert.rejects(decodeCode('RD1.@@@'), { message: 'bad' });
  await assert.rejects(decodeCode(await encodeCode({ ...doc(), v: 5 })), { message: 'newer' });
});

test('v2 fixture: a draft moving the lab and adding a corridor migrates to v4', () => {
  const d = f('v2'), m = migrate(f('v2'));
  assert.deepEqual(m, { ...d, v: 4, site: { ...d.site, ...ops0 } });
  assert.equal(m.plan.rooms.find(r => r.id === 'r8').y, 4);
});

test('v3 fixture: quarters, a D-block, an arrived and a pending researcher, one D-class; migrates to v4', () => {
  const v3 = f('v3'), d = migrate(f('v3'));
  assert.ok(validSave(d));
  assert.deepEqual(d, { ...v3, v: 4, site: { ...v3.site, staff: v3.site.staff.map(s => ({ ...s, hurt: null })), incidents: [] } });
  assert.deepEqual(migrate(structuredClone(d)), d);
  assert.deepEqual(d.site.staff.map(s => [s.id, s.kind, present(d.site, s)]), [['s1', 'researcher', true], ['s2', 'researcher', false], ['s3', 'dclass', true]]);
  assert.deepEqual(beds(d.site), { staff: 4, dclass: 6 });
});

test('validSave refuses bad staff and never throws', () => {
  const d = migrate(f('v3')), site = o => ({ ...d, site: { ...d.site, ...o } }), staff = (i, o) => site({ staff: d.site.staff.map((s, j) => j === i ? { ...s, ...o } : s) });
  for (const bad of [staff(0, { at: 'scp999' }), staff(0, { id: 's4' }), staff(0, { id: 's2' }), staff(0, { kind: 'guard' }), staff(0, { code: 999 }), staff(2, { at: 'scp999' }),
    staff(0, { arrive: -1 }), site({ reqs: -1 }), site({ research: 1.5 }), site({ sn: 0 }), site({ staff: 'x' }), site({ staff: [null] }), site({ held: 'x' }), site({ files: [] }),
    site({ files: { scp999: { read: 'x' } } }), site({ log: [{ t: 0 }] }), site({ log: null }), site({ tests: [{ anomaly: 'scp999', test: 'nope' }] }), site({ held: [{ anomaly: 'x', room: 'r7' }] })])
    assert.equal(validSave(bad), false);
});

test('save validation accepts moved: true only', () => {
  const d = doc(), mv = v => ({ ...d, site: { ...d.site, rooms: d.site.rooms.map((r, i) => i ? r : { ...r, moved: v }) } });
  assert.ok(validSave(mv(true)));
  assert.equal(validSave(mv('x')), false);
});

test('validPlan refuses bad drafts and never throws', () => {
  const s = doc().site, p = { ...startPlan(s), next: 3 }, add = r => ({ ...p, rooms: [...p.rooms, r] });
  const lab = { id: 'n1', type: 'lab', depth: -1, x: 0, y: 0 };   // free, in bounds, known id
  assert.ok(validPlan(s, p) && validPlan(s, add(lab)));
  const same = id => p.rooms.find(r => r.id === id);
  for (const bad of [add({ ...lab, id: 'r99' }), add({ ...lab, id: 'n3' }), add({ ...lab, id: 'n0' }), add({ ...lab, id: 'n01' }), add({ ...lab, id: 'x1' }),
    add({ ...lab, x: 2, y: 2 }), add({ ...same('r1'), x: 0, y: 0 }),
    { ...p, rooms: p.rooms.map(r => r.id === 'r2' ? { ...r, x: 3 } : r) }, { ...p, rooms: p.rooms.slice(1) },
    add({ ...lab, type: 'nope' }), add({ ...lab, type: 'elevator', x: 0, y: 0 }), add({ ...lab, depth: 5 }), add({ ...lab, x: 9 }), { ...p, next: 0 }, { ...p, next: 1.5 },
    { ...p, rooms: p.rooms.map(r => r.id === 'r1' ? { ...r, type: 'lab' } : r) }, add({ ...lab, done: 0 }), add({ id: 'n2', type: 'lab', depth: -1, x: 1 }),
    null, 5, [], { rooms: 'x', next: 1 }, { ...p, rooms: [null] }, { ...p, rooms: [7] }])
    assert.equal(validPlan(s, bad), false, JSON.stringify(bad));
});

test('validSave refuses unsafe integers and does not throw', () => {
  for (const [k, v] of [['t', 1e300], ['sn', 1e21]]) {
    const d = doc(); d.site = { ...d.site, [k]: v };
    assert.equal(validSave(d), false);
  }
});

test('v4: guards only at a security post, at most 2; hurt null or a time; incidents a short list', () => {
  const d = migrate(f('v3')), post = { id: 'r12', type: 'security', depth: -1, x: 3, y: 2, done: 0 };
  const site = o => ({ ...d, site: { ...d.site, rooms: [...d.site.rooms, post], next: 13, ...o } });
  const staff = (o, n = 1) => site({ staff: d.site.staff.map((s, j) => j < n ? { ...s, ...o } : s) });
  assert.ok(validSave(site({})));
  assert.ok(validSave(staff({ kind: 'security', at: 'r12' }, 2)));
  assert.ok(validSave(staff({ kind: 'security', at: 'r12', hurt: 5 })));
  const moving = staff({ kind: 'security', at: 'r12' }); moving.site.rooms = moving.site.rooms.map(r => r.id === 'r12' ? { ...r, done: d.site.t + 1, moved: true } : r);
  assert.ok(validSave(moving));
  const building = staff({ kind: 'security', at: 'r12' }); building.site.rooms = building.site.rooms.map(r => r.id === 'r12' ? { ...r, done: d.site.t + 1 } : r);
  for (const bad of [building, staff({ kind: 'security', at: 'r10' }), staff({ kind: 'security', at: 'r99' }), staff({ kind: 'security', at: 'scp999' }), staff({ at: 'r12' }),
    staff({ kind: 'security', at: 'r12' }, 3), staff({ hurt: 1.5 }), staff({ hurt: 'x' }), staff({ hurt: -1 }), staff({ hurt: 1e300 }), staff({ hurt: undefined }),
    site({ incidents: null }), site({ incidents: {} }), site({ incidents: Array(51).fill(null) })])
    assert.equal(validSave(bad), false);
});
