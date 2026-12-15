// Estado del mar y previsión (Open-Meteo: API de previsión + API marina).
// Uso gratuito solo no comercial; con OPEN_METEO_API_KEY (o el ajuste weather_api_key) se usan
// los servidores comerciales "customer-*". El servidor hace de proxy y cachea 15 min por zona.
import { getSetting } from './db.js';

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

// apto | precaucion | no_recomendable, con los motivos
export function assess({ wind, gust, wave, code }, t = thresholds()) {
  const reasons = [];
  let level = 0;
  const bump = (l, r) => { level = Math.max(level, l); reasons.push(r); };
  if (wind != null && wind >= t.wind_nogo) bump(2, `viento ${Math.round(wind)} kn`);
  else if (wind != null && wind >= t.wind_caution) bump(1, `viento ${Math.round(wind)} kn`);
  if (gust != null && gust >= t.gust_nogo) bump(2, `rachas ${Math.round(gust)} kn`);
  else if (gust != null && gust >= t.wind_nogo) bump(1, `rachas ${Math.round(gust)} kn`);
  if (wave != null && wave >= t.wave_nogo) bump(2, `olas ${wave.toFixed(1)} m`);
  else if (wave != null && wave >= t.wave_caution) bump(1, `olas ${wave.toFixed(1)} m`);
  if ([95, 96, 99].includes(code)) bump(2, 'tormenta');
  else if ([45, 48].includes(code)) bump(1, 'niebla');
  return { status: ['apto', 'precaucion', 'no_recomendable'][level], reasons };
}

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

  const { forecast, marine, key } = bases();
  const k = key ? `&apikey=${encodeURIComponent(key)}` : '';
  const common = `latitude=${lat}&longitude=${lon}&timezone=auto&forecast_days=7${k}`;
  const [f, m] = await Promise.all([
    getJson(`${forecast}?${common}&wind_speed_unit=kn` +
      '&current=temperature_2m,wind_speed_10m,wind_gusts_10m,wind_direction_10m,weather_code' +
      '&hourly=temperature_2m,wind_speed_10m,wind_gusts_10m,wind_direction_10m,weather_code,precipitation_probability' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,sunrise,sunset'),
    // La API marina devuelve error en puntos de tierra: no impide mostrar el viento
    getJson(`${marine}?${common}` +
      '&current=wave_height,wave_direction,wave_period,sea_surface_temperature' +
      '&hourly=wave_height,wave_direction,wave_period,sea_surface_temperature' +
      '&daily=wave_height_max,wave_direction_dominant,wave_period_max').catch(() => null),
  ]);

  const t = thresholds();
  const mh = m?.hourly || {};
  const midx = Object.fromEntries((mh.time || []).map((tm, i) => [tm, i]));
  const hourly = (f.hourly?.time || []).map((time, i) => {
    const j = midx[time];
    const h = {
      time,
      temp: f.hourly.temperature_2m[i], wind: f.hourly.wind_speed_10m[i], gust: f.hourly.wind_gusts_10m[i],
      wind_dir: f.hourly.wind_direction_10m[i], code: f.hourly.weather_code[i], rain: f.hourly.precipitation_probability?.[i],
      wave: j != null ? mh.wave_height?.[j] : null, wave_dir: j != null ? mh.wave_direction?.[j] : null,
      wave_period: j != null ? mh.wave_period?.[j] : null, sst: j != null ? mh.sea_surface_temperature?.[j] : null,
    };
    return { ...h, ...assess(h, t) };
  });
  const md = m?.daily || {};
  const daily = (f.daily?.time || []).map((date, i) => {
    const j = (md.time || []).indexOf(date);
    const d = {
      date, code: f.daily.weather_code[i], tmax: f.daily.temperature_2m_max[i], tmin: f.daily.temperature_2m_min[i],
      wind: f.daily.wind_speed_10m_max[i], gust: f.daily.wind_gusts_10m_max[i], wind_dir: f.daily.wind_direction_10m_dominant[i],
      sunrise: f.daily.sunrise?.[i], sunset: f.daily.sunset?.[i],
      wave: j >= 0 ? md.wave_height_max?.[j] : null, wave_dir: j >= 0 ? md.wave_direction_dominant?.[j] : null, wave_period: j >= 0 ? md.wave_period_max?.[j] : null,
    };
    // Para el día, se evalúa con las horas de navegación (10 a 19 h)
    const hours = hourly.filter((h) => h.time.startsWith(date) && +h.time.slice(11, 13) >= 10 && +h.time.slice(11, 13) <= 19);
    const worst = hours.reduce((a, h) => (['apto', 'precaucion', 'no_recomendable'].indexOf(h.status) > ['apto', 'precaucion', 'no_recomendable'].indexOf(a.status) ? h : a), { status: 'apto', reasons: [] });
    return { ...d, status: hours.length ? worst.status : assess(d, t).status, reasons: hours.length ? worst.reasons : assess(d, t).reasons };
  });
  const c = f.current || {};
  const mc = m?.current || {};
  const current = {
    time: c.time, temp: c.temperature_2m, wind: c.wind_speed_10m, gust: c.wind_gusts_10m, wind_dir: c.wind_direction_10m, code: c.weather_code,
    wave: mc.wave_height ?? null, wave_dir: mc.wave_direction ?? null, wave_period: mc.wave_period ?? null, sst: mc.sea_surface_temperature ?? null,
  };
  const data = {
    lat, lon, timezone: f.timezone, has_marine: !!m, commercial: !!key, thresholds: t,
    current: { ...current, ...assess(current, t) }, hourly, daily,
    source: 'Open-Meteo.com (CC BY 4.0)',
  };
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
