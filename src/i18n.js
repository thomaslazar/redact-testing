import { PREFIX } from './channel.js';
const KEY = PREFIX + 'lang';
let T = {}, EN = {};
export let LANGS = {};

const getJSON = async p => { const r = await fetch(p); if (!r.ok) throw new Error(p); return r.json(); };

function pick(code) {
  if (code && Object.hasOwn(LANGS, code)) return code;
  try { const l = localStorage.getItem(KEY); if (Object.hasOwn(LANGS, l)) return l; } catch {}
  for (const n of navigator.languages || [navigator.language]) {
    const b = String(n).slice(0, 2).toLowerCase();
    if (Object.hasOwn(LANGS, b)) return b;
  }
  return 'en';
}

// Loads languages.json and the chosen language over English; returns the code in use.
export async function loadLang(code) {
  LANGS = await getJSON('lang/languages.json');
  const lang = pick(code);
  EN = await getJSON('lang/en.json');
  const scpEn = await getJSON('scp/lang/en.json');
  EN = { ...EN, ...scpEn };   // so t() falls back to English for SCP keys too
  let own = {}, scpOwn = {}, used = 'en';
  if (lang !== 'en') try { own = await getJSON(`lang/${lang}.json`); used = lang; scpOwn = await getJSON(`scp/lang/${lang}.json`); } catch {}   // falls back to English, per key
  T = { ...EN, ...own, ...scpOwn };
  document.documentElement.lang = used;
  return used;
}

export const t = (key, vars = {}) =>
  String(T[key] ?? EN[key] ?? key).replace(/\{(\w+)\}/g, (_, n) => vars[n] ?? `{${n}}`);
