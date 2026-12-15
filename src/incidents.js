// Incidents: rolled once per site hour and resolved against security coverage. Pure: never mutates a site.
// Imports ops.js and is imported by it; both sides only call across the cycle at run time.
import { covered, cover, present } from './ops.js';
import { built } from './site.js';
import { ROOMS } from './data/site.js';
import { ANOMALIES } from './data/anomalies.js';
import { INCIDENTS } from './data/incidents.js';
import { rngFor } from './rng.js';

const HOUR = 3_600_000, KEEP = 50, STREAM = 0x1c1d;
const note = (site, i) => ({ ...site, incidents: [...site.incidents, { t: site.t, covered: false, lost: [], hurt: [], ...i }].slice(-KEEP) });
const hurt = (site, id, until) => ({ ...site, staff: site.staff.map(s => s.id === id ? { ...s, hurt: Math.max(s.hurt ?? 0, until) } : s) });

// D-class at home (present, not out on a test), counted into built blocks in room-id order, as many as each sleeps
const blocks = site => {
  const out = new Set(site.tests.flatMap(x => x.dclass));
  const home = site.staff.filter(s => s.kind === 'dclass' && present(site, s) && !out.has(s.id)).map(s => s.id);
  return site.rooms.filter(r => r.type === 'dblock' && built(site, r)).sort((a, b) => a.id.slice(1) - b.id.slice(1))
    .map(r => ({ room: r.id, who: home.splice(0, ROOMS.dblock.beds.dclass) })).filter(b => b.who.length);
};

// one handler per kind; each draws from the hour's stream in a fixed order
const KINDS = {
  fault(s, r, d) {
    for (const h of s.held) if (r() < (d.chance[ANOMALIES[h.anomaly].cls] ?? 0)) {
      const c = covered(s, h.room);
      s = note({ ...s, funding: s.funding - (c ? d.covered : d.open).cost }, { kind: 'fault', room: h.room, covered: c, anomaly: h.anomaly });
    }
    return s;
  },
  unrest(s, r, d) {
    for (const b of blocks(s)) if (r() < d.chance * b.who.length) {
      const g = cover(s, b.room), lost = g ? [] : b.who.slice(0, d.open.lost), hit = g && r() < d.covered.hurt ? [g.id] : [];
      s = { ...s, staff: s.staff.filter(p => !lost.includes(p.id)) };
      if (hit.length) s = hurt(s, g.id, s.t + d.covered.hours * HOUR);
      s = note(s, { kind: 'unrest', room: b.room, covered: !!g, lost, hurt: hit });
    }
    return s;
  },
  // coverage does not change an accident; the record notes it anyway
  accident(s, r, d) {
    for (const x of s.tests) if (r() < d.chance) {
      const room = s.held.find(h => h.anomaly === x.anomaly).room;
      s = note(hurt(s, x.staff, s.t + d.hours * HOUR), { kind: 'accident', room, covered: covered(s, room), hurt: [x.staff], anomaly: x.anomaly });
    }
    return s;
  },
  // an uncovered hug costs that hour's study of the anomaly (see study in ops.js)
  hug(s, r, d) {
    const h = s.held.find(h => h.anomaly === d.anomaly);
    return h && r() < d.chance ? note(s, { kind: 'hug', room: h.room, covered: covered(s, h.room), anomaly: h.anomaly }) : s;
  },
};

// Decides and applies every incident of the hour at site.t. Funding may go below zero.
export const roll = (site, seed, table = INCIDENTS) => {
  const r = rngFor(seed, STREAM, Math.floor(site.t / HOUR));
  return Object.keys(table).reduce((s, k) => KINDS[k](s, r, table[k]), site);
};

// Trust boundary for imported saves: never throws.
const sid = id => typeof id === 'string' && /^s[1-9]\d*$/.test(id);
export const validIncident = i => !!i && typeof i === 'object' && !Array.isArray(i) && Object.hasOwn(INCIDENTS, i.kind)
  && Number.isSafeInteger(i.t) && i.t >= 0 && typeof i.room === 'string' && typeof i.covered === 'boolean'
  && [i.lost, i.hurt].every(xs => Array.isArray(xs) && xs.every(sid)) && (i.anomaly === undefined || Object.hasOwn(ANOMALIES, i.anomaly));
