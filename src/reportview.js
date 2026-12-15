// The site report after an absence: a typewritten page, sections only when they have something in them, then Continue.
// rep from report.js; ctx: site (the site after the absence, for codes, room and anomaly names) and done().
import { ROOMS } from './data/site.js';
import { ANOMALIES } from './data/anomalies.js';
import { INCIDENTS } from './data/incidents.js';
import { el, btn, dur, when } from './siteview.js';
import { t } from './i18n.js';

const MIN = 60000;
const signed = n => n.toLocaleString(document.documentElement.lang, { signDisplay: 'exceptZero' });

// an incident record's memo line; also the Administration sheet's recent incidents, where the room may since be gone
export function memo(s, i) {
  const d = INCIDENTS[i.kind], memoKey = d.memoKey[i.covered ? 'covered' : 'open'], type = s.rooms.find(r => r.id === i.room)?.type;
  return t(memoKey, { room: type ? t(ROOMS[type].nameKey) : t('incRoomGone'), n: i.kind === 'fault' ? (i.covered ? d.covered : d.open).cost : d.hours,
    anomaly: i.anomaly ? t(ANOMALIES[i.anomaly].nameKey) : '', code: i.hurt.length ? s.staff.find(p => p.id === i.hurt[0]).code : '' });
}

export function drawReport(root, rep, ctx) {
  const s = ctx.site, who = id => s.staff.find(p => p.id === id);
  const section = (head, lines) => lines.length ? [el('h3', '', head), ...lines] : [];
  const p = text => el('p', '', text);
  const tests = rep.tests.flatMap(e => {
    const d = ANOMALIES[e.anomaly].tests.find(d => d.id === e.test), o = d.outcomes.find(o => o.key === e.outcome);
    return [el('b', '', t('logHead', { when: when(e.t), name: t(d.nameKey) })), p(t(o.logKey))];
  });
  const incidents = rep.incidents.map(i => p(memo(s, i)));
  const accounts = [...(rep.funding ? [p(t('reportFunding', { n: signed(rep.funding) }))] : []), ...(rep.research ? [p(t('reportResearch', { n: signed(rep.research) }))] : [])];
  const people = [...(rep.dclassIn ? [p(t('reportDclassIn', { n: rep.dclassIn }))] : []), ...(rep.dclassLost ? [p(t('reportDclassLost', { n: rep.dclassLost }))] : []),
    ...rep.staffIn.map(id => p(who(id).kind === 'security' ? t('reportArrivedSecurity', { code: who(id).code }) : t('reportArrivedResearcher', { code: who(id).code })))];
  const hurt = rep.hurt.map(id => p(t('reportHurt', { code: who(id).code, when: when(who(id).hurt) })));
  const empty = !accounts.length && !people.length && !tests.length && !incidents.length;
  const page = el('div', 'page report');
  page.append(el('h2', '', t('reportTitle')), p(when(s.t)), p(t('reportAway', { time: dur(Math.floor(rep.away / MIN)) })),
    ...(rep.capped ? [p(t('reportCapped', { time: dur(Math.floor(rep.capped / MIN)) }))] : []),
    ...(empty ? [p(t('reportNone'))] : []),
    ...section(t('reportAccounts'), accounts), ...section(t('reportPersonnel'), people), ...section(t('reportTests'), tests),
    ...section(t('reportIncidents'), incidents), ...section(t('reportInjuries'), hurt), btn(t('continue'), ctx.done));
  root.replaceChildren(page);
}
