// The site report after an absence: what changed between two sites. Pure: no DOM, no clock, never mutates its input.
import { ANOMALIES } from './data/anomalies.js';

export const REPORT_MIN_MS = 15 * 60000;
export const shouldReport = awayMs => awayMs >= REPORT_MIN_MS;

// cappedMs: real time beyond the 24 h cap that was not applied.
// D-class lost come from the window's test log and incident records; arrivals are what balances the count.
// shortcut: log and incidents keep 50 entries, so a window with more undercounts; fine while a day holds far fewer
export function report(before, after, cappedMs) {
  const inside = e => e.t > before.t && e.t <= after.t, dc = s => s.staff.filter(p => p.kind === 'dclass').length;
  const tests = after.log.filter(inside), incidents = after.incidents.filter(inside);
  const dclassLost = tests.reduce((n, e) => n + ANOMALIES[e.anomaly].tests.find(d => d.id === e.test).outcomes.find(o => o.key === e.outcome).lost, 0)
    + incidents.reduce((n, i) => n + i.lost.length, 0);
  return { away: after.t - before.t, capped: cappedMs, funding: after.funding - before.funding, research: after.research - before.research,
    dclassIn: Math.max(0, dc(after) - dc(before) + dclassLost), dclassLost: Math.max(0, dclassLost),
    staffIn: after.staff.filter(p => p.kind !== 'dclass' && inside({ t: p.arrive })).map(p => p.id),
    hurt: [...new Set(incidents.flatMap(i => i.hurt))], tests, incidents };
}
