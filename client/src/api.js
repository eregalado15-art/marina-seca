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
  const data = r.headers.get('content-type')?.includes('json') ? await r.json() : null;
  if (!r.ok) throw new Error(data?.error || `Error ${r.status}`);
  return data;
}

export const api = {
  get: (u) => req('GET', u),
  post: (u, b) => req('POST', u, b || {}),
  put: (u, b) => req('PUT', u, b || {}),
  del: (u) => req('DELETE', u),
};

export const eur = (n) =>
  (Number(n) || 0).toLocaleString('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 });
// El servidor guarda las marcas de tiempo en UTC ("YYYY-MM-DD HH:MM[:SS]"); las fechas sin hora son de calendario
const parse = (s) => (s.length <= 10 ? new Date(s + 'T00:00:00') : new Date(s.replace(' ', 'T') + (/[zZ+]/.test(s.slice(10)) ? '' : 'Z')));
export const fdate = (s) => (s ? parse(s).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
export const ftime = (s) => (s ? parse(s).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : '');
export const todayISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const fullName = (c) => [c?.first_name, c?.last_name].filter(Boolean).join(' ');
