// Previsión desde el navegador del usuario: cada dispositivo consulta Open-Meteo con su propia IP
// (el límite gratuito es por IP; desde el servidor compartido de Render se agotaba: HTTP 429).
// Caché de 15 min por coordenadas redondeadas y reintentos con espera si el servicio pide calma.
import { api } from './api.js';
import { weatherUrls, normalizeWeather } from '../../shared/wxcore.js';
import { t, lang, locale } from './i18n.js';

const TTL = 15 * 60 * 1000;
let cfgPromise = null;
const config = () => (cfgPromise ||= api.get('/weather-config').catch((e) => { cfgPromise = null; throw e; }));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getJson(url, { retries = 2 } = {}) {
  for (let attempt = 0; ; attempt++) {
    let r;
    try { r = await fetch(url); } catch { if (attempt < retries) { await sleep(1000 * 2 ** attempt); continue; } throw new Error(t("Sin conexión con el servicio meteorológico. Revisa la conexión a internet.")); }
    if (r.ok) return r.json();
    if ((r.status === 429 || r.status >= 500) && attempt < retries) { await sleep(1500 * 3 ** attempt); continue; }
    if (r.status === 429) throw new Error(t("El servicio meteorológico está recibiendo demasiadas consultas. Espera un minuto y vuelve a intentarlo."));
    throw new Error(t("El servicio meteorológico no responde (error {0}). Inténtalo más tarde.", r.status));
  }
}

function cacheGet(key) {
  try { const c = JSON.parse(sessionStorage.getItem(key)); if (c && Date.now() - c.at < TTL) return c.data; } catch { /* sin caché */ }
  return null;
}
function cacheSet(key, data) { try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), data })); } catch { /* lleno */ } }

export async function fetchWeather(lat, lon) {
  const cfg = await config();
  if (lat == null) ({ lat, lon } = cfg.marina);
  lat = Math.round(Number(lat) * 100) / 100;
  lon = Math.round(Number(lon) * 100) / 100;
  const key = `wx:${lat},${lon}`;
  const hit = cacheGet(key);
  if (hit) return hit;
  let data;
  if (cfg.via_server) data = await api.get(`/weather?lat=${lat}&lon=${lon}`);
  else {
    const urls = weatherUrls(lat, lon);
    const [f, m] = await Promise.all([getJson(urls.forecast), getJson(urls.marine, { retries: 1 }).catch(() => null)]);
    data = normalizeWeather(f, m, cfg.thresholds, { lat, lon });
  }
  cacheSet(key, data);
  return data;
}

export async function searchPlaces(q) {
  q = q.trim();
  if (q.length < 2) return [];
  const key = `geo:${q.toLowerCase()}`;
  const hit = cacheGet(key);
  if (hit) return hit;
  const d = await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=${lang}&format=json`, { retries: 1 });
  const out = (d.results || []).map((r) => ({ name: r.name, region: [r.admin2, r.admin1, r.country].filter(Boolean).join(', '), lat: r.latitude, lon: r.longitude }));
  cacheSet(key, out);
  return out;
}

// Nombre de la zona (OpenStreetMap Nominatim: uso moderado, 1 petición por segundo como máximo)
let lastReverse = 0;
export async function placeName(lat, lon) {
  lat = Math.round(Number(lat) * 100) / 100;
  lon = Math.round(Number(lon) * 100) / 100;
  const key = `rev:${lat},${lon}`;
  const hit = cacheGet(key);
  if (hit) return hit;
  const wait = 1100 - (Date.now() - lastReverse);
  if (wait > 0) await sleep(wait);
  lastReverse = Date.now();
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&zoom=12&format=jsonv2&accept-language=${lang}`);
    if (!r.ok) return { name: null };
    const d = await r.json();
    const a = d.address || {};
    const out = { name: a.city || a.town || a.village || a.municipality || a.county || d.name || null, region: [a.state, a.country].filter(Boolean).join(', ') };
    cacheSet(key, out);
    return out;
  } catch { return { name: null }; }
}
