import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CURRENT, newSave, validSave, migrate, startSession, markBackedUp, needsBackup, encodeCode, decodeCode } from '../src/save.js';
import { built, roomAt, minsLeft, digMinsLeft } from '../src/site.js';

const rand = () => [1, 2, 3];
const now = Date.UTC(2026, 11, 11, 12);
const doc = () => newSave(rand, now);
const f = n => JSON.parse(readFileSync(new URL(`./fixtures/saves/${n}.json`, import.meta.url)));

test('newSave shape', () => {
  const d = doc();
  assert.equal(CURRENT, 1);
  assert.deepEqual(Object.keys(d), ['v', 'id', 'created', 'saved', 'real', 'seed', 'sessions', 'backedUp', 'site', 'flags']);
  assert.equal(d.real, now); assert.equal(d.created, '2026-12-11T12:00:00.000Z'); assert.equal(d.seed, 3);
  assert.match(d.id, /^[0-9a-f]{16}$/);
  assert.ok(validSave(d));
});

test('validSave rejects bad docs', () => {
  const d = doc(), { id, ...noId } = d;
  for (const bad of [null, noId, { ...d, v: 2 }, { ...d, sessions: -1 }, { ...d, site: null }, { ...d, real: -1 }, { ...d, real: 1.5 }, { ...d, real: NaN }, { ...d, real: undefined }, { ...d, flags: [] }])
    assert.equal(validSave(bad), false);
});

test('v1 fixture: a built lab, a corridor in progress, -2 being dug; unchanged by migrate', () => {
  const d = f('v1'), s = d.site;
  assert.ok(built(s, roomAt(s, -1, 3, 3)) && roomAt(s, -1, 3, 3).type === 'lab');
  assert.ok(!built(s, roomAt(s, -1, 1, 2)) && minsLeft(s, roomAt(s, -1, 1, 2)) > 0);
  assert.ok(digMinsLeft(s) > 0);
  assert.ok(validSave(d));
  assert.deepEqual(migrate(f('v1')), d);
});

test('migrate newer throws, garbage is bad', () => {
  assert.throws(() => migrate({ ...doc(), v: 2 }), { message: 'newer' });
  assert.throws(() => migrate({ ...doc(), site: { t: -1 } }), { message: 'bad' });
});

test('backup reminder', () => {
  let d = doc();
  for (let i = 0; i < 5; i++) d = startSession(d);
  assert.equal(needsBackup(d), 5);
  assert.equal(needsBackup(markBackedUp(d)), 0);
});

test('code roundtrip', async () => {
  for (const d of [doc(), f('v1')]) {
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
  await assert.rejects(decodeCode(await encodeCode({ ...doc(), v: 2 })), { message: 'newer' });
});
