import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { ROOMS } from '../src/data/site.js';

const read = f => JSON.parse(readFileSync(new URL(`../lang/${f}`, import.meta.url), 'utf8'));
const langs = read('languages.json'), en = read('en.json');
const holes = s => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

test('languages.json lists en and de, each with a file', () => {
  assert.ok(langs.en && langs.de);
  const files = readdirSync(new URL('../lang/', import.meta.url)).filter(f => f !== 'languages.json').map(f => f.replace(/\.json$/, ''));
  assert.deepEqual(files.sort(), Object.keys(langs).sort());
});
for (const code of Object.keys(langs)) test(`${code}.json matches en.json`, () => {
  const tr = read(`${code}.json`);
  assert.deepEqual(Object.keys(tr).sort(), Object.keys(en).sort(), 'same keys as en.json');
  for (const k in en) {
    assert.equal(typeof tr[k], 'string', k);
    assert.ok(tr[k].trim(), `${k} is empty`);
    assert.deepEqual(holes(tr[k]), holes(en[k]), `${k}: same {placeholders} as en.json`);
    assert.ok(!tr[k].includes('—'), `${k}: no em-dashes`);
    assert.ok(!/[a-z]'[a-z]/i.test(tr[k]), `${k}: typographic apostrophes`);
  }
});

const srcDir = new URL('../src/', import.meta.url);
const files = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(new URL(e.name + '/', d)) : e.name.endsWith('.js') ? [new URL(e.name, d)] : []);
const src = files(srcDir).map(f => ({ f, s: readFileSync(f, 'utf8') }));
const used = new Set(src.flatMap(({ f, s }) => [...s.matchAll(f.pathname.includes('/data/') ? /(?:nameKey: |descKey: )'([a-zA-Z0-9]+)'/g : /\bt\('([a-zA-Z0-9]+)'/g)].map(m => m[1])));
// room keys are built in src/data/site.js ('room' + id), so take them from the table
const roomKeys = Object.values(ROOMS).flatMap(r => [r.nameKey, r.descKey]);
for (const k of roomKeys) used.add(k);
const quoted = new Set([...roomKeys, ...src.flatMap(({ s }) => [...s.matchAll(/['"`]([a-zA-Z0-9]+)['"`]/g)].map(m => m[1]))]);

test('every key used in src/ exists in en.json', () => {
  for (const k of used) assert.ok(k in en || k in scpEn, `${k} missing from en.json`);
});
test('every en.json key is quoted somewhere in src/', () => {
  for (const k in en) assert.ok(quoted.has(k), `${k} unused`);
});
// Non-literal keys allowed only from data files (`.nameKey`, `.descKey`; anomalies.js also `.classKey`, `.textKey`, `.logKey`;
// incidents.js `memoKey`, taken into a local of that name)
// and in plural(), whose callers pass literals.
test('t() calls in src/ take a literal key', () => {
  for (const { f, s } of src) if (!f.pathname.endsWith('/i18n.js')) {
    for (const m of s.matchAll(/\bt\((?=\s*[^'\s)])(.{0,60})/g))
      assert.ok(/^[\w.[\]()?\s]*?\.(nameKey|descKey|classKey|textKey|logKey)\)/.test(m[1]) || m[1].startsWith('memoKey,') || m[1].startsWith('n === 1 ? one : many,'), `${f.pathname}: t(${m[1]}`);
    assert.ok(!/\bplural\(\s*[^'\s]/.test(s), `${f.pathname}: plural( with a non-literal key`);
  }
});
test('no straight double quotes in de.json, no trailing spaces', () => {
  const de = read('de.json');
  for (const k in de) assert.ok(!de[k].includes('"'), `${k}: use „…“ in German`);
  for (const tr of [en, de]) for (const k in tr) assert.ok(!/\s$/.test(tr[k]), `${k}: ends with a space`);
});
// reasons are failed, returned, picked in a ternary or listed in an array; single letters are id prefixes
test('every site, plan and ops rule error has an err key', () => {
  for (const f of ['site.js', 'plan.js', 'ops.js']) {
    const s = readFileSync(new URL(f, srcDir), 'utf8');
    for (const [, r] of s.matchAll(/(?:fail\(|return |\? |: |\[|, )'([a-z]{2,})'/g)) assert.ok('err' + r[0].toUpperCase() + r.slice(1) in en, `${f}: ${r}`);
  }
});

// SCP-derived text lives in scp/lang/ (CC BY-SA) and is merged over the main table at load.
const readScp = f => JSON.parse(readFileSync(new URL(`../scp/lang/${f}`, import.meta.url), 'utf8'));
const scpEn = readScp('en.json'), scpDe = readScp('de.json');
test('scp/lang en and de have the same keys and placeholders', () => {
  assert.deepEqual(Object.keys(scpDe).sort(), Object.keys(scpEn).sort());
  for (const k in scpEn) assert.deepEqual(holes(scpDe[k]), holes(scpEn[k]), k);
});
test('scp/lang copy rules, and no key shared with lang/en.json', () => {
  for (const [code, tr] of [['en', scpEn], ['de', scpDe]]) for (const k in tr) {
    assert.ok(tr[k].trim() && !/\s$/.test(tr[k]), `${code} ${k}: empty or trailing space`);
    assert.ok(!tr[k].includes('—'), `${code} ${k}: no em-dashes`);
    assert.ok(!/[a-z]'[a-z]/i.test(tr[k]), `${code} ${k}: typographic apostrophes`);
    if (code === 'de') assert.ok(!tr[k].includes('"'), `${k}: use „…“ in German`);
  }
  for (const k in scpEn) assert.ok(!(k in en), `${k} is in both lang/ and scp/lang/`);
});
const anomalies = src.find(({ f }) => f.pathname.endsWith('/data/anomalies.js'));
test('every scp key is used in src/, and every scp999 key in anomalies.js exists', () => {
  for (const k in scpEn) assert.ok(quoted.has(k), `${k} unused`);
  for (const [k] of anomalies.s.matchAll(/scp999\w+/g)) assert.ok(k in scpEn, `${k} missing`);
});
