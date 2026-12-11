import test from 'node:test';
import assert from 'node:assert/strict';
import { newSite, place, built, roomAt } from '../src/site.js';
import { CAP_MS, elapsed, catchUp } from '../src/time.js';

const R = 1_700_000_000_000, M = 60000;
const mk = () => ({ real: R, seed: 1, site: newSite(), keep: 'me' });

test('applies real time', () => {
  const d = mk(), { doc, away } = catchUp(d, R + 90 * M);
  assert.equal(away, 5_400_000);
  assert.equal(doc.site.t, d.site.t + 5_400_000);
  assert.equal(doc.real, R + 90 * M);
  assert.equal(doc.keep, 'me');
});

test('caps at 24 hours', () => {
  assert.equal(catchUp(mk(), R + 3 * CAP_MS).away, CAP_MS);
  assert.equal(elapsed(0, 1e15), CAP_MS);
});

test('clock backwards applies nothing and resets real to now', () => {
  const d = mk(), r = catchUp(d, R - 3_600_000);
  assert.equal(r.away, 0);
  assert.equal(r.doc.site.t, d.site.t);
  assert.equal(r.doc.real, R - 3_600_000);
  assert.equal(catchUp(r.doc, R - 3_600_000 + 60_000).away, 60_000);
});

test('rooms finish while away', () => {
  const d = { real: R, site: place(newSite(), 'lab', -1, 2, 3) };
  assert.equal(built(d.site, roomAt(d.site, -1, 2, 3)), false);
  const { doc } = catchUp(d, R + 120 * M);
  assert.equal(built(doc.site, roomAt(doc.site, -1, 2, 3)), true);
});
