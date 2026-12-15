// Site rules: rooms, placement, building, rush, demolish, digging. Pure: never mutates a site.
// Times are site-time ms; ops.js advance moves the clock.
import { GRID, DEPTHS, START_FUNDING, DIG, ROOMS, FIXED } from './data/site.js';

const MIN = 60000;
const fail = reason => { throw new Error(reason) };
export const ZONES = { all: () => true, surface: d => d === 0, under: d => d < 0, deep: d => d === -2 };

export const newSite = () => ({
  t: 0, funding: START_FUNDING, dug: { '-2': null },
  rooms: FIXED.map((f, i) => ({ id: 'r' + (i + 1), ...f, done: 0 })), next: FIXED.length + 1,
  research: 0, staff: [], held: [], tests: [], files: {}, log: [], reqs: 0, sn: 1, incidents: [],
});

export const open = (site, depth) => depth === 0 || depth === -1 || (depth === -2 && site.dug['-2'] !== null && site.dug['-2'] <= site.t);
export const built = (site, room) => room.done <= site.t;
// a finished or relocated (room.moved) room refunds half; only a never-finished, unmoved one refunds all
export const refund = (site, room) => { const { cost } = ROOMS[room.type]; return built(site, room) || room.moved ? Math.floor(cost / 2) : cost };

export const tiles = r => { const { w, h } = ROOMS[r.type], out = []; for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < h; dy++) out.push([r.x + dx, r.y + dy]); return out };
export const covers = (r, x, y) => x >= r.x && y >= r.y && x < r.x + ROOMS[r.type].w && y < r.y + ROOMS[r.type].h;
export const roomAt = (site, depth, x, y) => site.rooms.find(r => r.depth === depth && covers(r, x, y)) ?? null;
export const touches = (a, b) => tiles(a).some(([x, y]) => covers(b, x + 1, y) || covers(b, x - 1, y) || covers(b, x, y + 1) || covers(b, x, y - 1));

// Flood fill from the depth's elevator; returns the set of connected rooms.
export const linked = (rooms, depth) => {
  const on = rooms.filter(r => r.depth === depth), seen = new Set(on.filter(r => r.type === 'elevator'));
  for (const r of seen) for (const o of on) if (!seen.has(o) && touches(r, o)) seen.add(o);   // a Set iterates items added during the loop
  return seen;
};

export function whyNot(site, type, depth, x, y) {
  const def = ROOMS[type];
  if (!DEPTHS.includes(depth) || !open(site, depth)) return 'level';
  if (def.fixed || !ZONES[def.zone](depth)) return 'zone';
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x + def.w > GRID.w || y + def.h > GRID.h) return 'bounds';
  const room = { type, depth, x, y };
  if (tiles(room).some(([tx, ty]) => roomAt(site, depth, tx, ty))) return 'taken';
  if (![...linked(site.rooms, depth)].some(r => touches(room, r))) return 'link';
  if (site.funding < def.cost) return 'funds';
  return null;
}

export function place(site, type, depth, x, y) {
  const why = whyNot(site, type, depth, x, y);
  if (why) fail(why);
  const { cost, mins } = ROOMS[type];
  return { ...site, funding: site.funding - cost, next: site.next + 1,
    rooms: [...site.rooms, { id: 'r' + site.next, type, depth, x, y, done: site.t + mins * MIN }] };
}

const get = (site, id) => site.rooms.find(r => r.id === id) ?? fail('missing');
export const minsLeft = (site, room) => Math.max(0, Math.ceil((room.done - site.t) / MIN));
export const rushCost = minutes => minutes > 0 ? Math.max(1, Math.ceil(minutes / 2)) : 0;

export function rush(site, roomId) {
  const room = get(site, roomId), cost = rushCost(minsLeft(site, room));
  if (!cost) fail('built');
  if (site.funding < cost) fail('funds');
  return { ...site, funding: site.funding - cost, rooms: site.rooms.map(r => r === room ? { ...r, done: site.t } : r) };
}

// Beds of finished or relocating rooms (a relocating room keeps its beds); pending hires already hold theirs.
export const beds = (site, rooms = site.rooms) => {
  const b = { staff: 0, dclass: 0 };
  for (const r of rooms) if (built(site, r) || r.moved) for (const k in ROOMS[r.type].beds) b[k] += ROOMS[r.type].beds[k];
  return b;
};
export const short = (site, rooms) => {
  const b = beds(site, rooms), n = k => site.staff.filter(s => s.kind === k).length;
  return b.staff < n('researcher') + n('security') || b.dclass < n('dclass');
};
export const occupied = (site, roomId) => site.held.some(h => h.room === roomId);
// guards of removed or relocated security posts stand down; researchers' at is an anomaly id, never a room id
export const unpost = (site, roomIds) => ({ ...site, staff: site.staff.map(s => s.kind === 'security' && roomIds.includes(s.at) ? { ...s, at: null } : s) });

export function whyNotRemove(site, roomId) {
  const room = get(site, roomId);
  if (ROOMS[room.type].fixed) return 'fixed';
  if (occupied(site, roomId)) return 'occupied';
  const rest = site.rooms.filter(r => r !== room);
  if (linked(rest, room.depth).size !== rest.filter(r => r.depth === room.depth).length) return 'link';
  return short(site, rest) ? 'beds' : null;
}

export function remove(site, roomId) {
  const why = whyNotRemove(site, roomId);
  if (why) fail(why);
  const room = get(site, roomId);
  return unpost({ ...site, funding: site.funding + refund(site, room), rooms: site.rooms.filter(r => r !== room) }, [roomId]);
}

export function dig(site) {
  if (site.dug['-2'] !== null) fail('dug');
  if (site.funding < DIG.cost) fail('funds');
  return { ...site, funding: site.funding - DIG.cost, dug: { ...site.dug, '-2': site.t + DIG.mins * MIN } };
}
export const digMinsLeft = site => site.dug['-2'] === null ? 0 : Math.max(0, Math.ceil((site.dug['-2'] - site.t) / MIN));
export function rushDig(site) {
  if (site.dug['-2'] === null) fail('level');
  const cost = rushCost(digMinsLeft(site));
  if (!cost) fail('built');
  if (site.funding < cost) fail('funds');
  return { ...site, funding: site.funding - cost, dug: { ...site.dug, '-2': site.t } };
}

// plain clock, no events: ops.js advance is the real one
export const advance = (site, ms) => ({ ...site, t: site.t + Math.max(0, ms) });

const int = n => Number.isSafeInteger(n);
const cnt = n => int(n) && n >= 0;
export const validSite = s => !!s && typeof s === 'object' && cnt(s.t) && int(s.funding) && int(s.next)
  && !!s.dug && typeof s.dug === 'object' && (s.dug['-2'] === null || cnt(s.dug['-2']))
  && Array.isArray(s.rooms) && new Set(s.rooms.map(r => r?.id)).size === s.rooms.length
  && s.rooms.every(r => !!r && /^r\d+$/.test(r.id) && +r.id.slice(1) < s.next && Object.hasOwn(ROOMS, r.type)
    && DEPTHS.includes(r.depth) && int(r.x) && int(r.y) && r.x >= 0 && r.y >= 0 && r.x + ROOMS[r.type].w <= GRID.w && r.y + ROOMS[r.type].h <= GRID.h && cnt(r.done) && (r.moved === undefined || r.moved === true));
