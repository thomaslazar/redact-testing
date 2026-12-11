// The site screen: funding and clock, level tabs, the 6×6 grid, and bottom sheets to build, rush and demolish.
// drawSite returns update(doc): the per-second tick refreshes, in place, only what shows time.
import { GRID, DEPTHS, DIG, ROOMS } from './data/site.js';
import { open, built, roomAt, whyNot, place, minsLeft, rushCost, rush, whyNotRemove, remove, dig, digMinsLeft, rushDig } from './site.js';
import { t } from './i18n.js';

// rule errors (Error(reason) or a whyNot reason) in words; ui.js uses it for toasts
export const ERR = {
  level: () => t('errLevel'), zone: () => t('errZone'), bounds: () => t('errBounds'), taken: () => t('errTaken'), link: () => t('errLink'),
  funds: () => t('errFunds'), built: () => t('errBuilt'), dug: () => t('errDug'), fixed: () => t('errFixed'), missing: () => t('errMissing'),
};
// short labels on the grid; the elevator is drawn as ▣
const TAG = {
  admin: () => t('tagAdmin'), visitors: () => t('tagVisitors'), delivery: () => t('tagDelivery'), offices: () => t('tagOffices'),
  corridor: () => t('tagCorridor'), security: () => t('tagSecurity'), quarters: () => t('tagQuarters'), dblock: () => t('tagDblock'),
  lab: () => t('tagLab'), cellSafe: () => t('tagCellSafe'), cellHumanoid: () => t('tagCellHumanoid'), vaultKeter: () => t('tagVaultKeter'),
};
const DAY = 86_400_000;
const pad = n => String(n).padStart(2, '0');
const num = n => n.toLocaleString(document.documentElement.lang);
const dur = m => m < 60 ? t('durMin', { n: m }) : m % 60 ? t('durHourMin', { h: Math.floor(m / 60), m: m % 60 }) : t('durHour', { h: m / 60 });
const el = (tag, cls = '', text = null, attrs = {}) => Object.assign(document.createElement(tag), { className: cls }, text == null ? {} : { textContent: text }, attrs);
const btn = (text, fn, cls = '') => el('button', cls, text, { type: 'button', onclick: fn });
let depth = -1, saveId = null;   // the level shown, kept across redraws of the same save

export function drawSite(root, ctx) {
  if (ctx.doc.id !== saveId) { saveId = ctx.doc.id; depth = -1; }
  let doc = ctx.doc, live = [], sheetLive = [], shown;   // live: refreshers for the level shown; shown: was it open when drawn
  const on = f => ctx.act(d => ({ ...d, site: f(d.site) }));

  const funding = el('span'), clock = el('span'), hud = el('div', 'site-hud');
  hud.append(funding, clock);
  const tick = () => {
    const s = doc.site, m = Math.floor(s.t % DAY / 60000);
    funding.textContent = t('siteFunding', { n: num(s.funding) });
    clock.textContent = t('siteClock', { day: Math.floor(s.t / DAY) + 1, time: `${pad(Math.floor(m / 60))}:${pad(m % 60)}` });
  };
  const tabs = el('div', 'tabs');
  tabs.append(...DEPTHS.map(d => btn(d ? t('levelN', { n: d }) : t('levelSurface'), () => { depth = d; body(); })));
  const main = el('div');

  function body() {
    DEPTHS.forEach((d, i) => tabs.children[i].setAttribute('aria-pressed', d === depth));
    live = []; shown = open(doc.site, depth);
    main.replaceChildren(shown ? grid() : excavation());
    live.forEach(f => f());
  }

  function grid() {
    const g = el('div', 'grid'), s = doc.site, at = (b, x, y, w = 1, h = 1) => { b.style.gridArea = `${y + 1} / ${x + 1} / span ${h} / span ${w}`; return b; };
    for (let y = 0; y < GRID.h; y++) for (let x = 0; x < GRID.w; x++)
      if (!roomAt(s, depth, x, y)) g.append(at(btn('', () => buildSheet(x, y), 'tile'), x, y));
    for (const b of g.children) b.setAttribute('aria-label', t('tileEmpty'));
    for (const r of s.rooms.filter(r => r.depth === depth)) {
      const def = ROOMS[r.type], b = at(btn('', () => roomSheet(r), r.type === 'elevator' ? 'room lift' : 'room'), r.x, r.y, def.w, def.h), left = el('small');
      b.append(el('b', '', r.type === 'elevator' ? '▣' : TAG[r.type]()), left);
      live.push(() => {
        const m = minsLeft(doc.site, r), name = t(def.nameKey);
        b.classList.toggle('building', m > 0); left.textContent = m ? dur(m) : '';
        b.setAttribute('aria-label', m ? t('tileBuilding', { name, time: dur(m) }) : name);
      });
      g.append(b);
    }
    return g;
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
  let opener = null;
  const wrap = el('div', 'sheet-wrap', null, { hidden: true, onclick: e => { if (e.target === wrap) close(); }, onkeydown: e => { if (e.key === 'Escape') close(); } });
  const close = () => { wrap.hidden = true; sheetLive = []; opener?.focus(); opener = null; };
  const sheet = (head, ...nodes) => {
    const p = el('div', 'sheet page', null, { tabIndex: -1 });
    Object.entries({ role: 'dialog', 'aria-modal': 'true', 'aria-label': head.textContent }).forEach(([k, v]) => p.setAttribute(k, v));
    p.append(head, ...nodes, btn(t('cancel'), close));
    ctx.fresh(); opener = document.activeElement; wrap.replaceChildren(p); wrap.hidden = false; sheetLive.forEach(f => f()); p.focus();
  };

  function buildSheet(x, y) {
    sheetLive = [];
    const s = doc.site;
    sheet(el('h2', '', t('buildTitle')), ...Object.entries(ROOMS).map(([type, d]) => [type, d, whyNot(s, type, depth, x, y)]).filter(([, , why]) => why !== 'zone').map(([type, d, why]) => {
      const b = btn('', on(s => place(s, type, depth, x, y)), 'pick');
      b.disabled = !!why;
      b.append(el('b', '', t(d.nameKey)), el('span', '', t('costTime', { cost: num(d.cost), time: dur(d.mins) })), el('small', '', t(d.descKey)), ...(why ? [el('em', '', ERR[why]())] : []));
      return b;
    }));
  }

  function roomSheet(r) {
    sheetLive = [];
    const d = ROOMS[r.type], head = [el('h2', '', t(d.nameKey)), el('p', '', t(d.descKey))];
    if (d.fixed) return sheet(...head);
    const state = el('p'), rb = btn('', on(s => rush(s, r.id))), db = btn('', on(s => remove(s, r.id))), why = whyNotRemove(doc.site, r.id);
    db.disabled = !!why;
    sheetLive.push(() => {
      const s = doc.site, m = minsLeft(s, r), c = rushCost(m);
      state.textContent = m ? t('buildingLeft', { time: dur(m) }) : t('roomReady');
      Object.assign(rb, { hidden: !m, textContent: t('rush', { n: num(c) }), disabled: s.funding < c });
      db.textContent = t('demolish', { n: num(built(s, r) ? Math.floor(d.cost / 2) : d.cost) });
    });
    sheet(...head, state, rb, db, ...(why ? [el('p', 'reason', ERR[why]())] : []));
  }

  const update = d => { doc = d; tick(); if (open(d.site, depth) !== shown) body(); else live.forEach(f => f()); sheetLive.forEach(f => f()); };
  tick(); body();
  root.replaceChildren(hud, tabs, main, btn(t('back'), ctx.menu, 'back'), wrap);
  return update;
}
