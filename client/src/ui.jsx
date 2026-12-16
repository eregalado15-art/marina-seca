import { useEffect, useState, useCallback, createContext, useContext } from 'react';
import Info from './info.jsx';
import { t, lang, setLang } from './i18n.js';
export { Info };

// ---------- Datos remotos ----------
export function useData(loader, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(() => {
    setLoading(true);
    return loader()
      .then((d) => { setData(d); setError(null); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { reload(); }, [reload]);
  return { data, error, loading, reload, setData };
}

// Refresco periódico para que varios usuarios vean los cambios de los demás
export function usePolling(fn, ms = 20000) {
  useEffect(() => {
    const timer = setInterval(() => { if (document.visibilityState === 'visible') fn(); }, ms);
    return () => clearInterval(timer);
  }, [fn, ms]);
}

// ---------- Avisos ----------
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((msg, kind = 'ok') => {
    const id = Math.random();
    setItems((x) => [...x, { id, msg, kind }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status">
        {items.map((x) => <div key={x.id} className={`toast ${x.kind}`}>{x.msg}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}

// ---------- Componentes ----------
export function Modal({ title, onClose, children, footer, wide }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-label={title}>
        <header><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label={t("Cerrar")}>✕</button></header>
        <div className="modal-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </div>
  );
}

export function Field({ label, children, hint, span, info }) {
  return (
    <label className={`field ${span ? 'span-' + span : ''}`}>
      <span>{label}{info && <Info k={info} />}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

// Input enlazado a un objeto de formulario
export function bind(form, setForm) {
  return (key, type = 'text') => ({
    value: form[key] ?? '',
    type,
    onChange: (e) => setForm((f) => ({ ...f, [key]: type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value })),
  });
}
export function bindCheck(form, setForm) {
  return (key) => ({ type: 'checkbox', checked: !!form[key], onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.checked ? 1 : 0 })) });
}

export const STATUS_LABEL = {
  pendiente: t("Pendiente"), parcial: t("Pago parcial"), pagado: t("Pagado"), anulado: t("Anulado"),
  borrador: t("Borrador"), enviado: t("Enviado"), firmado: t("Firmado"), cancelado: t("Cancelado"), finalizado: t("Finalizado"),
  confirmada: t("Confirmada"), en_agua: t("En el agua"), finalizada: t("Finalizada"), cancelada: t("Cancelada"), no_presentado: t("No presentado"),
  abierta: t("Abierta"), en_curso: t("En curso"), cerrada: t("Cerrada"),
  disponible: t("Disponible"), bloqueada: t("Bloqueada"), propia: t("Propia"), taller: t("Taller"),
};
const STATUS_KIND = {
  good: 'good', warn: 'warn', bad: 'bad', muted: 'muted',
  pagado: 'good', firmado: 'good', finalizada: 'good', cerrada: 'good', finalizado: 'good',
  parcial: 'warn', enviado: 'warn', confirmada: 'info', en_agua: 'info', en_curso: 'warn', borrador: 'muted',
  info: 'info', pendiente: 'warn', abierta: 'bad', no_presentado: 'bad', anulado: 'muted', cancelado: 'muted', cancelada: 'muted',
};
export const Badge = ({ s, children }) => <span className={`badge ${STATUS_KIND[s] || 'muted'}`}>{children || STATUS_LABEL[s] || s}</span>;

export const INCIDENT_TYPES = {
  accidente: t("Accidente"), dano: t("Daño"), infraccion_leve: t("Infracción leve"), infraccion_grave: t("Infracción grave"), averia: t("Avería"), otro: t("Otro"),
};
export const PAYMENT_METHODS = { transferencia: t("Transferencia"), tarjeta: t("Tarjeta"), domiciliacion: t("Domiciliación"), efectivo: t("Efectivo"), bizum: 'Bizum' };
export const CHANNELS = { telefono: t("Teléfono"), whatsapp: 'WhatsApp', presencial: t("Presencial"), email: 'Email', web: t("Formulario web") };

export function Empty({ children }) { return <div className="empty">{children}</div>; }
export function Loading() { return <div className="empty">{t("Cargando…")}</div>; }
export function ErrorBox({ error }) { return error ? <div className="error-box">{error}</div> : null; }

export function Stat({ label, value, sub, tone, onClick, info }) {
  return (
    <button type="button" className={`stat ${tone || ''}`} onClick={onClick} disabled={!onClick}>
      <span className="stat-label">{label}{info && <Info k={info} />}</span>
      <strong>{value}</strong>
      {sub && <span className="stat-sub">{sub}</span>}
    </button>
  );
}

// Selector de cliente con búsqueda
export function ClientPicker({ clients, value, onChange, autoFocus }) {
  const [q, setQ] = useState('');
  const sel = clients.find((c) => c.id === value);
  const list = q.length > 0
    ? clients.filter((c) => `${c.first_name} ${c.last_name || ''} ${c.dni || ''} ${c.phone || ''} ${c.boats || ''}`.toLowerCase().includes(q.toLowerCase())).slice(0, 8)
    : [];
  if (sel) return (
    <div className="picked">
      <span>{sel.first_name} {sel.last_name} {sel.boats && <small>· {sel.boats}</small>}</span>
      <button type="button" className="link" onClick={() => onChange(null)}>{t("Cambiar")}</button>
    </div>
  );
  return (
    <div className="picker">
      <input autoFocus={autoFocus} placeholder={t("Buscar por nombre, DNI, teléfono, matrícula o plaza…")} value={q} onChange={(e) => setQ(e.target.value)} />
      {list.length > 0 && (
        <ul>
          {list.map((c) => (
            <li key={c.id}><button type="button" onClick={() => { onChange(c.id); setQ(''); }}>
              <b>{c.first_name} {c.last_name}</b> <small>{c.boats}</small>
            </button></li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Gráfico de barras SVG simple (una o dos series), con tooltip por barra
export function BarChart({ data, series, height = 180, format = (v) => v }) {
  const max = Math.max(1, ...data.flatMap((d) => series.map((s) => d[s.key] || 0)));
  const n = data.length;
  const W = 600, H = height, pad = { l: 8, r: 8, t: 10, b: 22 };
  const bw = (W - pad.l - pad.r) / n;
  const inner = Math.min(28, (bw - 6) / series.length);
  const [tip, setTip] = useState(null);
  return (
    <div className="chart">
      {series.length > 1 && (
        <div className="legend">
          {series.map((s) => <span key={s.key}><i style={{ background: s.color }} />{s.label}</span>)}
        </div>
      )}
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={series.map((s) => s.label).join(', ')} onMouseLeave={() => setTip(null)}>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line key={f} x1={pad.l} x2={W - pad.r} y1={pad.t + (H - pad.t - pad.b) * (1 - f)} y2={pad.t + (H - pad.t - pad.b) * (1 - f)} className="grid" />
        ))}
        {data.map((d, i) => {
          const x0 = pad.l + i * bw + (bw - inner * series.length - 2 * (series.length - 1)) / 2;
          return (
            <g key={i} onMouseEnter={() => setTip({ i, x: pad.l + i * bw + bw / 2 })}>
              <rect x={pad.l + i * bw} y={0} width={bw} height={H} fill="transparent" />
              {series.map((s, j) => {
                const v = d[s.key] || 0;
                const h = ((H - pad.t - pad.b) * v) / max;
                const x = x0 + j * (inner + 2), y = H - pad.b - h;
                const r = Math.min(4, h, inner / 2);
                return <path key={s.key} fill={s.color} d={`M${x},${H - pad.b} V${y + r} Q${x},${y} ${x + r},${y} H${x + inner - r} Q${x + inner},${y} ${x + inner},${y + r} V${H - pad.b} Z`} />;
              })}
              <text x={pad.l + i * bw + bw / 2} y={H - 6} textAnchor="middle" className="axis">{d.label}</text>
            </g>
          );
        })}
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} className="baseline" />
      </svg>
      {tip && (
        <div className="tooltip" style={{ left: `${(tip.x / W) * 100}%` }}>
          <b>{data[tip.i].label}</b>
          {series.map((s) => <div key={s.key}><i style={{ background: s.color }} />{s.label}: {format(data[tip.i][s.key] || 0)}</div>)}
        </div>
      )}
    </div>
  );
}

// Barras horizontales (ranking)
export function HBars({ rows, format = (v) => v, color = 'var(--series-1)' }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="hbars">
      {rows.map((r) => (
        <div key={r.label} className="hbar" title={`${r.label}: ${format(r.value)}`}>
          <span className="hbar-label">{r.label}</span>
          <span className="hbar-track"><span style={{ width: `${(r.value / max) * 100}%`, background: r.color || color }} /></span>
          <span className="hbar-value">{format(r.value)}</span>
        </div>
      ))}
    </div>
  );
}

// Selector de idioma ES / EN (se guarda en este dispositivo)
export function LangSwitch({ dark }) {
  return (
    <div className={`lang-switch ${dark ? 'dark' : ''}`} role="group" aria-label={t('Idioma')}>
      {[['es', 'ES', 'Español'], ['en', 'EN', 'English']].map(([k, l, title]) => (
        <button key={k} type="button" className={lang === k ? 'on' : ''} aria-pressed={lang === k} title={title} onClick={() => setLang(k)}>{l}</button>
      ))}
    </div>
  );
}
