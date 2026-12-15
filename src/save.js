// Pure save document + save codes. No DOM, no storage.
import { newSite, validSite } from './site.js';
import { validPlan } from './plan.js';
import { validOps } from './ops.js';
export const CURRENT = 4;
const PREFIX = 'RD1.';
const hex = n => (n >>> 0).toString(16).padStart(8, '0');

export const newSave = (rand, nowMs) => {
  const r = rand(), iso = new Date(nowMs).toISOString();
  return { v: CURRENT, id: hex(r[0]) + hex(r[1]), created: iso, saved: iso, real: nowMs, seed: r[2] >>> 0, sessions: 0, backedUp: 0, site: newSite(), plan: null, flags: {} };
};

const obj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const cnt = n => Number.isSafeInteger(n) && n >= 0;
export const validSave = d => obj(d) && d.v === CURRENT && /^[0-9a-f]{16}$/.test(d.id) && typeof d.created === 'string' && typeof d.saved === 'string'
  && cnt(d.real) && cnt(d.seed) && cnt(d.sessions) && cnt(d.backedUp) && validSite(d.site) && validOps(d.site) && (d.plan === null || validPlan(d.site, d.plan)) && obj(d.flags);

// migrations use frozen literals, never live data (src/data/*); renaming a room id needs a migration
export const MIGRATIONS = {
  1: d => ({ ...d, v: 2, plan: null }),
  2: d => ({ ...d, v: 3, site: { ...d.site, research: 0, staff: [], held: [], tests: [], files: {}, log: [], reqs: 0, sn: 1 } }),
  3: d => ({ ...d, v: 4, site: { ...d.site, staff: d.site.staff.map(s => ({ ...s, hurt: null })), incidents: [] } }),
}; // from-version -> doc => doc at from-version + 1

export const migrate = d => {
  if (!obj(d) || !Number.isInteger(d.v) || d.v < 1) throw new Error('bad');
  if (d.v > CURRENT) throw new Error('newer');
  while (d.v < CURRENT) {
    if (!MIGRATIONS[d.v]) throw new Error('bad');
    d = MIGRATIONS[d.v](d);
  }
  if (!validSave(d)) throw new Error('bad');
  return d;
};

export const startSession = d => ({ ...d, sessions: d.sessions + 1 });
export const markBackedUp = d => ({ ...d, backedUp: d.sessions });
export const needsBackup = d => d.sessions - d.backedUp >= 5 ? d.sessions - d.backedUp : 0;

const pipe = async (bytes, S) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new S('deflate-raw'))).arrayBuffer());

export const encodeCode = async d => {
  const z = await pipe(new TextEncoder().encode(JSON.stringify(d)), CompressionStream);
  return PREFIX + btoa(String.fromCharCode(...z)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
};

export const decodeCode = async text => {
  const t = String(text).replace(/\s+/g, '');
  if (!t.startsWith(PREFIX)) throw new Error('bad');
  let d;
  try {
    const b = atob(t.slice(PREFIX.length).replaceAll('-', '+').replaceAll('_', '/'));
    d = JSON.parse(new TextDecoder().decode(await pipe(Uint8Array.from(b, c => c.charCodeAt(0)), DecompressionStream)));
  } catch { throw new Error('bad'); }
  return migrate(d);
};
