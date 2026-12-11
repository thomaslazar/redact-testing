import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const FILES = ['index.html', 'style.css', 'manifest.webmanifest', 'sw.js', 'src', 'icons'];
const read = (d, f) => readFileSync(join(d, f), 'utf8');
const snap = d => ['src/channel.js', 'sw.js', 'manifest.webmanifest', 'index.html'].map(f => read(d, f));

test('mark-testing builds the testing channel, idempotently, leaving the repo alone', () => {
  const before = snap(root);
  const d = mkdtempSync(join(tmpdir(), 'redact-mark-'));
  try {
    for (const f of FILES) cpSync(join(root, f), join(d, f), { recursive: true });
    const run = () => execFileSync('node', [join(root, 'tools/mark-testing.mjs'), d]);
    run();
    const once = snap(d);
    assert.equal(read(d, 'src/channel.js').split('\n')[0], "export const CHANNEL = 'testing';");
    assert.match(read(d, 'sw.js'), /^const CACHE_PREFIX = 'redact-test-';/m);
    const sw = read(d, 'sw.js'), icons = sw.match(/'icons\/[^']+'/g);
    assert.equal(icons.length, 4);
    for (const i of icons) assert.match(i, /^'icons\/testing\//);
    assert.ok(read(root, 'sw.js').includes("'icons/icon-192.png'"));
    const m = JSON.parse(read(d, 'manifest.webmanifest'));
    assert.equal(m.name, 'Redact Testing');
    assert.equal(m.short_name, 'Redact Testing');
    for (const i of m.icons) assert.ok(i.src.startsWith('icons/testing/'), i.src);
    const h = read(d, 'index.html');
    assert.match(h, /<title>Redact Testing<\/title>/);
    assert.match(h, /name="apple-mobile-web-app-title" content="Redact Testing"/);
    for (const l of h.match(/<link rel="(?:icon|apple-touch-icon)"[^>]*>/g)) assert.match(l, /href="icons\/testing\//);
    run();
    assert.deepEqual(snap(d), once);
    assert.deepEqual(snap(root), before);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
