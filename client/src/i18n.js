// Idiomas de la app: español (por defecto) e inglés.
// Los textos se escriben en español en el código y se envuelven con t('…').
// En inglés, t() busca la traducción en i18n/en.js (si falta, se queda el español).
// Cambiar de idioma guarda la preferencia y vuelve a pintar la app sin recargar la página
// (App.jsx escucha useLang() y vuelve a montar las pantallas con el idioma nuevo).
import { useSyncExternalStore } from 'react';
import EN from './i18n/en.js';

const KEY = 'marina_lang';
const initial = () => {
  try {
    const q = new URLSearchParams(window.location.search).get('lang');
    if (q === 'es' || q === 'en') { localStorage.setItem(KEY, q); return q; }
    const saved = localStorage.getItem(KEY);
    if (saved === 'es' || saved === 'en') return saved;
  } catch { /* sin almacenamiento */ }
  return 'es'; // español por defecto, sea cual sea el idioma del navegador
};

export let lang = initial();
export let locale = lang === 'en' ? 'en-GB' : 'es-ES';
document.documentElement.lang = lang;

const subs = new Set();
export function setLang(l) {
  if (l === lang || (l !== 'es' && l !== 'en')) return;
  lang = l;
  locale = l === 'en' ? 'en-GB' : 'es-ES';
  document.documentElement.lang = l;
  try { localStorage.setItem(KEY, l); } catch { /* sin almacenamiento */ }
  subs.forEach((f) => f());
}
const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
export const useLang = () => useSyncExternalStore(subscribe, () => lang);

export function t(s, ...args) {
  let out = lang === 'en' ? (EN[s] ?? s) : s;
  if (args.length) out = out.replace(/\{(\d+)\}/g, (m, i) => (args[i] ?? ''));
  return out;
}

// Para tablas de etiquetas definidas fuera de los componentes: se guardan en español
// y se traducen al leerlas, así siguen el idioma vigente aunque se cambie sin recargar.
export function L(o) {
  return new Proxy(o, {
    get(target, k) {
      const v = target[k];
      if (typeof v === 'string') return t(v);
      if (v && typeof v === 'object') return L(v);
      return v;
    },
  });
}
