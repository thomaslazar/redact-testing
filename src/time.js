import { advance } from './site.js';

export const CAP_MS = 86_400_000;
export const elapsed = (last, now) => Math.min(CAP_MS, Math.max(0, now - last));
// pure: now is passed in; serves app start and the per-second tick
export function catchUp(doc, now) {
  const away = elapsed(doc.real, now);
  return { doc: { ...doc, site: advance(doc.site, away), real: Math.max(doc.real, now) }, away };
}
