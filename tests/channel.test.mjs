import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { CHANNEL, PREFIX } from '../src/channel.js';

const files = readdirSync('src').filter(f => f.endsWith('.js')).map(f => [f, readFileSync(`src/${f}`, 'utf8')]);

test('channel.js defaults to release', () => {
  assert.equal(CHANNEL, 'release');
  assert.equal(PREFIX, 'redact-');
});

test('no farreach names left', () => {
  for (const [f, s] of files) assert.ok(!/farreach/i.test(s), f);
});

test('storage names use PREFIX', () => {
  const re = /(localStorage\.(?:getItem|setItem)|indexedDB\.open|idb\.open|locks\.request|BroadcastChannel)\(\s*([^,)]*)/g;
  let n = 0;
  for (const [f, s] of files) for (const m of s.matchAll(re)) { n++; assert.match(m[2] === 'KEY' && /KEY = PREFIX/.test(s) ? 'PREFIX' : m[2], /PREFIX/, `${f}: ${m[0]}`); }
  assert.ok(n >= 6, `expected storage calls, found ${n}`);
});
