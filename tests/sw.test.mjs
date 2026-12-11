import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const sw = readFileSync(new URL('sw.js', root), 'utf8');
const SHELL = JSON.parse(sw.match(/const SHELL = (\[[^\]]*\])/)[1].replaceAll("'", '"'));
const files = (d, ext) => readdirSync(new URL(d, root), { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(d + e.name + '/', ext) : !ext || e.name.endsWith(ext) ? [d + e.name] : []);

test('every SHELL entry exists', () => {
  for (const f of SHELL.filter(f => f !== './')) assert.ok(existsSync(new URL(f, root)), f);
});
test('every src/ module is in SHELL', () => {
  for (const f of files('src/', '.js')) assert.ok(SHELL.includes(f), f);
});
test('every fonts/ file is in SHELL', () => {
  if (existsSync(new URL('fonts/', root))) for (const f of files('fonts/')) assert.ok(SHELL.includes(f) || f.endsWith('.md') || /LICENSE|OFL/i.test(f), f);
});
test('cache name starts with redact-', () => {
  assert.match(sw, /^const CACHE_PREFIX = 'redact-';/m);
  assert.match(sw, /^const CACHE = CACHE_PREFIX \+ '[\w-]+';/m);
});
