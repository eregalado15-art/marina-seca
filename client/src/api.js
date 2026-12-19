import { t, lang, locale } from './i18n.js';
// Cliente HTTP mínimo para la API (cookies de sesión)
async function req(method, url, body) {
  const r = await fetch('/api' + url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  if (r.status === 401 && !url.startsWith('/auth/login')) {
    window.dispatchEvent(new Event('auth:logout'));
  }
  let data = r.headers.get('content-type')?.includes('json') ? await r.json() : null;
  if (lang === 'en' && data) data = trData(data);
  if (!r.ok) throw new Error(data?.error ? trServer(data.error) : t("Error {0}", r.status));
  return data;
}

// En inglés, traduce las etiquetas fijas que manda el servidor (tipos de documento, avisos), no los datos de los clientes
const SERVER_LABEL = /^(Permiso de navegación|Seguro de la embarcación|Certificado de navegabilidad|Fotos del estado \/ daños|Otro documento de la embarcación|DNI \/ NIE del propietario|Licencia \/ titulación de navegación del propietario|Contrato firmado|Domiciliación SEPA firmada|Otro documento del cliente|DNI \/ NIE del autorizado|Licencia \/ titulación de navegación del autorizado|Autorización firmada por el titular)( caducado| \(.*\))?$/;
const SERVER_PHRASES = [
  [/^Atención: /, 'Warning: '], [/el titular tiene ([\d.,]+) € vencidos sin pagar/g, 'the owner has €$1 overdue'],
  [/ está sin la autorización firmada/g, ' has no signed authorisation'], [/ está con la autorización caducada/g, ' has an expired authorisation'],
  [/ está con una autorización que aún no ha empezado/g, ' has an authorisation that has not started yet'], [/ está con la autorización revocada/g, ' has a revoked authorisation'],
  [/\ba (.+?) le falta documentación: /g, '$1 is missing documents: '], [/ no está autorizado para esta embarcación/g, ' is not authorised for this boat'],
  [/ caducado/g, ' expired'], [/ y /g, ' and '],
];
const trPhrase = (s) => SERVER_PHRASES.reduce((acc, [re, rep]) => acc.replace(re, rep), s);
export const trServer = (s) => {
  if (lang !== 'en' || typeof s !== 'string') return s;
  if (s.startsWith('Atención: ')) return trPhrase(s.replace(/(Permiso de navegación|Seguro de la embarcación|DNI \/ NIE del autorizado|Licencia \/ titulación de navegación del autorizado|Autorización firmada por el titular)/g, (m) => t(m)));
  const m = s.match(/^El día debe estar entre hoy y los próximos (\d+) días$/);
  if (m) return `The day must be between today and the next ${m[1]} days`;
  const lk = s.match(/^Acceso bloqueado por demasiados intentos fallidos\. Vuelve a intentarlo dentro de (\d+) min/);
  if (lk) return `Access locked after too many failed attempts. Try again in ${lk[1]} min or reset your password.`;
  const at = s.match(/^Email o contraseña incorrectos\. Te quedan (\d+) intentos/);
  if (at) return `Wrong email or password. You have ${at[1]} attempts left before a temporary lock.`;
  return t(s);
};
function trData(v) {
  if (typeof v === 'string') { if (v.startsWith('Atención: ')) return trServer(v); const m = v.match(SERVER_LABEL); return m ? t(m[1]) + (m[2] === ' caducado' ? ' expired' : m[2] || '') : v; }
  if (Array.isArray(v)) return v.map(trData);
  if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = trData(v[k]); return o; }
  return v;
}

export const api = {
  get: (u) => req('GET', u),
  post: (u, b) => req('POST', u, b || {}),
  put: (u, b) => req('PUT', u, b || {}),
  del: (u) => req('DELETE', u),
};

export const eur = (n) =>
  (Number(n) || 0).toLocaleString(locale, { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 });
// El servidor guarda las marcas de tiempo en UTC ("YYYY-MM-DD HH:MM[:SS]"); las fechas sin hora son de calendario
const parse = (s) => (s.length <= 10 ? new Date(s + 'T00:00:00') : new Date(s.replace(' ', 'T') + (/[zZ+]/.test(s.slice(10)) ? '' : 'Z')));
// Español: 17/12/2026 · Inglés: 17 Dec 2026
export const fdate = (s) => (s ? parse(s).toLocaleDateString(locale, lang === 'es' ? { day: '2-digit', month: '2-digit', year: 'numeric' } : { day: '2-digit', month: 'short', year: 'numeric' }) : '');
// Con día de la semana: «sáb 19/12/2026» · «Sat 19 Dec 2026»
export const fday = (s) => (s ? `${parse(s).toLocaleDateString(locale, { weekday: 'short' }).replace('.', '')} ${fdate(s)}` : '');
export const ftime = (s) => (s ? parse(s).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '');

// Datos públicos de la marina (portada, horario, modo demo). Se piden una vez por visita.
let pubInfo = null;
export const publicInfo = (fresh) => { if (fresh || !pubInfo) pubInfo = req('GET', '/public/info').catch((e) => { pubInfo = null; throw e; }); return pubInfo; };
export const todayISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const fullName = (c) => [c?.first_name, c?.last_name].filter(Boolean).join(' ');
