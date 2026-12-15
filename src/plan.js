// Plan rules: a draft layout edited freely, then confirmed as one change. Pure: never mutates a site or plan.
// Plan rooms keep their site id (r<n>) or get a draft id (n<k>); the link rule and funding are checked only on confirm.
import { GRID, DEPTHS, ROOMS } from './data/site.js';
import { ZONES, tiles, covers, linked, open, built, refund, short, occupied, unpost } from './site.js';

const MIN = 60000;
const fail = reason => { throw new Error(reason) };
const moved = (a, b) => a.depth !== b.depth || a.x !== b.x || a.y !== b.y;
const find = (plan, id) => plan.rooms.find(r => r.id === id) ?? fail('missing');

export const startPlan = site => ({ rooms: site.rooms.map(({ id, type, depth, x, y }) => ({ id, type, depth, x, y })), next: 1 });

export function whyNotPut(site, plan, type, depth, x, y, ignoreId = null) {
  const def = ROOMS[type];
  if (def.fixed) return 'fixed';
  if (!DEPTHS.includes(depth) || !open(site, depth)) return 'level';
  if (!ZONES[def.zone](depth)) return 'zone';
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x + def.w > GRID.w || y + def.h > GRID.h) return 'bounds';
  const spots = tiles({ type, x, y });
  if (plan.rooms.some(r => r.id !== ignoreId && r.depth === depth && spots.some(([tx, ty]) => covers(r, tx, ty)))) return 'taken';
  return null;
}

export function planAdd(site, plan, type, depth, x, y) {
  const why = whyNotPut(site, plan, type, depth, x, y);
  if (why) fail(why);
  return { rooms: [...plan.rooms, { id: 'n' + plan.next, type, depth, x, y }], next: plan.next + 1 };
}

export function planMove(site, plan, id, depth, x, y) {
  const room = find(plan, id);
  if (ROOMS[room.type].fixed) fail('fixed');
  if (occupied(site, id)) fail('occupied');
  const why = whyNotPut(site, plan, room.type, depth, x, y, id);
  if (why) fail(why);
  return { ...plan, rooms: plan.rooms.map(r => r === room ? { ...r, depth, x, y } : r) };
}

export function planRemove(site, plan, id) {
  const room = find(plan, id);
  if (ROOMS[room.type].fixed) fail('fixed');
  if (occupied(site, id)) fail('occupied');
  return { ...plan, rooms: plan.rooms.filter(r => r !== room) };
}

// Prices follow the site as it is now, so a room that finishes building while the draft is open gains a fee.
export function summary(site, plan) {
  const old = new Map(site.rooms.map(r => [r.id, r])), kept = new Map(plan.rooms.map(r => [r.id, r]));
  let cost = 0, fees = 0, refunds = 0;
  for (const r of plan.rooms) {
    const o = old.get(r.id), c = ROOMS[r.type].cost;
    if (!o) cost += c;
    else if (moved(o, r) && built(site, o)) fees += Math.ceil(c / 4);
  }
  for (const o of site.rooms) if (!kept.has(o.id)) refunds += refund(site, o);
  const net = cost + fees - refunds, links = new Map(DEPTHS.map(d => [d, linked(plan.rooms, d)])), bad = {};
  for (const r of plan.rooms) {
    if (ROOMS[r.type].fixed) continue;   // fixed rooms never move; the -2 elevator stands before the level is dug
    const why = !open(site, r.depth) ? 'level' : !ZONES[ROOMS[r.type].zone](r.depth) ? 'zone' : !links.get(r.depth)?.has(r) ? 'link' : null;
    if (why) bad[r.id] = why;
  }
  const same = plan.rooms.length === site.rooms.length && plan.rooms.every(r => old.has(r.id) && !moved(old.get(r.id), r));
  const reasons = Object.values(bad);
  // held cells stay put; beds count only site rooms the draft keeps, never new draft rooms
  const occ = site.held.some(h => !kept.has(h.room) || moved(old.get(h.room), kept.get(h.room)));
  const lack = short(site, site.rooms.filter(o => kept.has(o.id)));
  const why = same ? 'same' : ['level', 'zone', 'link'].find(w => reasons.includes(w)) ?? (occ ? 'occupied' : lack ? 'beds' : site.funding < net ? 'funds' : null);
  return { cost, fees, refunds, net, bad, why };
}

export function applyPlan(site, plan) {
  const { net, why } = summary(site, plan);
  if (why) fail(why);
  const old = new Map(site.rooms.map(r => [r.id, r]));
  let next = site.next;
  const rooms = plan.rooms.map(r => {
    const o = old.get(r.id), { mins } = ROOMS[r.type];
    if (!o) return { ...r, id: 'r' + next++, done: site.t + mins * MIN };
    if (!moved(o, r)) return o;
    if (!built(site, o)) return { ...o, depth: r.depth, x: r.x, y: r.y };
    return { ...o, depth: r.depth, x: r.x, y: r.y, done: site.t + Math.ceil(mins / 4) * MIN, moved: true };
  });
  const gone = site.rooms.filter(o => !rooms.some(r => r.id === o.id && !moved(o, r))).map(o => o.id);
  return unpost({ ...site, funding: site.funding - net, next, rooms }, gone);
}

// Trust boundary for imported saves: never throws, returns false on junk.
export const validPlan = (site, plan) => {
  const o = x => !!x && typeof x === 'object' && !Array.isArray(x);
  if (!o(plan) || !Number.isInteger(plan.next) || plan.next < 1 || !Array.isArray(plan.rooms)) return false;
  const ids = new Set(), old = new Map(site.rooms.map(r => [r.id, r]));
  for (const r of plan.rooms) {
    if (!o(r) || typeof r.id !== 'string' || ids.has(r.id) || !Object.hasOwn(ROOMS, r.type) || !DEPTHS.includes(r.depth)) return false;
    ids.add(r.id);
    if (ROOMS[r.type].fixed && !old.has(r.id)) return false;
    const { w, h } = ROOMS[r.type], k = /^n([1-9]\d*)$/.exec(r.id);
    if (!(old.has(r.id) ? old.get(r.id).type === r.type : k && +k[1] < plan.next)) return false;
    if (Object.keys(r).sort().join() !== 'depth,id,type,x,y') return false;
    if (![r.x, r.y].every(Number.isInteger) || r.x < 0 || r.y < 0 || r.x + w > GRID.w || r.y + h > GRID.h) return false;
  }
  for (const f of site.rooms) if (ROOMS[f.type].fixed && !plan.rooms.some(r => r.id === f.id && r.type === f.type && !moved(f, r))) return false;
  return plan.rooms.every((a, i) => plan.rooms.slice(i + 1).every(b => a.depth !== b.depth || !tiles(a).some(([x, y]) => covers(b, x, y))));
};
