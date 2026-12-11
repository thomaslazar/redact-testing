import test from 'node:test';
import assert from 'node:assert/strict';
import { hire } from '../src/ops.js';
import { newSite, open, built, roomAt, whyNot, place, minsLeft, rushCost, rush, whyNotRemove, remove, dig, digMinsLeft, rushDig, advance, validSite } from '../src/site.js';

const M = 60000;
const at = (s, d, x, y) => roomAt(s, d, x, y);
const dug = s => advance(dig(s), 240 * M);
const deepFreeze = o => { for (const v of Object.values(o)) if (v && typeof v === 'object') deepFreeze(v); return Object.freeze(o) };

test('new site has fixed rooms and start funding', () => {
  const s = newSite();
  const count = t => s.rooms.filter(r => r.type === t).length;
  assert.equal(count('elevator'), 3);
  for (const t of ['admin', 'visitors', 'delivery']) assert.equal(count(t), 1);
  assert.equal(s.rooms.length, 6);
  assert.deepEqual(s.rooms.map(r => r.id), ['r1', 'r2', 'r3', 'r4', 'r5', 'r6']);
  assert.equal(s.next, 7);
  assert.equal(s.funding, 1500);
  assert.equal(open(s, 0), true);
  assert.equal(open(s, -1), true);
  assert.equal(open(s, -2), false);
  assert.ok(validSite(s));
});

test('placing next to the elevator works and costs', () => {
  let s = place(newSite(), 'lab', -1, 2, 3);
  assert.equal(s.funding, 1250);
  const lab = at(s, -1, 2, 3);
  assert.equal(lab.type, 'lab');
  assert.equal(lab.id, 'r7');
  assert.equal(s.next, 8);
  assert.equal(built(s, lab), false);
  assert.equal(minsLeft(s, lab), 60);
  s = advance(s, 60 * M);
  assert.equal(built(s, at(s, -1, 2, 3)), true);
  assert.equal(minsLeft(s, at(s, -1, 2, 3)), 0);
  assert.ok(validSite(s));
});

test('whyNot reasons', () => {
  const s = newSite();
  assert.equal(whyNot(s, 'cellSafe', 0, 2, 3), 'zone');
  assert.equal(whyNot(s, 'offices', -1, 2, 3), 'zone');
  assert.equal(whyNot(s, 'vaultKeter', -1, 2, 3), 'zone');
  assert.equal(whyNot(s, 'corridor', -2, 2, 3), 'level');
  assert.equal(whyNot(s, 'elevator', -1, 2, 3), 'zone');
  const d = dug(s);
  assert.equal(whyNot(d, 'vaultKeter', -2, 5, 5), 'bounds');
  assert.equal(whyNot(d, 'corridor', -1, 6, 0), 'bounds');
  assert.equal(whyNot(s, 'corridor', -1, 2, 2), 'taken');
  assert.equal(whyNot(s, 'corridor', -1, 0, 0), 'link');
  assert.equal(whyNot({ ...s, funding: 10 }, 'lab', -1, 2, 3), 'funds');
  assert.equal(whyNot(s, 'lab', -1, 2, 3), null);
  assert.equal(whyNot(s, 'offices', 0, 2, 3), null);
  assert.throws(() => place(s, 'corridor', -1, 0, 0), { message: 'link' });
});

test('vault 2×2 blocks all four tiles', () => {
  const s = place({ ...dug(newSite()), funding: 5000 }, 'vaultKeter', -2, 3, 2);
  const v = at(s, -2, 3, 2);
  for (const [x, y] of [[3, 2], [4, 2], [3, 3], [4, 3]]) assert.equal(at(s, -2, x, y), v);
  assert.equal(at(s, -2, 5, 2), null);
  assert.equal(whyNot(s, 'corridor', -2, 4, 3), 'taken');
  // half over another room, or over the elevator
  assert.equal(whyNot(s, 'vaultKeter', -2, 4, 3), 'taken');
  assert.equal(whyNot(s, 'vaultKeter', -2, 1, 1), 'taken');
});

test('chained rooms link through unbuilt rooms', () => {
  const s = place(newSite(), 'corridor', -1, 2, 3);
  assert.equal(built(s, at(s, -1, 2, 3)), false);
  assert.equal(whyNot(s, 'corridor', -1, 2, 4), null);
  assert.equal(place(s, 'corridor', -1, 2, 4).rooms.length, 8);
});

test('rush', () => {
  const s = place(newSite(), 'lab', -1, 2, 3);
  const lab = at(s, -1, 2, 3);
  assert.equal(rushCost(minsLeft(s, lab)), 30);
  assert.equal(rushCost(1), 1);
  assert.equal(rushCost(0), 0);
  const r = rush(s, lab.id);
  assert.equal(built(r, at(r, -1, 2, 3)), true);
  assert.equal(r.funding, s.funding - 30);
  assert.throws(() => rush(r, lab.id), { message: 'built' });
  assert.throws(() => rush({ ...s, funding: 0 }, lab.id), { message: 'funds' });
});

test('demolishing a moved room mid-move refunds half', () => {
  const s = place(newSite(), 'lab', -1, 2, 3), id = at(s, -1, 2, 3).id;
  const m = { ...s, rooms: s.rooms.map(r => r.id === id ? { ...r, moved: true } : r) };
  assert.equal(remove(m, id).funding, m.funding + 125);
  assert.ok(validSite(m) && !validSite({ ...m, rooms: m.rooms.map(r => r.id === id ? { ...r, moved: 'x' } : r) }));
});

test('remove refunds', () => {
  const s = place(newSite(), 'lab', -1, 2, 3);
  const id = at(s, -1, 2, 3).id;
  assert.equal(remove(s, id).funding, 1500);
  const r = remove(advance(s, 60 * M), id);
  assert.equal(r.funding, 1375);
  assert.equal(at(r, -1, 2, 3), null);
});

test('remove refuses a cut link', () => {
  const s = place(place(newSite(), 'corridor', -1, 2, 3), 'corridor', -1, 2, 4);
  const a = at(s, -1, 2, 3).id, b = at(s, -1, 2, 4).id;
  assert.equal(whyNotRemove(s, a), 'link');
  const before = JSON.stringify(s);
  assert.throws(() => remove(s, a), { message: 'link' });
  assert.equal(JSON.stringify(s), before);
  assert.equal(whyNotRemove(s, b), null);
  assert.equal(remove(s, b).rooms.length, 7);
});

test('fixed rooms cannot be removed', () => {
  const s = newSite();
  for (const r of s.rooms) assert.equal(whyNotRemove(s, r.id), 'fixed');
  assert.throws(() => remove(s, 'r1'), { message: 'fixed' });
});

test('dig', () => {
  const s = dig(newSite());
  assert.equal(s.funding, 700);
  assert.equal(open(s, -2), false);
  assert.equal(digMinsLeft(s), 240);
  assert.equal(open(advance(s, 239 * M), -2), false);
  assert.equal(open(advance(s, 240 * M), -2), true);
  const r = rushDig(s);
  assert.equal(r.funding, 580);
  assert.equal(open(r, -2), true);
  assert.equal(digMinsLeft(r), 0);
  assert.throws(() => dig(s), { message: 'dug' });
  assert.throws(() => dig({ ...newSite(), funding: 799 }), { message: 'funds' });
  assert.ok(validSite(s));
});

test('advance never goes backwards', () => {
  const s = advance(newSite(), 5000);
  assert.equal(advance(s, -5000).t, s.t);
  assert.equal(s.t, 5000);
});

test('pure', () => {
  const s = deepFreeze(place(newSite(), 'corridor', -1, 2, 3));
  const id = at(s, -1, 2, 3).id;
  place(s, 'lab', -1, 3, 3);
  remove(s, id);
  rush(s, id);
  deepFreeze(dig(s));
  advance(s, 1000);
  rushDig(deepFreeze(dig(s)));
});

test('validSite rejects bad shapes', () => {
  for (const x of [null, 1, {}, { ...newSite(), t: -1 }, { ...newSite(), rooms: [{ id: 'r1' }] }, { ...newSite(), dug: {} }, { ...newSite(), rooms: [{ ...newSite().rooms[0], type: 'pool' }] }])
    assert.equal(validSite(x), false);
});

test('validSite refuses corrupted or hand-edited sites', () => {
  const g = newSite(), r0 = g.rooms[0], bad = o => validSite({ ...g, ...o }), room = o => bad({ rooms: [{ ...r0, ...o }, ...g.rooms.slice(1)] });
  assert.ok(validSite(g));
  for (const x of [bad({ t: 1.5 }), bad({ t: Infinity }), bad({ t: NaN }), bad({ funding: 1.5 }), bad({ funding: Infinity }), bad({ funding: '5' }),
    bad({ dug: { '-2': -1 } }), bad({ dug: { '-2': 1.5 } }), bad({ dug: { '-2': NaN } }), bad({ next: 1 }),
    bad({ rooms: [...g.rooms, g.rooms[0]] }), room({ id: 'x1' }), room({ id: 'r01x' }), room({ id: 'r999' }), room({ depth: 1 }), room({ type: 'pool' }),
    room({ x: -1 }), room({ x: 6 }), room({ y: 6 }), room({ type: 'vaultKeter', depth: -2, x: 5, y: 0 }), room({ y: 1.5 }), room({ done: -1 }), room({ done: 1.5 }), room({ done: NaN })])
    assert.equal(x, false);
});

test('a bed room people need, or a held cell, cannot be demolished', () => {
  const s = hire(advance(place(newSite(), 'quarters', -1, 2, 3), 30 * M), 1), q = at(s, -1, 2, 3).id;
  assert.equal(whyNotRemove(s, q), 'beds');   // the hire is still arriving and already holds a bed
  assert.throws(() => remove(s, q), { message: 'beds' });
  assert.equal(whyNotRemove(advance(place(newSite(), 'quarters', -1, 2, 3), 30 * M), q), null);
  const c = place(newSite(), 'cellSafe', -1, 2, 3), id = at(c, -1, 2, 3).id, held = { ...c, held: [{ anomaly: 'scp999', room: id }] };
  assert.equal(whyNotRemove(held, id), 'occupied');
  assert.throws(() => remove(held, id), { message: 'occupied' });
});
