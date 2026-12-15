import { advance } from './ops.js';

export const CAP_MS = 86_400_000;
export const elapsed = (last, now) => Math.min(CAP_MS, Math.max(0, now - last));
// a backwards clock applies nothing and resets real to now, so time resumes from the corrected clock
// pure: now is passed in; serves app start and the per-second tick. dropped: real time beyond the cap, not applied
export function catchUp(doc, now) {
  const away = elapsed(doc.real, now);
  return { doc: { ...doc, site: advance(doc.site, away, doc.seed), real: now }, away, dropped: Math.max(0, now - doc.real - CAP_MS) };
}
