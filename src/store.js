// Save stores (strings in, strings out) + load/commit with a .prev backup copy.
import { migrate, CURRENT } from './save.js';
import { PREFIX } from './channel.js';

export class MemoryStore {
  m = new Map();
  async load(k) { return this.m.get(k) ?? null; }
  async save(k, t) { this.m.set(k, t); }
  async list() { return [...this.m.keys()]; }
  async delete(k) { this.m.delete(k); }
}

const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export class IdbStore {
  constructor(db) { this.db = db; }
  static open(idb) {
    return new Promise((ok, no) => {
      const r = idb.open(PREFIX + 'saves', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('saves');
      r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(new IdbStore(r.result)); };
      r.onerror = r.onblocked = () => no(r.error || new Error('blocked'));
    });
  }
  tx(mode, f) {
    return new Promise((ok, no) => {
      const t = this.db.transaction('saves', mode), o = t.objectStore('saves');
      let v;
      const r = f(o);
      if (r) r.onsuccess = () => { v = r.result; };
      t.oncomplete = () => ok(v);
      t.onerror = t.onabort = () => no(t.error || new Error('abort'));
    });
  }
  async load(k) { return (await this.tx('readonly', o => o.get(k))) ?? null; }
  async save(k, t) { await this.tx('readwrite', o => o.put(t, k)); }
  async list() { return this.tx('readonly', o => o.getAllKeys()); }
  async delete(k) { await this.tx('readwrite', o => o.delete(k)); }
}

export const openStore = async (idb = globalThis.indexedDB) => {
  try { return { store: await IdbStore.open(idb), ok: true }; }
  catch { return { store: new MemoryStore(), ok: false }; }
};

// null: nothing stored; 'bad': stored but unreadable; throws on newer or load errors.
const read = async (store, key) => {
  const raw = await store.load(key);
  if (raw == null) return null;
  try { return migrate(JSON.parse(raw)); } catch (e) { if (e.message === 'newer') throw e; return 'bad'; }
};

export const loadSave = async (store, slot = 'main') => {
  const r = { doc: null, from: null, newer: false, broken: false, error: false };
  for (const [key, from] of [[slot, 'main'], [slot + '.prev', 'prev']]) {
    try {
      const doc = await read(store, key);
      if (doc === 'bad') r.broken = true;
      else if (doc) return { ...r, doc, from, broken: false };
    } catch (e) { return e.message === 'newer' ? { ...r, newer: true } : { ...r, error: true }; }
  }
  return r;
};

export const commit = async (store, doc, slot = 'main') => {
  const raw = await store.load(slot);
  if (raw != null) {
    let v; try { v = JSON.parse(raw)?.v; } catch {}
    if (v > CURRENT) throw new Error('newer');
    let ok = true; try { migrate(JSON.parse(raw)); } catch { ok = false; }
    await store.save(slot + (ok ? '.prev' : '.bad'), raw); // never replace a good prev with a corrupt main
  }
  await store.save(slot, JSON.stringify({ ...doc, saved: new Date().toISOString() }));
};

export const wipe = async (store, slot = 'main') => { await store.delete(slot); await store.delete(slot + '.prev'); await store.delete(slot + '.bad'); };
