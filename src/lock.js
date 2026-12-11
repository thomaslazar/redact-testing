import { PREFIX } from './channel.js';
// One tab at a time: a held Web Lock, or (no Web Locks) a BroadcastChannel ping any open tab answers.
export function takeLock() {
  if (navigator.locks) return new Promise(ok => navigator.locks.request(PREFIX + 'game', { ifAvailable: true }, lock => { ok(!!lock); return lock ? new Promise(() => {}) : null; }).catch(() => ok(true)));
  if (typeof BroadcastChannel === 'undefined') return Promise.resolve(true);
  const bc = new BroadcastChannel(PREFIX + 'game');
  bc.onmessage = e => { if (e.data === 'ping') bc.postMessage('here'); };
  return new Promise(ok => {
    const timer = setTimeout(() => ok(true), 300);
    bc.addEventListener('message', e => { if (e.data === 'here') { clearTimeout(timer); ok(false); } });
    bc.postMessage('ping');
  });
}
