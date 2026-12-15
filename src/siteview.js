// The site screen: the HUD, level picker, the 6×6 grid, and bottom sheets to build, rush and demolish.
// Fixed rooms and held cells open the operations sheets of opsview.js, through the same sheet.
// Plan mode (doc.plan set) draws the draft instead, with a summary bar; build and demolish give way to the draft's add, move and remove.
// drawSite returns update(doc): the per-second tick refreshes, in place, only what shows time.
import { GRID, DEPTHS, DIG, ROOMS } from './data/site.js';
import { open, refund, roomAt, whyNot, place, minsLeft, rushCost, rush, whyNotRemove, remove, dig, digMinsLeft, rushDig } from './site.js';
import { startPlan, whyNotPut, planAdd, planMove, planRemove, summary, applyPlan } from './plan.js';
import { requests, present, advance, occupancy } from './ops.js';
import { CHANNEL } from './channel.js';
import { ANOMALIES } from './data/anomalies.js';
import { opsSheet } from './opsview.js';
import { t } from './i18n.js';

// rule errors (Error(reason) or a whyNot reason) in words; ui.js uses it for toasts
export const ERR = {
  level: () => t('errLevel'), zone: () => t('errZone'), bounds: () => t('errBounds'), taken: () => t('errTaken'), link: () => t('errLink'),
  funds: () => t('errFunds'), built: () => t('errBuilt'), dug: () => t('errDug'), fixed: () => t('errFixed'), missing: () => t('errMissing'), same: () => t('errSame'),
  occupied: () => t('errOccupied'), beds: () => t('errBeds'), cap: () => t('errCap'), arriving: () => t('errArriving'), busy: () => t('errBusy'),
  full: () => t('errFull'), hurt: () => t('errHurt'), cell: () => t('errCell'), lab: () => t('errLab'), staff: () => t('errStaff'), dclass: () => t('errDclass'),
};
// short labels on the grid; the elevator is drawn as ▣
const TAG = {
  admin: () => t('tagAdmin'), visitors: () => t('tagVisitors'), delivery: () => t('tagDelivery'), offices: () => t('tagOffices'),
  corridor: () => t('tagCorridor'), security: () => t('tagSecurity'), quarters: () => t('tagQuarters'), dblock: () => t('tagDblock'),
  lab: () => t('tagLab'), cellSafe: () => t('tagCellSafe'), cellHumanoid: () => t('tagCellHumanoid'), vaultKeter: () => t('tagVaultKeter'),
};
// shared with opsview.js
const DAY = 86_400_000;
const pad = n => String(n).padStart(2, '0');
export const num = n => n.toLocaleString(document.documentElement.lang);
export const dur = m => m >= 1440 ? t('durDayHour', { d: Math.floor(m / 1440), h: Math.floor(m % 1440 / 60) })
  : m < 60 ? t('durMin', { n: m }) : m % 60 ? t('durHourMin', { h: Math.floor(m / 60), m: m % 60 }) : t('durHour', { h: m / 60 });
export const when = ms => { const m = Math.floor(ms % DAY / 60000); return t('siteClock', { day: Math.floor(ms / DAY) + 1, time: `${pad(Math.floor(m / 60))}:${pad(m % 60)}` }) };
export const el = (tag, cls = '', text = null, attrs = {}) => Object.assign(document.createElement(tag), { className: cls }, text == null ? {} : { textContent: text }, attrs);
export const btn = (text, fn, cls = '') => el('button', cls, text, { type: 'button', onclick: fn });
let depth = -1, saveId = null, reopen = null;   // the level shown, kept across redraws of the same save; reopen: room whose ops sheet an action came from

export function drawSite(root, ctx) {
  if (ctx.doc.id !== saveId) { saveId = ctx.doc.id; depth = -1; }
  let doc = ctx.doc, live = [], sheetLive = [], shown, moving = null;   // live: refreshers for the level shown; shown: was it open when drawn; moving: draft room id being moved (UI only)
  const on = f => ctx.act(d => ({ ...d, site: f(d.site) }));
  const onPlan = f => ctx.act(d => ({ ...d, plan: f(d.site, d.plan) }));
  const tap = (x, y) => moving ? onPlan((s, p) => planMove(s, p, moving, depth, x, y))() : buildSheet(x, y);

  const funding = el('span'), research = el('span'), dclass = el('span'), clock = el('span'), hud = el('div', 'site-hud');
  hud.append(funding, research, dclass, clock);
  const tick = () => {
    const s = doc.site;
    funding.textContent = t('siteFunding', { n: num(s.funding) });
    research.textContent = t('siteResearch', { n: num(s.research) });
    dclass.textContent = t('siteDclass', { n: s.staff.filter(p => p.kind === 'dclass' && present(s, p)).length });
    clock.textContent = when(s.t);
  };
  const tabs = el('div', 'tabs'), pick = el('select', '', null, { onchange: () => { depth = +pick.value; body(); } });
  pick.setAttribute('aria-label', t('levelPick'));
  pick.append(...DEPTHS.map(d => el('option', '', null, { value: d })));
  tabs.append(pick, ...(doc.plan ? [] : [btn(t('plan'), ctx.act(d => ({ ...d, plan: startPlan(d.site) })))]));
  // testing build only: jump site time ahead to check timers; the release never shows it
  const skip = (label, ms) => btn(label, ctx.act(d => ({ ...d, site: advance(d.site, ms, d.seed) })));
  if (CHANNEL === 'testing') tabs.append(skip(t('skipHour'), 3_600_000), skip(t('skipDay'), DAY));
  const main = el('div');

  function body() {
    DEPTHS.forEach((d, i) => {
      const name = d ? t('levelN', { n: d }) : t('levelSurface');
      pick.options[i].textContent = open(doc.site, d) ? name : t('levelClosed', { name });
    });
    pick.value = depth;
    live = []; shown = open(doc.site, depth);
    main.replaceChildren(shown ? grid() : excavation(), ...(doc.plan ? [planBar()] : []));
    live.forEach(f => f());
  }

  // in plan mode the draft rooms are drawn; site rooms left out of the draft show faint and crossed out, under the empty tiles
  function grid() {
    const g = el('div', 'grid'), s = doc.site, p = doc.plan, at = (b, x, y, w = 1, h = 1) => { b.style.gridArea = `${y + 1} / ${x + 1} / span ${h} / span ${w}`; return b; };
    const old = new Map(s.rooms.map(r => [r.id, r])), bad = p ? summary(s, p).bad : {}, rooms = (p ?? s).rooms.filter(r => r.depth === depth);
    if (p) for (const o of s.rooms.filter(o => o.depth === depth && !p.rooms.some(r => r.id === o.id))) {
      const d = el('div', 'room gone');
      d.setAttribute('role', 'img'); d.setAttribute('aria-label', t('tileRemoved', { name: t(ROOMS[o.type].nameKey) }));
      d.append(el('b', '', TAG[o.type]()));
      g.append(at(d, o.x, o.y, ROOMS[o.type].w, ROOMS[o.type].h));
    }
    for (let y = 0; y < GRID.h; y++) for (let x = 0; x < GRID.w; x++) if (!roomAt({ rooms: rooms.filter(r => r.id !== moving) }, depth, x, y)) {
      const b = btn('', () => tap(x, y), 'tile');
      b.setAttribute('aria-label', t('tileEmpty'));
      g.append(at(b, x, y));
    }
    for (const r of rooms) {
      const def = ROOMS[r.type], o = p ? old.get(r.id) : r, moved = !!(o && p) && (o.depth !== r.depth || o.x !== r.x || o.y !== r.y);
      // move mode: the tapped tile of this room is the target (keyboard clicks have no position: its top-left)
      const pick = e => { const k = b.getBoundingClientRect(), cell = (v, n) => Math.max(0, Math.min(n - 1, Math.floor(v * n))); tap(r.x + cell((e.clientX - k.left) / k.width, def.w), r.y + cell((e.clientY - k.top) / k.height, def.h)); };
      const b = at(btn('', e => moving ? pick(e) : p ? planSheet(r) : roomSheet(r), r.type === 'elevator' ? 'room lift' : 'room'), r.x, r.y, def.w, def.h), left = el('small');
      b.dataset.id = r.id;
      b.classList.toggle('new', !!p && !o);
      b.classList.toggle('moved', moved);
      b.classList.toggle('bad', !!bad[r.id]);
      b.classList.toggle('moving', r.id === moving);
      b.append(el('b', '', r.type === 'elevator' ? '▣' : TAG[r.type]()), left);
      // a held cell names its anomaly, rooms that hold people their count, the delivery bay flags a waiting transfer request (also in plan mode)
      live.push(() => {
        const m = o ? minsLeft(doc.site, o) : 0, name = t(def.nameKey), h = doc.site.held.find(h => h.room === r.id), c = occupancy(doc.site, r.id);
        const held = h ? t(ANOMALIES[h.anomaly].nameKey) : '', ask = r.type === 'delivery' && requests(doc.site).length > 0;
        const occ = !c ? '' : c.of === null ? String(c.n) : `${c.n}/${c.of}`, said = !c ? [] : [c.of === null ? t('tileTests', { n: c.n }) : t('tileOccupancy', { n: c.n, of: c.of })];
        b.classList.toggle('building', m > 0); b.classList.toggle('alert', ask); left.textContent = m ? dur(m) : held || occ;
        b.setAttribute('aria-label', [m ? t('tileBuilding', { name, time: dur(m) }) : name, ...(held ? [held] : []), ...(m ? [] : said), ...(ask ? [t('tileRequest')] : []), ...(p && !o ? [t('tilePlanned')] : []), ...(moved ? [t('tileMoved')] : []), ...(bad[r.id] ? [ERR[bad[r.id]]()] : [])].join('. '));
      });
      g.append(b);
    }
    return g;
  }

  const stopMoving = () => { const id = moving; moving = null; body(); main.querySelector(`[data-id="${id}"]`)?.focus(); };

  // the draft's sums and the reason Confirm is off, refreshed every second: refunds and fees follow the site as rooms finish
  function planBar() {
    const box = el('div', 'plan'), sums = el('p', 'sums'), why = el('p', 'reason'), ok = btn(t('planConfirm'), ctx.act(d => ({ ...d, site: applyPlan(d.site, d.plan), plan: null })));
    live.push(() => {
      if (!doc.plan) return;   // a tick can bring the confirmed or discarded doc before act's redraw replaces this view
      const m = summary(doc.site, doc.plan);
      sums.replaceChildren(...[t('planCost', { n: num(m.cost) }), t('planFees', { n: num(m.fees) }), t('planRefunds', { n: num(m.refunds) }), t('planNet', { n: num(m.net) })].map(x => el('span', '', x)));
      why.textContent = m.why ? ERR[m.why]() : ''; ok.disabled = !!m.why;
    });
    box.append(...(moving ? [el('p', 'reason', t('planMoveHint'), { role: 'status' }), btn(t('cancel'), stopMoving)] : []), el('h2', '', t('planTitle')), sums, why, ok, btn(t('planDiscard'), ctx.act(d => ({ ...d, plan: null }))));
    return box;
  }

  function excavation() {
    const box = el('div', 'page');
    box.append(el('h2', '', t('levelN', { n: depth })), el('p', '', t('digText')));
    if (doc.site.dug['-2'] === null) box.append(Object.assign(btn(t('digGo', { cost: num(DIG.cost), time: dur(DIG.mins) }), on(dig)), { disabled: doc.site.funding < DIG.cost }));
    else {
      const left = el('p'), rb = btn('', on(rushDig));
      live.push(() => { const m = digMinsLeft(doc.site), c = rushCost(m); left.textContent = t('digLeft', { time: dur(m) }); rb.textContent = t('rush', { n: num(c) }); rb.disabled = doc.site.funding < c; });
      box.append(left, rb);
    }
    return box;
  }

  // bottom sheet over the screen; an action redraws the screen, which closes it. Focus moves in, and back to the opener on close.
  // A sheet opened from a sheet keeps the first opener. full: a full-screen document with a Close button.
  let opener = null;
  const wrap = el('div', 'sheet-wrap', null, { hidden: true, onclick: e => { if (e.target === wrap) close(); }, onkeydown: e => { if (e.key === 'Escape') close(); } });
  root.onkeydown = e => { if (e.key === 'Escape' && moving && wrap.hidden) stopMoving(); };
  const close = () => { wrap.hidden = true; sheetLive = []; opener?.focus(); opener = null; };
  // keep: a redraw of the same sheet, which keeps the scroll position and the focused button (same place, else same text)
  let keep = false;
  const sheet = (head, nodes = [], full = false) => {
    const p = el('div', full ? 'sheet page file' : 'sheet page', null, { tabIndex: -1 }), old = keep && !wrap.hidden && wrap.firstChild;
    Object.entries({ role: 'dialog', 'aria-modal': 'true', 'aria-label': head.textContent }).forEach(([k, v]) => p.setAttribute(k, v));
    // a full-screen page also gets a Close pinned to its top, so a long file never traps the player
    p.append(...(full ? [btn(t('close'), close, 'top-close')] : []), head, ...nodes, btn(full ? t('close') : t('cancel'), close));
    const was = old && old.contains(document.activeElement) ? document.activeElement : null, olds = old ? [...old.querySelectorAll('button')] : [];
    ctx.fresh(); if (wrap.hidden) opener = document.activeElement; wrap.replaceChildren(p); wrap.hidden = false; sheetLive.forEach(f => f());
    const bs = [...p.querySelectorAll('button')], to = was && (bs.length === olds.length ? bs[olds.indexOf(was)] : bs.find(b => b.textContent === was.textContent));
    if (old) p.scrollTop = old.scrollTop;
    (to && !to.disabled ? to : p).focus({ preventScroll: !!old });
  };
  // for opsview.js: on(f) acts with f(site, seed) and opens the same room's sheet again on the redraw, done() acts and closes
  let cur = null;
  const ui = { get doc() { return doc }, sheet, live: f => sheetLive.push(f), clear: () => { sheetLive = [] }, done: on,
    again: f => { keep = true; try { f() } finally { keep = false } },
    on: f => { const id = cur; return ctx.act(d => { const n = { ...d, site: f(d.site, d.seed) }; reopen = id; return n }) } };

  // plan mode: the draft's add, with only the edit rules (no link, no funding)
  function buildSheet(x, y) {
    sheetLive = [];
    const s = doc.site, p = doc.plan, whyOf = type => p ? whyNotPut(s, p, type, depth, x, y) : whyNot(s, type, depth, x, y);
    sheet(el('h2', '', p ? t('planAddTitle') : t('buildTitle')), Object.entries(ROOMS).map(([type, d]) => [type, d, whyOf(type)]).filter(([, , why]) => why !== 'zone' && why !== 'fixed').map(([type, d, why]) => {
      const b = btn('', p ? onPlan((s, p) => planAdd(s, p, type, depth, x, y)) : on(s => place(s, type, depth, x, y)), 'pick');
      b.disabled = !!why;
      b.append(el('b', '', t(d.nameKey)), el('span', '', t('costTime', { cost: num(d.cost), time: dur(d.mins) })), el('small', '', t(d.descKey)), ...(why ? [el('em', '', ERR[why]())] : []));
      return b;
    }));
  }

  // a site room's state and its rush button
  const rushRow = r => {
    const state = el('p'), rb = btn('', on(s => rush(s, r.id)));
    sheetLive.push(() => {
      const s = doc.site, m = minsLeft(s, r), c = rushCost(m);
      state.textContent = m ? t('buildingLeft', { time: dur(m) }) : t('roomReady');
      Object.assign(rb, { hidden: !m, textContent: t('rush', { n: num(c) }), disabled: s.funding < c });
    });
    return [state, rb];
  };

  // a room that holds people opens its operations sheet, which keeps these actions (made on each draw: their refreshers)
  function roomSheet(r) {
    sheetLive = []; cur = r.id;
    const d = ROOMS[r.type], acts = () => {
      const db = btn('', on(s => remove(s, r.id))), why = whyNotRemove(doc.site, r.id);
      db.disabled = !!why;
      sheetLive.push(() => { db.textContent = t('demolish', { n: num(refund(doc.site, r)) }); });
      return [el('p', '', t(d.descKey)), ...rushRow(r), db, ...(why ? [el('p', 'reason', ERR[why]())] : [])];
    };
    if (opsSheet(ui, r, [], d.fixed ? undefined : acts)) return;
    const head = el('h2', '', t(d.nameKey));
    if (d.fixed) return sheet(head, [el('p', '', t(d.descKey))]);
    sheet(head, acts());
  }

  // a draft room: move or remove it, rush it if it is a site room under construction; fixed rooms show their name only.
  // Fixed rooms with operations and held cells cannot change in a draft, so they open their operations sheet;
  // a site room that holds people opens its operations sheet with these plan actions.
  function planSheet(r) {
    sheetLive = []; cur = r.id;
    const d = ROOMS[r.type], o = doc.site.rooms.find(o => o.id === r.id), why = summary(doc.site, doc.plan).bad[r.id];
    const head = el('h2', '', t(d.nameKey)), note = why ? [el('p', 'reason', ERR[why]())] : [];
    const acts = () => [...note, ...(o ? rushRow(o) : []), btn(t('planMove'), () => { close(); moving = r.id; body(); main.querySelector('.plan button')?.focus(); }), btn(t('planRemove'), onPlan((s, p) => planRemove(s, p, r.id)))];
    if (o && opsSheet(ui, o, [el('p', 'reason', t('planHeld'))], d.fixed ? undefined : acts)) return;
    if (d.fixed) return sheet(head, note);
    sheet(head, acts());
  }

  const update = d => { doc = d; tick(); if (open(d.site, depth) !== shown) body(); else live.forEach(f => f()); sheetLive.forEach(f => f()); };
  tick(); body();
  root.replaceChildren(hud, tabs, main, btn(t('back'), ctx.menu, 'back'), wrap);
  const again = reopen && (doc.plan ?? doc.site).rooms.find(r => r.id === reopen);
  reopen = null;
  if (again) { main.querySelector(`[data-id="${again.id}"]`)?.focus(); (doc.plan ? planSheet : roomSheet)(again); }
  return update;
}
