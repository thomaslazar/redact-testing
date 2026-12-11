import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CURRENT, newSave, validSave, migrate, startSession, markBackedUp, needsBackup, encodeCode, decodeCode } from '../src/save.js';
import { validPlan, startPlan } from '../src/plan.js';
import { built, roomAt, minsLeft, digMinsLeft } from '../src/site.js';

const rand = () => [1, 2, 3];
const now = Date.UTC(2026, 11, 11, 12);
const doc = () => newSave(rand, now);
const f = n => JSON.parse(readFileSync(new URL(`./fixtures/saves/${n}.json`, import.meta.url)));

test('newSave shape', () => {
  const d = doc();
  assert.equal(CURRENT, 2);
  assert.deepEqual(Object.keys(d), ['v', 'id', 'created', 'saved', 'real', 'seed', 'sessions', 'backedUp', 'site', 'plan', 'flags']);
  assert.equal(d.real, now); assert.equal(d.created, '2026-12-11T12:00:00.000Z'); assert.equal(d.seed, 3);
  assert.match(d.id, /^[0-9a-f]{16}$/);
  assert.ok(validSave(d));
});

test('validSave rejects bad docs', () => {
  const d = doc(), { id, ...noId } = d;
  for (const bad of [null, noId, { ...d, v: 3 }, { ...d, plan: 5 }, { ...d, sessions: -1 }, { ...d, site: null }, { ...d, real: -1 }, { ...d, real: 1.5 }, { ...d, real: NaN }, { ...d, real: undefined }, { ...d, flags: [] }])
    assert.equal(validSave(bad), false);
});

test('v1 fixture: a built lab, a corridor in progress, -2 being dug; unchanged by migrate', () => {
  const d = f('v1'), s = d.site;
  assert.ok(built(s, roomAt(s, -1, 3, 3)) && roomAt(s, -1, 3, 3).type === 'lab');
  assert.ok(!built(s, roomAt(s, -1, 1, 2)) && minsLeft(s, roomAt(s, -1, 1, 2)) > 0);
  assert.ok(digMinsLeft(s) > 0);
  const m = migrate(f('v1'));
  assert.equal(m.v, 2); assert.equal(m.plan, null);
  assert.deepEqual(m, { ...d, v: 2, plan: null });
});

test('migrate newer throws, garbage is bad', () => {
  assert.throws(() => migrate({ ...doc(), v: 3 }), { message: 'newer' });
  assert.throws(() => migrate({ ...doc(), site: { t: -1 } }), { message: 'bad' });
});

test('backup reminder', () => {
  let d = doc();
  for (let i = 0; i < 5; i++) d = startSession(d);
  assert.equal(needsBackup(d), 5);
  assert.equal(needsBackup(markBackedUp(d)), 0);
});

test('code roundtrip', async () => {
  for (const d of [doc(), f('v2'), { ...doc(), plan: startPlan(doc().site) }]) {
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
  await assert.rejects(decodeCode(await encodeCode({ ...doc(), v: 3 })), { message: 'newer' });
});

test('v2 fixture: a draft moving the lab and adding a corridor loads', () => {
  const d = f('v2');
  assert.ok(validSave(d));
  assert.deepEqual(migrate(f('v2')), d);
  assert.equal(d.plan.rooms.find(r => r.id === 'r8').y, 4);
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
