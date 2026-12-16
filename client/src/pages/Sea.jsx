import { useEffect, useState, useCallback } from 'react';
import { fetchWeather, searchPlaces, placeName } from '../wxclient.js';
import { ErrorBox, Loading, BarChart, Info } from '../ui.jsx';
import { WX_STATUS, WxBadge, wxIcon, wxText, wxReasons, dirName, Arrow, beaufort } from '../weather.jsx';
import { t, locale } from '../i18n.js';

const DAY = (d) => new Date(d + 'T12:00:00').toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });

const FAV_KEY = 'mar_zonas_favoritas';
const loadFavs = () => { try { return JSON.parse(localStorage.getItem(FAV_KEY)) || []; } catch { return []; } };

export default function Sea() {
  const [place, setPlace] = useState(null); // { lat, lon, name, region, source: gps | marina | search }
  const [wx, setWx] = useState(null);
  const [err, setErr] = useState('');
  const [locating, setLocating] = useState(false);
  const [gpsDenied, setGpsDenied] = useState(false);

  const show = useCallback(async (p) => {
    setErr(''); setWx(null); setPlace(p);
    try {
      const data = await fetchWeather(p.lat, p.lon);
      setWx(data);
      if (!p.name) {
        const n = await placeName(data.lat, data.lon);
        if (n?.name) setPlace((cur) => (cur === p ? { ...p, lat: data.lat, lon: data.lon, name: n.name, region: n.region } : cur));
      }
    } catch (e) { setErr(e.message); }
  }, []);

  const marina = useCallback(() => show({ source: 'marina', name: t("Marina") }), [show]);
  // Primero, siempre, la ubicación del dispositivo
  const locate = useCallback(() => {
    if (!navigator.geolocation) { setGpsDenied(true); marina(); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (g) => { setLocating(false); setGpsDenied(false); show({ lat: g.coords.latitude, lon: g.coords.longitude, source: 'gps' }); },
      () => { setLocating(false); setGpsDenied(true); marina(); },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }, [show, marina]);
  useEffect(() => { locate(); }, [locate]);

  const bar = <LocationBar place={place} locating={locating} gpsDenied={gpsDenied} onGps={locate} onMarina={marina} onPick={(p) => show({ ...p, source: 'search' })} />;
  if (err) return <>{bar}<ErrorBox error={err} /><button className="btn" onClick={() => show(place || { source: 'marina', name: t("Marina") })}>{t("Reintentar")}</button></>;
  if (!wx) return <>{bar}<Loading /></>;

  const c = wx.current;
  const nowIdx = Math.max(0, wx.hourly.findIndex((h) => h.time >= (c.time || '').slice(0, 13)));
  const next = wx.hourly.slice(nowIdx, nowIdx + 24);
  const chartData = next.filter((_, i) => i % 2 === 0).map((h) => ({ label: h.time.slice(11, 13) + 'h', wind: Math.round(h.wind), gust: Math.round(h.gust), wave: h.wave != null ? Math.round(h.wave * 10) / 10 : 0 }));
  const st = WX_STATUS[c.status];

  return (
    <>
      {bar}
      <div className={`wx-hero ${st.cls}`}>
        <div className="wx-hero-icon">{wxIcon(c.code)}</div>
        <div style={{ flex: 1 }}>
          <div className="wx-hero-status">{st.icon} {st.label} <Info k="mar.now" /></div>
          <div className="muted">{wxText(c.code)} · {Math.round(c.temp)} °C{c.reasons.length ? ` · ${wxReasons(c.reasons)}` : ''}</div>
        </div>
      </div>

      <div className="stats">
        <div className="stat"><span className="stat-label">{t("Viento")} <Info k="mar.windNow" /></span><strong>{Math.round(c.wind)} kn <Arrow deg={c.wind_dir} /></strong><span className="stat-sub">{dirName(c.wind_dir)} {t("· fuerza")} {beaufort(c.wind)} {t("Beaufort")}</span></div>
        <div className="stat"><span className="stat-label">{t("Rachas")} <Info k="mar.gustNow" /></span><strong>{Math.round(c.gust)} kn</strong><span className="stat-sub">{Math.round(c.gust * 1.852)} km/h</span></div>
        <div className="stat"><span className="stat-label">{t("Olas")} <Info k="mar.waveNow" /></span><strong>{c.wave != null ? `${c.wave.toFixed(1)} m` : '—'} {c.wave != null && <Arrow deg={c.wave_dir} />}</strong><span className="stat-sub">{c.wave_period ? t("periodo {0} s · de {1}", c.wave_period.toFixed(0), dirName(c.wave_dir)) : wx.has_marine ? '' : t("Sin datos marinos en este punto")}</span></div>
        <div className="stat"><span className="stat-label">{t("Temperatura del agua")} <Info k="mar.sst" /></span><strong>{c.sst != null ? `${c.sst.toFixed(1)} °C` : '—'}</strong><span className="stat-sub">{t("Aire")} {Math.round(c.temp)} °C</span></div>
      </div>

      <div className="grid-2">
        <div className="card"><h3>{t("Viento y rachas, próximas 24 h (nudos)")} <Info k="mar.wind" /></h3>
          <BarChart data={chartData} series={[{ key: 'wind', label: t("Viento"), color: 'var(--series-1)' }, { key: 'gust', label: t("Rachas"), color: 'var(--series-2)' }]} format={(v) => `${v} kn`} height={170} />
        </div>
        <div className="card"><h3>{t("Altura de ola, próximas 24 h (metros)")} <Info k="mar.waves" /></h3>
          {wx.has_marine ? <BarChart data={chartData} series={[{ key: 'wave', label: t("Ola"), color: 'var(--series-3)' }]} format={(v) => `${v} m`} height={170} /> : <p className="muted">{t("La previsión marina no está disponible para esta ubicación (posiblemente es tierra adentro).")}</p>}
        </div>
      </div>

      <div className="card">
        <h3>{t("Hora a hora")} <Info k="mar.hourly" /></h3>
        <div className="table-wrap" style={{ border: 0 }}>
          <table>
            <thead><tr><th>{t("Hora")}</th><th /><th className="num">{t("Viento")}</th><th className="num">{t("Rachas")}</th><th className="num">{t("Olas")}</th><th className="num desktop-only">{t("Lluvia")}</th><th>{t("Estado")}</th></tr></thead>
            <tbody>
              {next.map((h) => (
                <tr key={h.time}>
                  <td>{h.time.slice(11, 16)}</td>
                  <td title={wxText(h.code)}>{wxIcon(h.code)}</td>
                  <td className="num">{Math.round(h.wind)} kn <Arrow deg={h.wind_dir} /></td>
                  <td className="num">{Math.round(h.gust)}</td>
                  <td className="num">{h.wave != null ? `${h.wave.toFixed(1)} m` : '—'}</td>
                  <td className="num desktop-only">{h.rain != null ? `${h.rain}%` : '—'}</td>
                  <td><WxBadge status={h.status} short /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h3>{t("Próximos 7 días (de 10 a 19 h)")} <Info k="mar.week" /></h3>
        <div className="list">
          {wx.daily.map((d) => (
            <div key={d.date} className="wx-day">
              <span className="wx-day-date">{DAY(d.date)}</span>
              <span className="wx-big">{wxIcon(d.code)}</span>
              <span className="main">
                <b>{Math.round(d.tmin)}–{Math.round(d.tmax)} {t("°C · viento máx.")} {Math.round(d.wind)} kn {dirName(d.wind_dir)}</b>
                <small>{t("Rachas")} {Math.round(d.gust)} kn{d.wave != null && t(" · olas hasta {0} m", d.wave.toFixed(1))}{d.sunset && t(" · puesta de sol {0}", d.sunset.slice(11, 16))}</small>
                {d.reasons.length > 0 && <small>{wxReasons(d.reasons)}</small>}
              </span>
              <WxBadge status={d.status} short />
            </div>
          ))}
        </div>
      </div>
      <p className="muted" style={{ fontSize: '.8rem' }}>
        {t("Umbrales: precaución con viento ≥")} {wx.thresholds.wind_caution} {t("kn u olas ≥")} {wx.thresholds.wave_caution} {t("m; no recomendable con viento ≥")} {wx.thresholds.wind_nogo} {t("kn, rachas ≥")} {wx.thresholds.gust_nogo} {t("kn, olas ≥")} {wx.thresholds.wave_nogo} {t("m o tormenta. Configurables en Ajustes. Previsión orientativa: consulta siempre los avisos oficiales de AEMET y de Capitanía. Datos:")} <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo.com</a> {t("(CC BY 4.0).")}
      </p>
    </>
  );
}

// Barra de ubicación: mi GPS, la marina, buscar otra zona y zonas favoritas (guardadas en este dispositivo)
function LocationBar({ place, locating, gpsDenied, onGps, onMarina, onPick }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [favs, setFavs] = useState(loadFavs);
  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return; }
    const timer = setTimeout(() => searchPlaces(q).then(setResults).catch(() => setResults([])), 300);
    return () => clearTimeout(timer);
  }, [q]);
  const saveFavs = (f) => { setFavs(f); localStorage.setItem(FAV_KEY, JSON.stringify(f)); };
  const isFav = place?.lat != null && favs.some((f) => Math.abs(f.lat - place.lat) < 0.01 && Math.abs(f.lon - place.lon) < 0.01);
  const label = locating ? t("Buscando tu ubicación…")
    : !place ? '' : place.source === 'gps' ? t("Tu zona{0}", place.name ? ': ' + place.name : '')
    : place.source === 'marina' ? t("Marina") : place.name;
  return (
    <>
      <div className="page-head">
        <h1>{t("Estado del mar")}</h1>
      </div>
      <div className="loc-bar card">
        <div className="loc-now"><Info k="mar.location" />
          <span className="loc-icon">{place?.source === 'gps' ? '📍' : place?.source === 'marina' ? '⚓' : '🧭'}</span>
          <span>
            <b>{label}</b>
            <small className="muted">{place?.region || ''}{place?.lat != null ? ` (${Number(place.lat).toFixed(2)}, ${Number(place.lon).toFixed(2)})` : ''}{gpsDenied && place?.source === 'marina' ? t(" · el GPS no está permitido en este navegador") : ''}</small>
          </span>
          {place?.lat != null && place.source !== 'marina' && (
            <button className="icon-btn" title={isFav ? t("Quitar de favoritas") : t("Guardar zona")} onClick={() => saveFavs(isFav ? favs.filter((f) => !(Math.abs(f.lat - place.lat) < 0.01 && Math.abs(f.lon - place.lon) < 0.01)) : [...favs, { name: place.name || `${Number(place.lat).toFixed(2)}, ${Number(place.lon).toFixed(2)}`, region: place.region, lat: place.lat, lon: place.lon }])}>{isFav ? '★' : '☆'}</button>
          )}
        </div>
        <div className="loc-actions">
          {place?.source !== 'gps' && <button className="btn small primary" onClick={onGps}>{t("📍 Volver a mi ubicación")}</button>}
          {place?.source !== 'marina' && <button className="btn small" onClick={onMarina}>{t("⚓ Marina")}</button>}
          <div className="picker" style={{ flex: 1, minWidth: 200 }}>
            <input type="search" placeholder={t("Ver otra zona: Sitges, Port Ginesta, Cala Montjoi…")} value={q} onChange={(e) => setQ(e.target.value)} />
            {results.length > 0 && (
              <ul>
                {results.map((r) => (
                  <li key={`${r.lat},${r.lon}`}><button type="button" onClick={() => { onPick(r); setQ(''); setResults([]); }}><b>{r.name}</b> <small>{r.region}</small></button></li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {favs.length > 0 && (
          <div className="loc-favs">
            {favs.map((f) => <button key={`${f.lat},${f.lon}`} className="btn small" onClick={() => onPick(f)}>★ {f.name}</button>)}
          </div>
        )}
      </div>
    </>
  );
}
