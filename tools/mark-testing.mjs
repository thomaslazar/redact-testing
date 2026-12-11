// Rewrites a collected site dir in place into the testing build (own caches, storage, name, icons).
// Usage: node tools/mark-testing.mjs <siteDir>. Safe to run twice; exits 1 if an anchor is missing.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
if (!dir) { console.error('usage: node tools/mark-testing.mjs <siteDir>'); process.exit(1); }

const edits = {
  'src/channel.js': [["export const CHANNEL = 'release';", "export const CHANNEL = 'testing';"]],
  'sw.js': [["const CACHE_PREFIX = 'redact-';", "const CACHE_PREFIX = 'redact-test-';"], ["'icons/icon-", "'icons/testing/icon-"], ["'icons/apple-touch-icon.png'", "'icons/testing/apple-touch-icon.png'"]],
  'manifest.webmanifest': [
    ['"name": "Redact"', '"name": "Redact Testing"'],
    ['"short_name": "Redact"', '"short_name": "Redact Testing"'],
    ['"src": "icons/icon-', '"src": "icons/testing/icon-']],
  'index.html': [
    ['<title>Redact</title>', '<title>Redact Testing</title>'],
    ['content="Redact">', 'content="Redact Testing">'],
    ['href="icons/icon-', 'href="icons/testing/icon-'],
    ['href="icons/apple-touch-icon.png"', 'href="icons/testing/apple-touch-icon.png"']],
};

for (const [file, pairs] of Object.entries(edits)) {
  const p = join(dir, file);
  let s = readFileSync(p, 'utf8');
  for (const [from, to] of pairs) {
    if (s.includes(from)) s = s.replaceAll(from, to);
    else if (!s.includes(to)) { console.error(`anchor not found in ${file}: ${from}`); process.exit(1); }
  }
  writeFileSync(p, s);
}
