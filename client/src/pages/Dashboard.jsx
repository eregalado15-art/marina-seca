import { lazy, Suspense } from 'react';
import { useNavigate } from 'react-router-dom';
const SeaBackground = lazy(() => import('../SeaBackground.jsx'));
import { api, eur, fdate, ftime } from '../api.js';
import { useData, usePolling, Stat, Loading, ErrorBox } from '../ui.jsx';
import { WeatherStrip } from '../weather.jsx';
import { todayISO } from '../api.js';

export default function Dashboard() {
  const nav = useNavigate();
  const { data: d, error, reload } = useData(() => api.get('/dashboard'));
  usePolling(reload);
  const sea = <Suspense fallback={null}><SeaBackground /></Suspense>;
  if (error) return <>{sea}<ErrorBox error={error} /></>;
  if (!d) return <>{sea}<Loading /></>;
  const lt = Object.fromEntries(d.launches_today.map((x) => [x.status, x.n]));
  const free = d.spaces.total - d.spaces.used - d.spaces.blocked;
  const occ = d.spaces.total ? Math.round((d.spaces.used / d.spaces.total) * 100) : 0;
  return (
    <>
      {sea}
      <div className="page-head"><h1>Inicio · temporada {d.season}</h1></div>
      <WeatherStrip date={todayISO()} />
      <h3>Hoy</h3>
      <div className="stats">
        <Stat label="Botaduras pendientes hoy" value={(lt.pendiente || 0) + (lt.confirmada || 0)} sub={`${lt.en_agua || 0} motos en el agua`} onClick={() => nav('/botaduras')} />
        {d.web_pending > 0 && <Stat label="Solicitudes web por validar" value={d.web_pending} tone="bad" sub="Pedidas desde el formulario público" onClick={() => nav('/botaduras')} />}
        <Stat label="Plazas libres" value={free} sub={`Ocupación ${occ}% · ${d.spaces.total} plazas`} onClick={() => nav('/plazas')} />
        <Stat label="Incidencias abiertas" value={d.open_incidents} tone={d.open_incidents ? 'bad' : ''} onClick={() => nav('/incidencias')} />
        <Stat label="Documentación pendiente" value={d.docs_issues} sub="Falta o está caducada" tone={d.docs_issues ? 'bad' : ''} onClick={() => nav('/documentacion')} />
        <Stat label="Autorizaciones sin firmar / caducadas" value={d.auth_pending} onClick={() => nav('/autorizados')} />
        <Stat label="Clientes activos" value={d.clients} onClick={() => nav('/clientes')} />
      </div>
      <h3>Dinero</h3>
      <div className="stats">
        <Stat label={`Facturado ${d.season}`} value={eur(d.billed)} onClick={() => nav('/cobros')} />
        <Stat label={`Cobrado ${d.season}`} value={eur(d.collected)} tone="good" onClick={() => nav('/cobros')} />
        <Stat label="Deuda vencida" value={eur(d.debt_total)} sub={`${d.debtors} morosos`} tone={d.debt_total ? 'bad' : ''} onClick={() => nav('/morosos')} />
        <Stat label="Contratos sin firmar" value={d.pending_signature} sub={d.uncharged_contracts ? `${d.uncharged_contracts} firmados sin facturar` : 'Todos los firmados facturados'} onClick={() => nav('/contratos')} />
      </div>
      <div className="card">
        <h3>Actividad reciente del equipo</h3>
        {d.recent.length === 0 ? <p className="muted">Todavía no hay actividad.</p> : (
          <div className="list">
            {d.recent.map((a) => (
              <div key={a.id} className="muted" style={{ fontSize: '.9rem' }}>
                <b style={{ color: 'var(--ink)' }}>{a.user_name || 'Sistema'}</b> · {a.action} · {fdate(a.created_at)} {ftime(a.created_at)}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
