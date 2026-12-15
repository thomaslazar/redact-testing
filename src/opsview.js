// Operations sheets, opened from the site grid: administration, visitor entrance, delivery bay, a held cell and its file,
// and what quarters, D-class blocks, labs and security posts hold.
// ui comes from siteview.js: doc (the current doc), sheet(head, nodes, full), live(f) (refresh every second), clear(),
// on(f) (act with f(site, seed), then open this room's sheet again) and done(f) (act and close).
import { ROOMS } from './data/site.js';
import { built, beds, rushCost } from './site.js';
import { STAFF, DCLASS } from './data/ops.js';
import { ANOMALIES } from './data/anomalies.js';
import { cap, present, able, whyNotHire, hire, requisitionCost, whyNotRequisition, requisition, assign, requests, accept,
  whyNotTransfer, transfer, whyNotTest, startTest, testMinsLeft, rushTest, isRead, guard, covered, occupancy, reach } from './ops.js';
import { ERR, el, btn, dur, num, when } from './siteview.js';
import { memo } from './reportview.js';
import { t } from './i18n.js';

const MIN = 60000, DAY = 1440 * MIN;
const minsTo = (s, every) => Math.ceil(((Math.floor(s.t / every) + 1) * every - s.t) / MIN);   // to the next boundary
const of = (s, kind) => s.staff.filter(p => p.kind === kind);
const reason = why => why ? [el('p', 'reason', ERR[why]())] : [];
const off = (b, why) => Object.assign(b, { disabled: !!why });
// a line whose text follows the clock
const timed = (ui, fn, tag = 'p') => { const e = el(tag); ui.live(() => { e.textContent = fn(ui.doc.site); }); return e; };
// what the sheets show apart from countdowns; when it changes (a test ends, a hire arrives, payday) the sheet is drawn again
const sig = s => JSON.stringify([s.funding, s.research, s.held, s.tests, s.files, s.log.length, s.reqs, s.incidents.length,
  s.staff.map(p => [p.id, p.at, present(s, p), able(s, p)]), s.rooms.map(r => built(s, r))]);
const open = (ui, draw) => {
  ui.clear();
  const was = sig(ui.doc.site);
  ui.live(() => { if (sig(ui.doc.site) !== was) ui.again(() => open(ui, draw)); });
  draw();
};

// opens the sheet for a fixed room, a held cell or a room that holds people; false for any other room.
// note: lines a held cell shows first (plan mode); acts(): the build or plan actions a room that holds people keeps
export function opsSheet(ui, r, note = [], acts = () => []) {
  const h = ui.doc.site.held.find(h => h.room === r.id);
  const draw = { admin, visitors, delivery }[r.type] ?? (h ? (ui, r) => cell(ui, r, note)
    : occupancy(ui.doc.site, r.id) ? (ui, r) => (r.type === 'security' ? post : room)(ui, r, acts) : null);
  if (!draw) return false;
  open(ui, () => draw(ui, r));
  return true;
}

function admin(ui, r) {
  const s = ui.doc.site, next = (Math.floor(s.t / DAY) + 1) * DAY;
  const allow = s.held.reduce((n, h) => n + ANOMALIES[h.anomaly].allowance, 0);
  const pay = k => STAFF[k].salary * of(s, k).filter(p => p.arrive <= next).length, rp = pay('researcher'), gp = pay('security');   // as payday counts them
  const recent = s.incidents.slice(-5).reverse().flatMap(i => [el('b', '', when(i.t)), el('p', '', memo(s, i))]);
  ui.sheet(el('h2', '', t(ROOMS[r.type].nameKey)), [timed(ui, s => t('adminPayday', { time: dur(minsTo(s, DAY)) })),
    el('p', '', t('adminAllowance', { n: num(allow) })), el('p', '', t('adminSalaries', { n: num(rp + gp), r: num(rp), g: num(gp) })),
    el('p', 'reason', t('adminNet', { n: num(allow - rp - gp) })),
    el('h3', '', t('adminIncidents')), ...(recent.length ? recent : [el('p', '', t('adminNoIncidents'))])]);
}

function visitors(ui, r) {
  const s = ui.doc.site, rs = of(s, 'researcher'), gs = of(s, 'security'), n = rs.length + gs.length;
  const rw = whyNotHire(s, 'researcher'), gw = whyNotHire(s, 'security'), R = STAFF.researcher, G = STAFF.security;
  const left = p => dur(Math.ceil((p.arrive - s.t) / MIN));
  ui.sheet(el('h2', '', t(ROOMS[r.type].nameKey)), [
    el('p', '', t('visPresent', { n: rs.filter(p => present(s, p)).length })),
    el('p', '', t('visPresentSecurity', { n: gs.filter(p => present(s, p)).length })),
    ...rs.filter(p => !present(s, p)).map(p => timed(ui, s => t('visArrives', { code: p.code, time: left(p) }))),
    ...gs.filter(p => !present(s, p)).map(p => timed(ui, s => t('visArrivesSecurity', { code: p.code, time: left(p) }))),
    el('p', '', t('visDesks', { n, cap: cap(s) })), el('p', '', t('bedsUsed', { n, beds: beds(s).staff })),
    off(btn(t('hire', { n: num(R.hire), time: dur(R.mins) }), ui.on(hire)), rw), ...reason(rw),
    off(btn(t('hireSecurity', { n: num(G.hire), time: dur(G.mins) }), ui.on((s, seed) => hire(s, seed, 'security'))), gw), ...(gw && gw !== rw ? reason(gw) : []),
    btn(t('staffList'), () => open(ui, () => staffList(ui, r)))]);
}

// everyone on the payroll: researchers and security with rank and assignment, injury or arrival, D-class by code
function staffList(ui, r) {
  const s = ui.doc.site, busy = new Set(s.tests.map(x => x.staff));
  const at = p => p.kind === 'security' ? t('staffPost', { n: s.rooms.find(o => o.id === p.at).depth })
    : busy.has(p.id) ? t('staffTesting', { name: t(ANOMALIES[p.at].nameKey) }) : t(ANOMALIES[p.at].nameKey);
  const what = p => { const w = p.at === null ? t('staffFree') : at(p); return p.hurt > s.t ? t('staffHurt', { what: w, when: when(p.hurt) }) : w };
  const line = (p, what) => p.kind === 'security' ? t('staffSecurity', { code: p.code, rank: p.rank, what }) : t('staffResearcher', { code: p.code, rank: p.rank, what });
  const people = kind => of(s, kind).map(p => present(s, p) ? el('p', '', line(p, what(p)))
    : timed(ui, s => line(p, t('staffArrives', { time: dur(Math.ceil((p.arrive - s.t) / MIN)) }))));
  const rs = people('researcher'), gs = people('security'), ds = of(s, 'dclass').map(p => el('p', '', t('staffDclass', { code: p.code })));
  const none = () => [el('p', '', t('staffNone'))];
  ui.sheet(el('h2', '', t('staffTitle')), [el('h3', '', t('staffResearchers')), ...(rs.length ? rs : none()),
    el('h3', '', t('staffSecurityTitle')), ...(gs.length ? gs : none()),
    el('h3', '', t('dclassTitle')), ...(ds.length ? ds : none()), btn(t('back'), () => opsSheet(ui, r))]);
}

// a room that holds people: how many and who, then the room's own actions
const occ = (o, type) => type === 'lab' ? t('labTests', { n: o.n }) : type === 'security' ? t('postGuards', { n: o.n, of: o.of }) : t('bedsUsed', { n: o.n, beds: o.of });
const codes = (s, who) => who.map(id => { const p = s.staff.find(p => p.id === id); return p.kind === 'dclass' ? t('staffDclass', { code: p.code }) : String(p.code) }).join(', ');
function room(ui, r, acts) {
  const s = ui.doc.site, o = occupancy(s, r.id);
  ui.sheet(el('h2', '', t(ROOMS[r.type].nameKey)), [el('p', '', occ(o, r.type)), ...(o.n ? [el('p', '', codes(s, o.who))] : []), ...acts()]);
}

// a security post: its guards, every able guard to post here or stand down, and the rooms it covers on this level
function post(ui, r, acts) {
  const s = ui.doc.site, o = occupancy(s, r.id), full = o.n >= o.of;
  const rows = of(s, 'security').filter(p => p.at === r.id || able(s, p)).map(p => p.at === r.id
    ? btn(t('guardOff', { code: p.code }), ui.on(s => guard(s, p.id, null)))
    : off(btn(t('guardOn', { code: p.code }), ui.on(s => guard(s, p.id, r.id))), full));
  const on = o.who.some(id => able(s, s.staff.find(p => p.id === id))) && built(s, r);
  const near = reach(s, r.id).filter(x => x.type !== 'corridor' && x.type !== 'elevator').map(x => {
    const h = s.held.find(h => h.room === x.id);
    return h ? t('postCell', { room: t(ROOMS[x.type].nameKey), anomaly: t(ANOMALIES[h.anomaly].nameKey) }) : t(ROOMS[x.type].nameKey);
  });
  ui.sheet(el('h2', '', t(ROOMS[r.type].nameKey)), [el('p', '', occ(o, r.type)), ...(o.n ? [el('p', '', codes(s, o.who))] : []),
    ...rows, ...(rows.length ? [] : [el('p', 'reason', t('postNoGuard'))]), ...(full && rows.length > o.n ? reason('full') : []),
    el('h3', '', t('postCovers')), el('p', '', near.length ? near.join(', ') : t('staffNone')), ...(on ? [] : [el('p', 'reason', t('postIdle'))]),
    ...acts()]);
}

function delivery(ui, r) {
  const s = ui.doc.site, ds = of(s, 'dclass'), why = whyNotRequisition(s);
  const asks = requests(s).map(a => {
    const A = ANOMALIES[a], kind = t(ROOMS[A.cell].nameKey), box = el('div', 'item');
    const p = ui.doc.plan, stays = o => !p || p.rooms.some(x => x.id === o.id && x.depth === o.depth && x.x === o.x && x.y === o.y);
    const frees = s.rooms.filter(o => o.type === A.cell && built(s, o) && !s.held.some(h => h.room === o.id)), free = frees.length > 0, room = frees.find(stays) ?? null;
    box.append(el('b', '', t(A.nameKey)), el('p', '', t('reqInfo', { cls: t(A.classKey), n: num(A.allowance), cell: kind })),
      room ? btn(t('accept'), ui.on(s => accept(s, a, room.id))) : el('p', 'reason', free ? t('reqPlanCell', { cell: kind }) : t('reqNeedCell', { cell: kind })));
    return box;
  });
  ui.sheet(el('h2', '', t(ROOMS[r.type].nameKey)), [el('h3', '', t('reqTitle')), ...(asks.length ? asks : [el('p', '', t('reqNone'))]),
    el('h3', '', t('dclassTitle')), el('p', '', t('dclassPresent', { n: ds.filter(p => present(s, p)).length })),
    el('p', '', t('bedsUsed', { n: ds.length, beds: beds(s).dclass })), timed(ui, s => t('dclassBatch', { n: DCLASS.batch, time: dur(minsTo(s, DAY)) })),
    off(btn(t('requisition', { n: num(requisitionCost(s)) }), ui.on(requisition)), why), ...reason(why)]);
}

function cell(ui, r, note) {
  const s = ui.doc.site, a = s.held.find(h => h.room === r.id).anomaly, A = ANOMALIES[a];
  const busy = new Set(s.tests.map(x => x.staff)), mine = of(s, 'researcher').filter(p => p.at === a);
  const free = of(s, 'researcher').find(p => p.at === null && present(s, p)), idle = mine.find(p => !busy.has(p.id));
  const full = mine.length >= A.maxStudy, run = s.tests.find(x => x.anomaly === a), tw = whyNotTransfer(s, a);
  const tests = A.tests.map(d => {
    const why = whyNotTest(s, a, d.id), box = el('div', 'item');
    box.append(el('b', '', t(d.nameKey)), ...(isRead(s, a, d.section) ? [el('small', '', t('testRead'))] : []),
      el('p', '', t('testInfo', { time: dur(d.mins), d: d.dclass, n: d.research })),
      off(btn(t('testStart'), ui.on(s => startTest(s, a, d.id))), why), ...(why && why !== 'busy' ? reason(why) : []));
    return box;
  });
  const running = run ? (() => {
    const d = A.tests.find(d => d.id === run.test), name = t(d.nameKey), rb = btn('', ui.on(s => rushTest(s, a)));
    ui.live(() => { const s = ui.doc.site, c = rushCost(testMinsLeft(s, a)); Object.assign(rb, { hidden: !c, textContent: t('rush', { n: num(c) }), disabled: s.funding < c }); });
    return [timed(ui, s => t('testRunning', { name, time: dur(testMinsLeft(s, a)) })), rb];
  })() : [];
  ui.sheet(el('h2', '', t(A.nameKey)), [...note, el('p', '', t('cellInfo', { cls: t(A.classKey), n: num(A.allowance) })),
    covered(s, r.id) ? el('p', '', t('cellCovered')) : el('p', 'reason', t('cellOpen')),
    el('h3', '', t('studyTitle')), el('p', '', t('studyCount', { n: mine.length, max: A.maxStudy })),
    off(btn(t('assignAdd'), ui.on(s => assign(s, free.id, a))), full || !free), ...(full ? reason('full') : free ? [] : [el('p', 'reason', t('noFreeResearcher'))]),
    off(btn(t('assignRemove'), ui.on(s => assign(s, idle.id, null))), !idle), ...(mine.length && !idle ? reason('busy') : []),
    el('h3', '', t('testsTitle')), ...running, ...tests,
    btn(t('openFile'), () => open(ui, () => file(ui, r, a))),
    off(btn(t('transferOut', { n: num(A.fee) }), () => open(ui, () => ui.sheet(el('h2', '', t(A.nameKey)),
      [el('p', '', t('transferAsk', { n: num(A.fee) })), btn(t('transferYes'), ui.done(s => transfer(s, a)))]))), tw), ...reason(tw)]);
}

// the file: read sections in full, unread ones as black bars of the same shape, then this anomaly's test log, newest first
function file(ui, r, a) {
  const s = ui.doc.site, A = ANOMALIES[a], studied = s.files[a]?.studied ?? 0;
  const secs = A.sections.map(c => {
    const p = el('p');
    if (isRead(s, a, c.id)) p.textContent = t(c.textKey);
    else {
      const by = A.tests.find(d => d.section === c.id), bar = el('span', 'redact', t(c.textKey).replace(/\S/g, 'x'));
      bar.setAttribute('role', 'img');
      bar.setAttribute('aria-label', t('redacted'));
      p.append(bar, el('small', '', c.id === 'description' ? t('fileStudyLeft', { n: A.describeAt - studied })
        : t('fileNeedsTest', { name: t(by.nameKey) })));
    }
    return p;
  });
  const log = s.log.filter(e => e.anomaly === a).reverse().flatMap(e => {
    const d = A.tests.find(d => d.id === e.test), o = d.outcomes.find(o => o.key === e.outcome);
    return [el('b', '', t('logHead', { when: when(e.t), name: t(d.nameKey) })), el('p', '', t(o.logKey))];
  });
  ui.sheet(el('h2', '', t(A.nameKey)), [...secs, el('h3', '', t('logTitle')), ...(log.length ? log : [el('p', '', t('logNone'))]),
    btn(t('back'), () => opsSheet(ui, r))], true);
}
