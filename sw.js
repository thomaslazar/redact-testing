// Offline play, latest version when online: network first, cache as fallback.
// Requests skip the browser's HTTP cache (GitHub Pages sends max-age=600) and revalidate
// with the server, so a deploy shows up on the next launch. Offline, or when no response arrives within 3 s, the
// cached copy is used.
const CACHE_PREFIX = 'redact-';   // tools/mark-testing.mjs rewrites this line for the testing build; the origin is shared with the sibling games
const CACHE = CACHE_PREFIX + 'v1';   // a new name drops the old cache, see activate
// Every file listed here must exist, or install fails. Add new shell files when they are created.
const SHELL = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'src/channel.js', 'src/i18n.js', 'src/store.js', 'src/platform.js', 'src/lock.js', 'src/rng.js', 'src/site.js', 'src/plan.js', 'src/save.js', 'src/time.js', 'src/data/site.js', 'src/ops.js', 'src/data/ops.js', 'src/data/anomalies.js', 'src/incidents.js', 'src/data/incidents.js', 'src/ui.js', 'src/siteview.js', 'src/opsview.js', 'src/report.js', 'src/reportview.js', 'lang/languages.json', 'lang/en.json', 'lang/de.json', 'scp/lang/en.json', 'scp/lang/de.json',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'fonts/IBMPlexMono-Regular.woff2', 'fonts/IBMPlexMono-Bold.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'no-cache' })))));
  self.skipWaiting();
});
// the release never deletes redact-test- caches (the testing build lives on its own origin path, but be safe)
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE && (CACHE_PREFIX === 'redact-test-' || !k.startsWith('redact-test-'))).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const key = url.origin + url.pathname;   // one cache entry per file, whatever the query string
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 3000);   // bounds the wait for headers only
      let r;
      try { r = await fetch(e.request.url, { cache: 'no-cache', signal: ac.signal }) }   // by URL: navigation requests cannot take options
      finally { clearTimeout(timer) }
      if (r.ok) c.put(key, r.clone());
      return r;
    } catch {
      return (await c.match(key)) || Response.error();
    }
  })());
});
