// Lógica común (servidor y navegador) del estado del mar: evaluación apto/precaución
// y normalización de las respuestas de Open-Meteo (previsión + marina).
const LEVELS = ['apto', 'precaucion', 'no_recomendable'];

export function assess({ wind, gust, wave, code }, t) {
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
  return { status: LEVELS[level], reasons };
}

// Construye las URLs de Open-Meteo (base gratuita o comercial)
export function weatherUrls(lat, lon, { forecast, marine, key } = {}) {
  const k = key ? `&apikey=${encodeURIComponent(key)}` : '';
  const common = `latitude=${lat}&longitude=${lon}&timezone=auto&forecast_days=7${k}`;
  return {
    forecast: `${forecast || 'https://api.open-meteo.com/v1/forecast'}?${common}&wind_speed_unit=kn` +
      '&current=temperature_2m,wind_speed_10m,wind_gusts_10m,wind_direction_10m,weather_code' +
      '&hourly=temperature_2m,wind_speed_10m,wind_gusts_10m,wind_direction_10m,weather_code,precipitation_probability' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,sunrise,sunset',
    marine: `${marine || 'https://marine-api.open-meteo.com/v1/marine'}?${common}` +
      '&current=wave_height,wave_direction,wave_period,sea_surface_temperature' +
      '&hourly=wave_height,wave_direction,wave_period,sea_surface_temperature' +
      '&daily=wave_height_max,wave_direction_dominant,wave_period_max',
  };
}

// f = respuesta de previsión, m = respuesta marina (o null si el punto es tierra)
export function normalizeWeather(f, m, t, extra = {}) {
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
    // El día se evalúa con las horas de navegación (10 a 19 h)
    const hours = hourly.filter((h) => h.time.startsWith(date) && +h.time.slice(11, 13) >= 10 && +h.time.slice(11, 13) <= 19);
    const worst = hours.reduce((a, h) => (LEVELS.indexOf(h.status) > LEVELS.indexOf(a.status) ? h : a), { status: 'apto', reasons: [] });
    const r = hours.length ? worst : assess(d, t);
    return { ...d, status: r.status, reasons: r.reasons };
  });
  const c = f.current || {};
  const mc = m?.current || {};
  const current = {
    time: c.time, temp: c.temperature_2m, wind: c.wind_speed_10m, gust: c.wind_gusts_10m, wind_dir: c.wind_direction_10m, code: c.weather_code,
    wave: mc.wave_height ?? null, wave_dir: mc.wave_direction ?? null, wave_period: mc.wave_period ?? null, sst: mc.sea_surface_temperature ?? null,
  };
  return { timezone: f.timezone, has_marine: !!m, thresholds: t, current: { ...current, ...assess(current, t) }, hourly, daily, source: 'Open-Meteo.com (CC BY 4.0)', ...extra };
}
