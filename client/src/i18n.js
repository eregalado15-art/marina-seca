// Idiomas de la app: español (por defecto) e inglés.
// Los textos se escriben en español en el código y se envuelven con t('…').
// En inglés, t() busca la traducción en i18n/en.js (si falta, se queda el español).
// Cambiar de idioma guarda la preferencia y recarga la página.
import EN from './i18n/en.js';

const KEY = 'marina_lang';
const initial = () => {
  try {
    const q = new URLSearchParams(window.location.search).get('lang');
    if (q === 'es' || q === 'en') { localStorage.setItem(KEY, q); return q; }
    const saved = localStorage.getItem(KEY);
    if (saved === 'es' || saved === 'en') return saved;
  } catch { /* sin almacenamiento */ }
  return (navigator.language || 'es').toLowerCase().startsWith('en') ? 'en' : 'es';
};

export const lang = initial();
export const locale = lang === 'en' ? 'en-GB' : 'es-ES';
document.documentElement.lang = lang;

export function setLang(l) {
  if (l === lang) return;
  try { localStorage.setItem(KEY, l); } catch { /* sin almacenamiento */ }
  window.location.reload();
}

export function t(s, ...args) {
  let out = lang === 'en' ? (EN[s] ?? s) : s;
  if (args.length) out = out.replace(/\{(\d+)\}/g, (m, i) => (args[i] ?? ''));
  return out;
}
