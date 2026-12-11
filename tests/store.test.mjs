import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore, openStore, loadSave, commit, wipe } from '../src/store.js';
import { newSave } from '../src/save.js';

const mk = n => newSave(() => [n, n + 1, n + 2], Date.UTC(2026, 0, 1));

test('memory store round trip', async () => {
  const s = new MemoryStore();
  assert.equal(await s.load('a'), null);
  await s.save('a', 'x'); await s.save('b', 'y');
  assert.equal(await s.load('a'), 'x');
  assert.deepEqual((await s.list()).sort(), ['a', 'b']);
  await s.delete('a');
  assert.deepEqual(await s.list(), ['b']);
});

test('commit twice keeps prev', async () => {
  const s = new MemoryStore(), a = mk(1), b = mk(2);
  await commit(s, a); await commit(s, b);
  assert.equal(JSON.parse(await s.load('main')).id, b.id);
  assert.equal(JSON.parse(await s.load('main.prev')).id, a.id);
  assert.notEqual(JSON.parse(await s.load('main')).saved, b.created);
});

test('corrupt main falls back to prev', async () => {
  const s = new MemoryStore(), a = mk(1);
  await commit(s, a); await commit(s, mk(2));
  await s.save('main', '{oops');
  const r = await loadSave(s);
  assert.equal(r.from, 'prev'); assert.equal(r.doc.id, a.id);
});

test('both missing', async () => {
  assert.deepEqual(await loadSave(new MemoryStore()), { doc: null, from: null, newer: false, broken: false, error: false });
});

test('newer main is kept', async () => {
  const s = new MemoryStore(), raw = JSON.stringify({ v: 2 });
  await s.save('main', raw);
  assert.deepEqual(await loadSave(s), { doc: null, from: null, newer: true, broken: false, error: false });
  await assert.rejects(commit(s, mk(1)), { message: 'newer' });
  assert.equal(await s.load('main'), raw);
  assert.equal(await s.load('main.prev'), null);
});

test('wipe removes both', async () => {
  const s = new MemoryStore();
  await commit(s, mk(1)); await commit(s, mk(2)); await wipe(s);
  assert.deepEqual(await s.list(), []);
});

test('openStore falls back to memory', async () => {
  for (const idb of [undefined, { open() { throw new Error('blocked') } }]) {
    const r = await openStore(idb);
    assert.equal(r.ok, false);
    await r.store.save('main', 'x');
    assert.equal(await r.store.load('main'), 'x');
  }
});

test('commit keeps good prev when main is corrupt', async () => {
  const s = new MemoryStore(), a = mk(1), n = mk(3);
  await commit(s, a); await s.save('main', '{oops');
  await s.save('main.prev', JSON.stringify(a));
  await commit(s, n);
  assert.equal(JSON.parse(await s.load('main.prev')).id, a.id);
  assert.equal(JSON.parse(await s.load('main')).id, n.id);
});

test('storage read error is reported, not treated as no save', async () => {
  const s = new MemoryStore();
  await s.save('main.prev', JSON.stringify(mk(1)));
  s.load = async k => { if (k === 'main') throw new Error('io'); return s.m.get(k) ?? null; };
  const r = await loadSave(s);
  assert.equal(r.error, true); assert.equal(r.doc, null); assert.equal(r.newer, false);
});

test('unreadable main and prev is broken, commit keeps main as .bad', async () => {
  const s = new MemoryStore(), bad = JSON.stringify({ v: 1 });
  await s.save('main', bad); await s.save('main.prev', '{oops');
  const r = await loadSave(s);
  assert.equal(r.broken, true); assert.equal(r.doc, null); assert.equal(r.newer, false);
  await commit(s, mk(1));
  assert.equal(await s.load('main.bad'), bad);
  assert.equal(await s.load('main.prev'), '{oops');
  assert.equal(JSON.parse(await s.load('main')).id, mk(1).id);
});

test('wipe removes .bad too', async () => {
  const s = new MemoryStore();
  await s.save('main', '{oops'); await commit(s, mk(1)); await wipe(s);
  assert.deepEqual(await s.list(), []);
});
