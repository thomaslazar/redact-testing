// Screens: title, settings, install warning, save export/import, and the site. All text from lang via t().
import { newSave, startSession, markBackedUp, needsBackup, encodeCode, decodeCode, migrate } from './save.js';
import { openStore, loadSave, commit, wipe } from './store.js';
import { loadLang, t, LANGS } from './i18n.js';
import { takeLock } from './lock.js';
import { installed, persistOnce, shareOrDownload, readFile } from './platform.js';
import { CHANNEL, PREFIX } from './channel.js';
import { catchUp } from './time.js';
import { drawSite, ERR } from './siteview.js';
import { shouldReport, report } from './report.js';
import { drawReport } from './reportview.js';

const $ = id => document.getElementById(id);
const SCREENS = ['menu', 'settings', 'install', 'game'];
let store, cur = { doc: null, newer: false, broken: false, error: false }, memOnly = false;
let warned = false; try { warned = !!localStorage.getItem(PREFIX + 'warned'); } catch {}
const GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="4" stroke-dasharray="3.14 3.14"/><circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="2"/></svg>';

const el = (tag, text, attrs = {}) => Object.assign(document.createElement(tag), text == null ? {} : { textContent: text }, attrs);
const btn = (text, fn, attrs) => el('button', text, { type: 'button', onclick: fn, ...attrs });
const para = (text, cls = '') => el('p', text, { className: cls });
let shownAt = 0;
// no nodes: show the section as it was (a screen parked under Settings); same: an in-place redraw keeps the tap window
const show = (name, nodes, same = false) => {
  for (const s of SCREENS) $(s).hidden = s !== name;
  if (nodes) $(name).replaceChildren(...nodes);
  $('gear').hidden = name === 'settings';
  if (!same) shownAt = performance.now();
};
// Settings from any screen: the screen underneath stays in the DOM, hidden, and Back shows it unchanged.
// After a language change it is drawn again; after an import or delete Back goes to the title.
let parked = null, stale = null;
const openSettings = () => { parked = SCREENS.find(s => !$(s).hidden && s !== 'settings') ?? parked; stale = null; settings(); };
const leave = () => {
  const p = parked; parked = null;
  if (p === 'game' && stale !== 'save') return stale ? play() : show(p);
  if (p === 'install' && !stale) return show(p);
  menu();
};
// a second tap right after a screen change would land on the new screen: drop it
document.addEventListener('click', ev => { if (performance.now() - shownAt < 250) { ev.stopPropagation(); ev.preventDefault(); } }, true);
const toast = text => { $('toast').textContent = text; clearTimeout(toast.id); toast.id = setTimeout(() => { $('toast').textContent = ''; }, 5000); };
let busy = false;
const guard = fn => async (...a) => { if (busy) return; busy = true; try { await fn(...a); } catch (e) { toast(e.message === 'newer' ? t('newerSave') : e.message === 'bad' ? t('badSave') : e instanceof DOMException || e.message === 'abort' ? t('storageError') : t('genericError')); } finally { busy = false; } };
const reload = async () => { cur = await loadSave(store); };
const banners = () => [
  ...(memOnly ? [para(t('storageError'), 'warn')] : []),
  ...(cur.error ? [para(t('storageReadError'), 'warn')] : []),
  ...(cur.broken ? [para(t('brokenSave'), 'warn')] : []),
  ...(cur.newer ? [para(t('newerSave'), 'warn')] : []),
  ...(cur.doc && needsBackup(cur.doc) ? [para(t('backupNote', { n: needsBackup(cur.doc) }), 'warn')] : []),
];

function menu() {
  show('menu', [para(t('tagline'), 'tagline'),
    ...(CHANNEL === 'testing' ? [para(t('testingLabel'), 'testing'), para(t('testingNote'), 'warn')] : []),
    ...banners(),
    ...(cur.doc ? [btn(t('continue'), guard(() => play()))] : cur.newer || cur.broken || cur.error ? [] : [btn(t('newSite'), guard(newSite))]),
    btn(t('settings'), openSettings)]);
}

// Browser tab, warning not seen yet: show the install screen first; `next` runs on Play anyway.
function gate(next) {
  if (installed() || warned) return false;
  show('install', [el('h2', t('installTitle')), para(t('installText')), para(t('installIos')), para(t('installOther')), para(t('installCarry')),
    btn(t('playAnyway'), guard(async () => { warned = true; try { localStorage.setItem(PREFIX + 'warned', '1'); } catch {} await next(); })),
    btn(t('back'), menu)]);
  return true;
}

async function newSite() {
  if (gate(newSite)) return;
  await commit(store, startSession(newSave(() => crypto.getRandomValues(new Uint32Array(3)), Date.now())));
  await reload();
  play();
}

// --- the site: drawn by siteview.js; every action catches up, applies, saves and redraws ---
const save = async () => { await commit(store, cur.doc); await reload(); if (cur.from === 'prev') toast(t('errSaveFailed')); };
// fn: a pure doc => doc change; rule errors (Error(reason)) as a toast, anything else goes on to guard
const act = fn => guard(async () => {
  let doc;
  try { doc = fn(now()); } catch (e) { if (!Object.hasOwn(ERR, e.message)) throw e; return toast(ERR[e.message]()); }
  cur.doc = doc;
  try { await save(); } finally { play(true); }
});
let update = null;   // redraws the parts of the site screen that show time
// a site report waiting to be shown: the site before the absence and the real time the cap dropped. In memory only.
// A second absence before Continue widens the same report.
let pending = null;
let reporting = null;  // the pending report on screen; a new absence replaces pending, so the two differ and it is redrawn
// the catch-up c of an opened or returning doc: hold a report if it was an absence
const absence = (doc, c) => {
  if (!shouldReport(c.away)) return;
  pending = pending?.id === doc.id ? { ...pending, dropped: pending.dropped + c.dropped } : { id: doc.id, before: doc.site, dropped: c.dropped };
};
// the one catch-up every path uses (start, tick, return, actions): cur.doc moves at once, before any await,
// so whichever path runs first takes an absence, exactly once, and holds its report
const now = () => { const c = catchUp(cur.doc, Date.now()); absence(cur.doc, c); return cur.doc = c.doc; };
// the game screen is open and a held report is not on it yet (the site, or an older report before a second absence)
const due = () => pending && pending !== reporting && !$('game').hidden;
function play(same = false) {
  now();
  if (pending?.id !== cur.doc.id) pending = null;
  if (pending && !same) {
    show('game', null); update = null; reporting = pending;
    return drawReport($('game'), report(pending.before, cur.doc.site, pending.dropped), { site: cur.doc.site, done: () => { pending = null; play(); } });
  }
  show('game', null, same); reporting = null;
  update = drawSite($('game'), { doc: cur.doc, t, act, fresh: () => { shownAt = performance.now(); }, toast, save: guard(save), menu });
}
// real time runs on while the site is shown; saved on actions and when the page is hidden, not every tick
setInterval(() => {
  if ($('game').hidden || !cur.doc || document.hidden) return;
  now(); due() ? play() : update?.(cur.doc);
}, 1000);
const stash = () => { if (store && cur.doc) commit(store, now()).catch(() => {}); };
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return stash();
  if (!store || !cur.doc) return;
  now();
  guard(save)().then(() => { if (!$('game').hidden && cur.doc) due() ? play() : update?.(cur.doc); });
});
addEventListener('pagehide', stash);

// confirm box: question + two buttons
const confirmBox = (q, yes, onYes) => show('settings', [para(q), btn(yes, guard(onYes)), btn(t('cancel'), settings)]);

async function importText(decode) {
  if (cur.newer) return toast(t('newerSave'));
  const doc = await decode();
  const go = async () => { pending = null; await commit(store, doc); await reload(); stale = 'save'; settings(); toast(t('loaded')); };  // plain: every caller is already guarded
  if (cur.doc) confirmBox(t('replaceAsk'), t('replace'), go); else if (!gate(go)) await go();
}

function pasteBox(shown = '') {
  const ta = el('textarea', shown, { rows: 6, placeholder: shown ? '' : t('codePrompt') });
  show('settings', [ta, ...(shown ? [] : [btn(t('load'), guard(() => importText(() => decodeCode(ta.value))))]), btn(shown ? t('back') : t('cancel'), settings)]);
  ta.focus(); if (shown) { ta.select(); ta.setSelectionRange(0, ta.value.length); }
}

const backedUp = async () => { await commit(store, markBackedUp(cur.doc)); await reload(); };

function settings() {
  const sel = el('select', null, { id: 'lang', onchange: guard(async () => { try { localStorage.setItem(PREFIX + 'lang', sel.value); } catch {} await loadLang(sel.value); stale ??= 'lang'; labels(); settings(); }) });
  const label = el('label', t('language'), { htmlFor: 'lang' });
  for (const [c, n] of Object.entries(LANGS)) sel.append(el('option', n, { value: c, selected: document.documentElement.lang === c }));
  const file = el('input', null, { type: 'file', accept: '.json,application/json', hidden: true, onchange: guard(async () => { const f = file.files[0]; if (f) await importText(async () => { try { return migrate(JSON.parse(await readFile(f))); } catch (e) { throw new Error(e.message === 'newer' ? 'newer' : 'bad'); } }); }) });
  const d = cur.doc;
  show('settings', [...banners(), label, sel, el('h2', t('saveTitle')),
    // owner: the start warning is enough; the install note lives only here, next to the backup tools
    ...(!installed() ? [para(t('notInstalled'), 'warn'), ...(cur.doc ? [para(t('installCarry'), 'warn')] : [])] : []),
    ...(d ? [
      btn(t('exportFile'), guard(async () => { if (await shareOrDownload(`redact-save-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(d))) await backedUp(); settings(); })),
      btn(t('copyCode'), guard(async () => {
        try {
          // ClipboardItem with a promise keeps the tap gesture alive while the code is built (iOS)
          if (window.ClipboardItem && navigator.clipboard?.write) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': encodeCode(d).then(c => new Blob([c], { type: 'text/plain' })) })]);
          else await navigator.clipboard.writeText(await encodeCode(d));
        } catch { return pasteBox(await encodeCode(d)); }
        await backedUp(); settings(); toast(t('codeCopied'));
      }))] : []),
    ...(cur.error ? [] : [btn(t('importFile'), () => file.click()), file, btn(t('pasteCode'), () => pasteBox())]),
    ...(!cur.error && (d || cur.newer || cur.broken) ? [btn(t('deleteSave'), () => confirmBox(t('deleteAsk'), t('delete'), async () => { await wipe(store); await reload(); stale = 'save'; settings(); }))] : []),
    el('h2', t('licensesTitle')), para(t('licenseCode'), 'hud'), para(t('licenseFonts'), 'hud'), para(t('licenseScp'), 'hud'),
    btn(t('credits'), credits), btn(t('back'), leave)]);
}
const credits = () => show('settings', [el('h2', t('credits')), para(t('scp999Credit'), 'hud'), para(t('creditsIntro'), 'hud'), btn(t('back'), settings)]);
const labels = () => { $('title').textContent = t('title'); Object.assign($('gear'), { title: t('settings'), ariaLabel: t('settings') }); };

// Off github.io: no service worker, drop old caches of this channel so edits show up.
function worker() {
  if (!('serviceWorker' in navigator)) return;
  if (location.hostname.endsWith('github.io')) navigator.serviceWorker.register('sw.js').catch(() => {});
  else navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).then(() => caches.keys()).then(ks => ks.filter(k => k.startsWith(PREFIX) && (CHANNEL === 'testing' || !k.startsWith('redact-test-'))).forEach(k => caches.delete(k))).catch(() => {});
}

(async () => {
  worker();
  try { await loadLang(); } catch {}   // t() falls back to keys; the game still opens
  Object.assign($('gear'), { innerHTML: GEAR, onclick: openSettings }); labels();
  let held = true; try { held = await takeLock(); } catch {}
  if (!held) { show('menu', [para(t('otherWindow'), 'warn')]); $('gear').hidden = true; return; }
  let rec = false;
  try {
    const o = await openStore();
    store = o.store; memOnly = !o.ok;
    persistOnce();
    await reload();
    rec = cur.from === 'prev';
    if (cur.doc) { cur.doc = startSession(cur.doc); await commit(store, now()); await reload(); }
  } catch { memOnly = true; }
  menu();
  if (rec) toast(t('recovered'));
})();
