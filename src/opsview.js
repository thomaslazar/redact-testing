// Operations sheets, opened from the site grid: administration, visitor entrance, delivery bay, a held cell and its file.
// ui comes from siteview.js: doc (the current doc), sheet(head, nodes, full), live(f) (refresh every second), clear(),
// on(f) (act with f(site, seed), then open this room's sheet again) and done(f) (act and close).
import { ROOMS } from './data/site.js';
import { built, beds, rushCost } from './site.js';
import { STAFF, DCLASS } from './data/ops.js';
import { ANOMALIES } from './data/anomalies.js';
import { cap, present, whyNotHire, hire, requisitionCost, whyNotRequisition, requisition, assign, requests, accept,
  whyNotTransfer, transfer, whyNotTest, startTest, testMinsLeft, rushTest, isRead } from './ops.js';
import { ERR, el, btn, dur, num, when } from './siteview.js';
import { t } from './i18n.js';

const MIN = 60000, DAY = 1440 * MIN, WEEK = 7 * DAY;
const minsTo = (s, every) => Math.ceil(((Math.floor(s.t / every) + 1) * every - s.t) / MIN);   // to the next boundary
const of = (s, kind) => s.staff.filter(p => p.kind === kind);
const reason = why => why ? [el('p', 'reason', ERR[why]())] : [];
const off = (b, why) => Object.assign(b, { disabled: !!why });
// a line whose text follows the clock
const timed = (ui, fn, tag = 'p') => { const e = el(tag); ui.live(() => { e.textContent = fn(ui.doc.site); }); return e; };
// what the sheets show apart from countdowns; when it changes (a test ends, a hire arrives, payday) the sheet is drawn again
const sig = s => JSON.stringify([s.funding, s.research, s.held, s.tests, s.files, s.log.length, s.reqs,
  s.staff.map(p => [p.id, p.at, present(s, p)]), s.rooms.map(r => built(s, r))]);
const open = (ui, draw) => {
  ui.clear();
  const was = sig(ui.doc.site);
  ui.live(() => { if (sig(ui.doc.site) !== was) ui.again(() => open(ui, draw)); });
  draw();
};

// opens the sheet for a fixed room or a held cell; false for any other room. note: lines a held cell shows first (plan mode)
export function opsSheet(ui, r, note = []) {
  const h = ui.doc.site.held.find(h => h.room === r.id);
  const draw = { admin, visitors, delivery }[r.type] ?? (h ? (ui, r) => cell(ui, r, note) : null);
  if (!draw) return false;
  open(ui, () => draw(ui, r));
  return true;
}

function admin(ui, r) {
  const s = ui.doc.site, next = (Math.floor(s.t / DAY) + 1) * DAY;
  const allow = s.held.reduce((n, h) => n + ANOMALIES[h.anomaly].allowance, 0);
  const pay = STAFF.researcher.salary * of(s, 'researcher').filter(p => p.arrive <= next).length;   // as payday counts them
  ui.sheet(el('h2', '', t(ROOMS[r.type].nameKey)), [timed(ui, s => t('adminPayday', { time: dur(minsTo(s, DAY)) })),
    el('p', '', t('adminAllowance', { n: num(allow) })), el('p', '', t('adminSalaries', { n: num(pay) })), el('p', 'reason', t('adminNet', { n: num(allow - pay) }))]);
}

function visitors(ui, r) {
  const s = ui.doc.site, rs = of(s, 'researcher'), why = whyNotHire(s), { hire: cost, mins } = STAFF.researcher;
  ui.sheet(el('h2', '', t(ROOMS[r.type].nameKey)), [
    el('p', '', t('visPresent', { n: rs.filter(p => present(s, p)).length })),
    ...rs.filter(p => !present(s, p)).map(p => timed(ui, s => t('visArrives', { code: p.code, time: dur(Math.ceil((p.arrive - s.t) / MIN)) }))),
    el('p', '', t('visDesks', { n: rs.length, cap: cap(s) })), el('p', '', t('bedsUsed', { n: rs.length, beds: beds(s).staff })),
    off(btn(t('hire', { n: num(cost), time: dur(mins) }), ui.on(hire)), why), ...reason(why),
    btn(t('staffList'), () => open(ui, () => staffList(ui, r)))]);
}

// everyone on the payroll: researchers with rank and assignment or arrival, D-class by code
function staffList(ui, r) {
  const s = ui.doc.site, busy = new Set(s.tests.map(x => x.staff));
  const rs = of(s, 'researcher').map(p => present(s, p)
    ? el('p', '', t('staffResearcher', { code: p.code, rank: p.rank, what: p.at === null ? t('staffFree')
      : busy.has(p.id) ? t('staffTesting', { name: t(ANOMALIES[p.at].nameKey) }) : t(ANOMALIES[p.at].nameKey) }))
    : timed(ui, s => t('staffResearcher', { code: p.code, rank: p.rank, what: t('staffArrives', { time: dur(Math.ceil((p.arrive - s.t) / MIN)) }) })));
  const ds = of(s, 'dclass').map(p => el('p', '', t('staffDclass', { code: p.code })));
  const none = () => [el('p', '', t('staffNone'))];
  ui.sheet(el('h2', '', t('staffTitle')), [el('h3', '', t('staffResearchers')), ...(rs.length ? rs : none()),
    el('h3', '', t('dclassTitle')), ...(ds.length ? ds : none()), btn(t('back'), () => opsSheet(ui, r))]);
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
    el('p', '', t('bedsUsed', { n: ds.length, beds: beds(s).dclass })), timed(ui, s => t('dclassBatch', { n: DCLASS.batch, time: dur(minsTo(s, WEEK)) })),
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
