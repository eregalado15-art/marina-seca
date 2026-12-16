import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, eur, fdate } from '../api.js';
import { useData, ErrorBox, Loading, Empty, Stat, Info } from '../ui.jsx';

export default function Debtors() {
  const nav = useNavigate();
  const [grace, setGrace] = useState(0);
  const settings = useData(() => api.get('/settings'));
  const { data, error } = useData(() => api.get(`/debtors?grace=${grace}`), [grace]);
  const limit = settings.data?.overdue_days || 30;
  const total = (data || []).reduce((s, d) => s + d.debt, 0);
  const serious = (data || []).filter((d) => d.serious);
  const msg = (d) => encodeURIComponent(`Hola ${d.first_name}, te recordamos que tienes un importe pendiente de ${eur(d.debt)} con la marina. Puedes regularizarlo por transferencia o en nuestras instalaciones. Gracias.`);
  return (
    <>
      <div className="page-head">
        <h1>Morosos</h1>
        <a className="btn desktop-only" href="/api/export/morosos.csv">Exportar CSV</a>
      </div>
      <div className="stats">
        <Stat info="morosos.total" label="Deuda vencida" value={eur(total)} tone="bad" />
        <Stat info="morosos.count" label="Clientes con deuda" value={(data || []).length} />
        <Stat info="morosos.serious" label={`Más de ${limit} días (incumplimiento grave)`} value={serious.length} sub={eur(serious.reduce((s, d) => s + d.debt, 0))} tone={serious.length ? 'bad' : ''} />
      </div>
      <div className="toolbar">
        <span className="muted">Vencido hace más de</span>
        <div className="seg">
          {[0, 15, 30, 60, 90].map((g) => <button key={g} className={grace === g ? 'on' : ''} onClick={() => setGrace(g)}>{g} días</button>)}
          <Info k="morosos.grace" />
        </div>
      </div>
      <ErrorBox error={error} />
      {!data ? <Loading /> : data.length === 0 ? <Empty>Nadie debe nada. 🎉</Empty> : (
        <div className="list">
          {data.map((d) => (
            <div key={d.id} className="item" style={{ flexWrap: 'wrap' }}>
              <div className="main click" onClick={() => nav(`/clientes/${d.id}`)} style={{ cursor: 'pointer' }}>
                <b>{d.first_name} {d.last_name}</b>
                <small>{d.charges} cargos · vencido desde {fdate(d.oldest_due)} ({d.days_overdue} días)</small>
              </div>
              {d.serious && <span className="badge bad">+{limit} días</span>}
              <b style={{ color: 'var(--bad)', minWidth: 90, textAlign: 'right' }}>{eur(d.debt)}</b>
              {d.phone && <a className="btn small" href={`tel:${d.phone}`}>📞</a>}
              {d.phone && <a className="btn small" target="_blank" rel="noreferrer" href={`https://wa.me/${d.phone.replace(/\D/g, '').replace(/^(?=[67])/, '34')}?text=${msg(d)}`}>WhatsApp</a>}
              {d.email && <a className="btn small" href={`mailto:${d.email}?subject=${encodeURIComponent('Recordatorio de pago')}&body=${msg(d)}`}>Email</a>}
            </div>
          ))}
        </div>
      )}
      <p className="muted" style={{ fontSize: '.85rem', marginTop: 16 }}>
        Según el contrato (cláusula 10), una deuda vencida de más de {limit} días, tras requerimiento fehaciente con otros 30 días de plazo, es incumplimiento grave. Mientras haya deuda vencida, el cliente no puede pedir botaduras.
      </p>
    </>
  );
}
