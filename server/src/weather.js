// Estado del mar y previsión (Open-Meteo: API de previsión + API marina).
// Uso gratuito solo no comercial; con OPEN_METEO_API_KEY (o el ajuste weather_api_key) se usan
// los servidores comerciales "customer-*". El servidor hace de proxy y cachea 15 min por zona.
import { getSetting } from './db.js';
import { assess, weatherUrls, normalizeWeather } from '../../shared/wxcore.js';

const cache = new Map();
export const clearWeatherCache = () => cache.clear();
const TTL = 15 * 60 * 1000;

function bases() {
  const key = process.env.OPEN_METEO_API_KEY || getSetting('weather_api_key') || '';
  const forecast = process.env.WEATHER_FORECAST_URL || (key ? 'https://customer-api.open-meteo.com/v1/forecast' : 'https://api.open-meteo.com/v1/forecast');
  const marine = process.env.WEATHER_MARINE_URL || (key ? 'https://customer-marine-api.open-meteo.com/v1/marine' : 'https://marine-api.open-meteo.com/v1/marine');
  return { forecast, marine, key };
}

export function thresholds() {
  const n = (k, d) => Number(getSetting(k) ?? d) || d;
  return {
    wind_caution: n('wx_wind_caution_kn', 12),
    wind_nogo: n('wx_wind_nogo_kn', 20),
    gust_nogo: n('wx_gust_nogo_kn', 25),
    wave_caution: n('wx_wave_caution_m', 0.8),
    wave_nogo: n('wx_wave_nogo_m', 1.5),
  };
}

export { assess };

async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`Servicio meteorológico: HTTP ${r.status}`);
  return r.json();
}

export async function getWeather(lat, lon) {
  lat = Math.round(Number(lat) * 100) / 100;
  lon = Math.round(Number(lon) * 100) / 100;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new Error('Coordenadas no válidas');
  const ck = `${lat},${lon}`;
  const hit = cache.get(ck);
  if (hit && Date.now() - hit.at < TTL) return hit.data;

  const urls = weatherUrls(lat, lon, bases());
  const [f, m] = await Promise.all([
    getJson(urls.forecast),
    getJson(urls.marine).catch(() => null), // la API marina falla en puntos de tierra: no impide mostrar el viento
  ]);
  const data = normalizeWeather(f, m, thresholds(), { lat, lon, commercial: !!bases().key });
  cache.set(ck, { at: Date.now(), data });
  if (cache.size > 200) cache.delete(cache.keys().next().value);
  return data;
}

// ---------- Búsqueda de lugares y nombre de la zona ----------
const geoCache = new Map();
async function cached(key, fn) {
  const hit = geoCache.get(key);
  if (hit && Date.now() - hit.at < 24 * 3600e3) return hit.data;
  const data = await fn();
  geoCache.set(key, { at: Date.now(), data });
  if (geoCache.size > 500) geoCache.delete(geoCache.keys().next().value);
  return data;
}

// Buscador de lugares (Open-Meteo Geocoding)
export function searchPlaces(q) {
  q = String(q || '').trim().slice(0, 80);
  if (q.length < 2) return Promise.resolve([]);
  const base = process.env.GEOCODING_URL || 'https://geocoding-api.open-meteo.com/v1/search';
  return cached('s:' + q.toLowerCase(), async () => {
    const d = await getJson(`${base}?name=${encodeURIComponent(q)}&count=8&language=es&format=json`);
    return (d.results || []).map((r) => ({ name: r.name, region: [r.admin2, r.admin1, r.country].filter(Boolean).join(', '), lat: r.latitude, lon: r.longitude }));
  });
}

// Nombre de la zona para unas coordenadas (OpenStreetMap Nominatim, con caché y poco volumen)
export function placeName(lat, lon) {
  lat = Math.round(Number(lat) * 100) / 100;
  lon = Math.round(Number(lon) * 100) / 100;
  const base = process.env.REVERSE_GEOCODING_URL || 'https://nominatim.openstreetmap.org/reverse';
  return cached(`r:${lat},${lon}`, async () => {
    const r = await fetch(`${base}?lat=${lat}&lon=${lon}&zoom=12&format=jsonv2&accept-language=es`, {
      headers: { 'User-Agent': 'marina-seca-gestion/1.0' }, signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) return { name: null };
    const d = await r.json();
    const a = d.address || {};
    return { name: a.city || a.town || a.village || a.municipality || a.county || d.name || null, region: [a.state, a.country].filter(Boolean).join(', ') };
  }).catch(() => ({ name: null }));
}
