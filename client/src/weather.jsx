// Estado del mar: utilidades y widget compacto (usado en Botaduras)
import { useEffect, useState } from 'react';
import { fetchWeather } from './wxclient.js';
import Info from './info.jsx';
import { t } from './i18n.js';

export const WX_STATUS = {
  apto: { label: t("Apto para salir"), short: t("Apto"), cls: 'good', icon: '🟢' },
  precaucion: { label: t("Salir con precaución"), short: t("Precaución"), cls: 'warn', icon: '🟠' },
  no_recomendable: { label: t("No recomendable salir"), short: t("No recomendable"), cls: 'bad', icon: '🔴' },
};

const CODES = {
  0: [t("Despejado"), '☀️'], 1: [t("Poco nuboso"), '🌤️'], 2: [t("Nubes y claros"), '⛅'], 3: [t("Cubierto"), '☁️'],
  45: [t("Niebla"), '🌫️'], 48: [t("Niebla con escarcha"), '🌫️'], 51: [t("Llovizna débil"), '🌦️'], 53: [t("Llovizna"), '🌦️'], 55: [t("Llovizna intensa"), '🌧️'],
  61: [t("Lluvia débil"), '🌦️'], 63: [t("Lluvia"), '🌧️'], 65: [t("Lluvia fuerte"), '🌧️'], 66: [t("Lluvia helada"), '🌧️'], 67: [t("Lluvia helada fuerte"), '🌧️'],
  71: [t("Nieve débil"), '🌨️'], 73: [t("Nieve"), '🌨️'], 75: [t("Nieve fuerte"), '❄️'], 80: [t("Chubascos"), '🌦️'], 81: [t("Chubascos"), '🌧️'], 82: [t("Chubascos fuertes"), '⛈️'],
  95: [t("Tormenta"), '⛈️'], 96: [t("Tormenta con granizo"), '⛈️'], 99: [t("Tormenta con granizo"), '⛈️'],
};
export const wxText = (c) => CODES[c]?.[0] || '—';
// Motivos del semáforo («viento 16 kn», «olas 1.4 m», «tormenta»…) en el idioma de la app
const REASON_WORDS = { viento: t('motivo:viento'), rachas: t('motivo:rachas'), olas: t('motivo:olas'), tormenta: t('motivo:tormenta'), niebla: t('motivo:niebla') };
export const wxReasons = (list) => (list || []).map((r) => { const [w, ...rest] = r.split(' '); const tr = REASON_WORDS[w]; return (tr && !tr.startsWith('motivo:') ? tr : w) + (rest.length ? ' ' + rest.join(' ') : ''); }).join(', ');
export const wxIcon = (c) => CODES[c]?.[1] || '🌡️';
const DIRS = ['N', t("NNE"), t("NE"), t("ENE"), 'E', t("ESE"), t("SE"), t("SSE"), 'S', t("SSO"), t("SO"), t("OSO"), t("O"), t("ONO"), t("NO"), t("NNO")];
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
