// Estado del mar: utilidades y widget compacto (usado en Botaduras)
import { useEffect, useState } from 'react';
import { fetchWeather } from './wxclient.js';
import Info from './info.jsx';
import { t, L } from './i18n.js';

export const WX_STATUS = L({
  apto: { label: "Apto para salir", short: "Apto", cls: 'good', icon: '🟢' },
  precaucion: { label: "Salir con precaución", short: "Precaución", cls: 'warn', icon: '🟠' },
  no_recomendable: { label: "No recomendable salir", short: "No recomendable", cls: 'bad', icon: '🔴' },
});

const CODES = L({
  0: ["Despejado", '☀️'], 1: ["Poco nuboso", '🌤️'], 2: ["Nubes y claros", '⛅'], 3: ["Cubierto", '☁️'],
  45: ["Niebla", '🌫️'], 48: ["Niebla con escarcha", '🌫️'], 51: ["Llovizna débil", '🌦️'], 53: ["Llovizna", '🌦️'], 55: ["Llovizna intensa", '🌧️'],
  61: ["Lluvia débil", '🌦️'], 63: ["Lluvia", '🌧️'], 65: ["Lluvia fuerte", '🌧️'], 66: ["Lluvia helada", '🌧️'], 67: ["Lluvia helada fuerte", '🌧️'],
  71: ["Nieve débil", '🌨️'], 73: ["Nieve", '🌨️'], 75: ["Nieve fuerte", '❄️'], 80: ["Chubascos", '🌦️'], 81: ["Chubascos", '🌧️'], 82: ["Chubascos fuertes", '⛈️'],
  95: ["Tormenta", '⛈️'], 96: ["Tormenta con granizo", '⛈️'], 99: ["Tormenta con granizo", '⛈️'],
});
export const wxText = (c) => CODES[c]?.[0] || '—';
// Motivos del semáforo («viento 16 kn», «olas 1.4 m», «tormenta»…) en el idioma de la app
const REASON_WORDS = L({ viento: 'motivo:viento', rachas: 'motivo:rachas', olas: 'motivo:olas', tormenta: 'motivo:tormenta', niebla: 'motivo:niebla' });
export const wxReasons = (list) => (list || []).map((r) => { const [w, ...rest] = r.split(' '); const tr = REASON_WORDS[w]; return (tr && !tr.startsWith('motivo:') ? tr : w) + (rest.length ? ' ' + rest.join(' ') : ''); }).join(', ');
export const wxIcon = (c) => CODES[c]?.[1] || '🌡️';
const DIRS = L(['N', "NNE", "NE", "ENE", 'E', "ESE", "SE", "SSE", 'S', "SSO", "SO", "OSO", "O", "ONO", "NO", "NNO"]);
export const dirName = (deg) => (deg == null ? '' : DIRS[Math.round(deg / 22.5) % 16]);
// Flecha hacia donde va el viento/ola (el dato indica de dónde viene)
export const Arrow = ({ deg }) => (deg == null ? null : <span className="arrow" style={{ transform: `rotate(${deg + 180}deg)` }} aria-label={t("De {0}", dirName(deg))}>↑</span>);
export const beaufort = (kn) => [1, 4, 7, 11, 17, 22, 28, 34, 41, 48, 56, 64].findIndex((x) => kn < x) === -1 ? 12 : [1, 4, 7, 11, 17, 22, 28, 34, 41, 48, 56, 64].findIndex((x) => kn < x);

export function WxBadge({ status, short }) {
  const s = WX_STATUS[status];
  if (!s) return null;
  return <span className={`badge ${s.cls}`}>{s.icon} {short ? s.short : s.label}</span>;
}

// Widget compacto con la previsión del día elegido en la ubicación de la marina
export function WeatherStrip({ date }) {
  const [wx, setWx] = useState(null);
  const [err, setErr] = useState(false);
  useEffect(() => { fetchWeather().then(setWx).catch(() => setErr(true)); }, []);
  if (err || !wx) return null;
  const day = wx.daily.find((d) => d.date === date);
  const today = wx.daily[0]?.date === date;
  const c = today ? wx.current : day;
  if (!c) return null;
  return (
    <a href="/mar" className={`wx-strip ${WX_STATUS[(today ? wx.current : day).status]?.cls}`}>
      <span className="wx-big">{wxIcon(c.code)}</span>
      <span>
        <b>{WX_STATUS[(today ? wx.current : day).status]?.label}</b>
        <small>
          {today ? t("Ahora") : t("Previsión 10–19 h")}{t(": viento")} {Math.round(c.wind)} kn {dirName(c.wind_dir)}{c.gust ? t(", rachas {0}", Math.round(c.gust)) : ''}
          {c.wave != null && t(" · olas {0} m", c.wave.toFixed(1))}
        </small>
      </span>
      <span className="muted">{t("Ver mar ›")}</span> <Info k="inicio.wx" />
    </a>
  );
}
