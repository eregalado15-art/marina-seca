import { useState } from 'react';
import { api, eur } from '../api.js';
import { useData, Loading, ErrorBox, BarChart, HBars, Stat, INCIDENT_TYPES, PAYMENT_METHODS, Info } from '../ui.jsx';
import { t, locale } from '../i18n.js';

// Nombres cortos de meses y días en el idioma de la app
const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1).replace('.', '');
const MONTHS_ = () => [...Array(12)].map((_, i) => cap(new Date(2024, i, 15).toLocaleDateString(locale, { month: 'short' })));
const WD_ = () => [...Array(7)].map((_, i) => cap(new Date(2024, 0, 7 + i).toLocaleDateString(locale, { weekday: 'short' })));

export default function Stats() {
  const settings = useData(() => api.get('/settings'));
  const [season, setSeason] = useState('');
  const y = season || settings.data?.season;
  const { data: s, error } = useData(() => (y ? api.get(`/stats?season=${y}`) : Promise.resolve(null)), [y]);
  if (error) return <ErrorBox error={error} />;
  if (!s) return <Loading />;

  const MONTHS = MONTHS_(), WD = WD_();
  const months = MONTHS.map((label, i) => {
    const m = String(i + 1).padStart(2, '0');
    return {
      label,
      billed: s.billing_by_month.find((x) => x.m === m)?.billed || 0,
      collected: s.collected_by_month.find((x) => x.m === m)?.collected || 0,
      launches: s.launches_by_month.find((x) => x.m === m)?.done || 0,
      noshow: s.launches_by_month.find((x) => x.m === m)?.noshow || 0,
    };
  });
  const billed = months.reduce((a, m) => a + m.billed, 0);
  const collected = months.reduce((a, m) => a + m.collected, 0);
  const launches = months.reduce((a, m) => a + m.launches, 0);
  const noshow = months.reduce((a, m) => a + m.noshow, 0);
  const totalSpaces = s.occupancy_by_zone.reduce((a, z) => a + z.total, 0);
  const usedSpaces = s.occupancy_by_zone.reduce((a, z) => a + (z.used || 0), 0);
  const wd = [1, 2, 3, 4, 5, 6, 0].map((d) => ({ label: WD[d], n: s.launches_by_weekday.find((x) => x.wd === d)?.n || 0 }));

  return (
    <>
      <div className="page-head">
        <h1>{t("Estadísticas")}</h1>
        <select value={y} onChange={(e) => setSeason(e.target.value)} style={{ width: 120 }}>
          {[0, 1, 2].map((i) => { const v = Number(settings.data?.season) - i; return <option key={v} value={v}>{v}</option>; })}
        </select>
      </div>
      <div className="stats">
        <Stat info="stats.billed" label={t("Facturado")} value={eur(billed)} />
        <Stat info="stats.collected" label={t("Cobrado")} value={eur(collected)} sub={billed ? t("{0}% de lo facturado", Math.round((collected / billed) * 100)) : ''} tone="good" />
        <Stat info="stats.occupancy" label={t("Ocupación")} value={`${totalSpaces ? Math.round((usedSpaces / totalSpaces) * 100) : 0}%`} sub={t("{0} de {1} plazas", usedSpaces, totalSpaces)} />
        <Stat info="stats.launches" label={t("Botaduras realizadas")} value={launches} sub={t("{0} no presentados", noshow)} />
      </div>
      <div className="grid-2">
        <div className="card">
          <h3>{t("Facturación y cobros por mes")} <Info k="stats.monthly" /></h3>
          <BarChart data={months} format={eur} series={[{ key: 'billed', label: t("Facturado"), color: 'var(--series-1)' }, { key: 'collected', label: t("Cobrado"), color: 'var(--series-2)' }]} />
        </div>
        <div className="card">
          <h3>{t("Botaduras por mes")} <Info k="stats.launchesMonth" /></h3>
          <BarChart data={months} series={[{ key: 'launches', label: t("Botaduras"), color: 'var(--series-1)' }]} />
        </div>
        <div className="card">
          <h3>{t("Ingresos por plan y servicio contratado")} <Info k="stats.products" /></h3>
          <HBars rows={s.by_product.map((p) => ({ label: `${p.name} (${p.n})`, value: p.total }))} format={eur} />
        </div>
        <div className="card">
          <h3>{t("Servicios extra puntuales")} <Info k="stats.extras" /></h3>
          {s.extras.length ? <HBars rows={s.extras.map((p) => ({ label: `${p.name} (${p.n})`, value: p.total }))} format={eur} /> : <p className="muted">{t("Sin servicios extra.")}</p>}
        </div>
        <div className="card">
          <h3>{t("Ocupación por zona")} <Info k="stats.zones" /></h3>
          <HBars rows={s.occupancy_by_zone.map((z) => ({ label: `${z.name} (${z.used || 0}/${z.total})`, value: z.total ? Math.round(((z.used || 0) / z.total) * 100) : 0, color: z.color }))} format={(v) => `${v}%`} />
        </div>
        <div className="card">
          <h3>{t("Días con más botaduras")} <Info k="stats.weekday" /></h3>
          <BarChart data={wd} series={[{ key: 'n', label: t("Botaduras"), color: 'var(--series-1)' }]} height={150} />
        </div>
        <div className="card">
          <h3>{t("Clientes que más usan su embarcación")} <Info k="stats.top" /></h3>
          <HBars rows={s.top_users.map((u) => ({ label: u.name, value: u.n }))} format={(v) => t("{0} botaduras", v)} />
        </div>
        <div className="card">
          <h3>{t("Incidencias")} <Info k="stats.incidents" /></h3>
          {s.incidents_by_type.length ? <HBars rows={s.incidents_by_type.map((i) => ({ label: INCIDENT_TYPES[i.type] || i.type, value: i.n }))} /> : <p className="muted">{t("Sin incidencias.")}</p>}
          <h3 style={{ marginTop: 18 }}>{t("Cobros por forma de pago")}</h3>
          <HBars rows={s.payment_methods.map((p) => ({ label: PAYMENT_METHODS[p.method] || p.method, value: p.total }))} format={eur} />
          <h3 style={{ marginTop: 18 }}>{t("Marcas en la marina")}</h3>
          <HBars rows={s.brands.map((b) => ({ label: b.brand, value: b.n }))} />
        </div>
      </div>
    </>
  );
}
