import { useEffect, useState, useCallback } from 'react';
import { api } from '../api.js';
import { ErrorBox, Loading, BarChart } from '../ui.jsx';
import { WX_STATUS, WxBadge, wxIcon, wxText, dirName, Arrow, beaufort } from '../weather.jsx';

const DAY = (d) => new Date(d + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });

export default function Sea() {
  const [pos, setPos] = useState(null); // { lat, lon, source }
  const [wx, setWx] = useState(null);
  const [err, setErr] = useState('');
  const [locating, setLocating] = useState(false);

  const load = useCallback(async (p) => {
    setErr('');
    try { setWx(await api.get(p ? `/weather?lat=${p.lat}&lon=${p.lon}` : '/weather')); }
    catch (e) { setErr(e.message); }
  }, []);

  const locate = useCallback(() => {
    if (!navigator.geolocation) { setPos({ source: 'marina' }); load(null); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (g) => { const p = { lat: g.coords.latitude, lon: g.coords.longitude, acc: g.coords.accuracy, source: 'gps' }; setPos(p); setLocating(false); load(p); },
      () => { setPos({ source: 'marina', denied: true }); setLocating(false); load(null); },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 },
    );
  }, [load]);
  useEffect(() => { locate(); }, [locate]);

  const marina = () => { setPos({ source: 'marina' }); load(null); };

  if (err) return <><Head pos={pos} locating={locating} locate={locate} marina={marina} /><ErrorBox error={`No se ha podido obtener la previsión: ${err}`} /></>;
  if (!wx) return <><Head pos={pos} locating={locating} locate={locate} marina={marina} /><Loading /></>;

  const c = wx.current;
  const nowIdx = Math.max(0, wx.hourly.findIndex((h) => h.time >= (c.time || '').slice(0, 13)));
  const next = wx.hourly.slice(nowIdx, nowIdx + 24);
  const chartData = next.filter((_, i) => i % 2 === 0).map((h) => ({ label: h.time.slice(11, 13) + 'h', wind: Math.round(h.wind), gust: Math.round(h.gust), wave: h.wave != null ? Math.round(h.wave * 10) / 10 : 0 }));
  const st = WX_STATUS[c.status];

  return (
    <>
      <Head pos={pos} locating={locating} locate={locate} marina={marina} wx={wx} />
      <div className={`wx-hero ${st.cls}`}>
        <div className="wx-hero-icon">{wxIcon(c.code)}</div>
        <div style={{ flex: 1 }}>
          <div className="wx-hero-status">{st.icon} {st.label}</div>
          <div className="muted">{wxText(c.code)} · {Math.round(c.temp)} °C{c.reasons.length ? ` · ${c.reasons.join(', ')}` : ''}</div>
        </div>
      </div>

      <div className="stats">
        <div className="stat"><span className="stat-label">Viento</span><strong>{Math.round(c.wind)} kn <Arrow deg={c.wind_dir} /></strong><span className="stat-sub">{dirName(c.wind_dir)} · fuerza {beaufort(c.wind)} Beaufort</span></div>
        <div className="stat"><span className="stat-label">Rachas</span><strong>{Math.round(c.gust)} kn</strong><span className="stat-sub">{Math.round(c.gust * 1.852)} km/h</span></div>
        <div className="stat"><span className="stat-label">Olas</span><strong>{c.wave != null ? `${c.wave.toFixed(1)} m` : '—'} {c.wave != null && <Arrow deg={c.wave_dir} />}</strong><span className="stat-sub">{c.wave_period ? `periodo ${c.wave_period.toFixed(0)} s · de ${dirName(c.wave_dir)}` : wx.has_marine ? '' : 'Sin datos marinos en este punto'}</span></div>
        <div className="stat"><span className="stat-label">Temperatura del agua</span><strong>{c.sst != null ? `${c.sst.toFixed(1)} °C` : '—'}</strong><span className="stat-sub">Aire {Math.round(c.temp)} °C</span></div>
      </div>

      <div className="grid-2">
        <div className="card"><h3>Viento y rachas, próximas 24 h (nudos)</h3>
          <BarChart data={chartData} series={[{ key: 'wind', label: 'Viento', color: 'var(--series-1)' }, { key: 'gust', label: 'Rachas', color: 'var(--series-2)' }]} format={(v) => `${v} kn`} height={170} />
        </div>
        <div className="card"><h3>Altura de ola, próximas 24 h (metros)</h3>
          {wx.has_marine ? <BarChart data={chartData} series={[{ key: 'wave', label: 'Ola', color: 'var(--series-3)' }]} format={(v) => `${v} m`} height={170} /> : <p className="muted">La previsión marina no está disponible para esta ubicación (posiblemente es tierra adentro).</p>}
        </div>
      </div>

      <div className="card">
        <h3>Hora a hora</h3>
        <div className="table-wrap" style={{ border: 0 }}>
          <table>
            <thead><tr><th>Hora</th><th /><th className="num">Viento</th><th className="num">Rachas</th><th className="num">Olas</th><th className="num desktop-only">Lluvia</th><th>Estado</th></tr></thead>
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
        <h3>Próximos 7 días (de 10 a 19 h)</h3>
        <div className="list">
          {wx.daily.map((d) => (
            <div key={d.date} className="wx-day">
              <span className="wx-day-date">{DAY(d.date)}</span>
              <span className="wx-big">{wxIcon(d.code)}</span>
              <span className="main">
                <b>{Math.round(d.tmin)}–{Math.round(d.tmax)} °C · viento máx. {Math.round(d.wind)} kn {dirName(d.wind_dir)}</b>
                <small>Rachas {Math.round(d.gust)} kn{d.wave != null && ` · olas hasta ${d.wave.toFixed(1)} m`}{d.sunset && ` · puesta de sol ${d.sunset.slice(11, 16)}`}</small>
                {d.reasons.length > 0 && <small>{d.reasons.join(', ')}</small>}
              </span>
              <WxBadge status={d.status} short />
            </div>
          ))}
        </div>
      </div>
      <p className="muted" style={{ fontSize: '.8rem' }}>
        Umbrales: precaución con viento ≥ {wx.thresholds.wind_caution} kn u olas ≥ {wx.thresholds.wave_caution} m; no recomendable con viento ≥ {wx.thresholds.wind_nogo} kn, rachas ≥ {wx.thresholds.gust_nogo} kn, olas ≥ {wx.thresholds.wave_nogo} m o tormenta. Configurables en Ajustes.
        Previsión orientativa: consulta siempre los avisos oficiales de AEMET y de Capitanía. Datos: <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo.com</a> (CC BY 4.0).
      </p>
    </>
  );
}

function Head({ pos, locating, locate, marina, wx }) {
  return (
    <div className="page-head">
      <h1>Estado del mar</h1>
      <span className="muted" style={{ fontSize: '.85rem' }}>
        {locating ? '📍 Localizando…' : pos?.source === 'gps' ? `📍 Tu ubicación (${pos.lat.toFixed(3)}, ${pos.lon.toFixed(3)})` : `⚓ Marina${pos?.denied ? ' (GPS no permitido)' : ''}${wx ? ` (${wx.lat}, ${wx.lon})` : ''}`}
      </span>
      <button className="btn small" onClick={locate}>📍 Usar mi GPS</button>
      <button className="btn small" onClick={marina}>⚓ Marina</button>
    </div>
  );
}
