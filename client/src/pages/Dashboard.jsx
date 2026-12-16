import { useNavigate } from 'react-router-dom';
import { api, eur, fdate, ftime } from '../api.js';
import { useData, usePolling, Stat, Loading, ErrorBox , Info } from '../ui.jsx';
import { WeatherStrip } from '../weather.jsx';
import { todayISO } from '../api.js';

export default function Dashboard() {
  const nav = useNavigate();
  const { data: d, error, reload } = useData(() => api.get('/dashboard'));
  usePolling(reload);
  if (error) return <ErrorBox error={error} />;
  if (!d) return <Loading />;
  const lt = Object.fromEntries(d.launches_today.map((x) => [x.status, x.n]));
  const free = d.spaces.total - d.spaces.used - d.spaces.blocked;
  const occ = d.spaces.total ? Math.round((d.spaces.used / d.spaces.total) * 100) : 0;
  return (
    <>
      <div className="page-head"><h1>Inicio · temporada {d.season}</h1></div>
      <WeatherStrip date={todayISO()} />
      <h3>Hoy</h3>
      <div className="stats">
        <Stat label="Botaduras pendientes hoy" info="inicio.launches" value={(lt.pendiente || 0) + (lt.confirmada || 0)} sub={`${lt.en_agua || 0} motos en el agua`} onClick={() => nav('/botaduras')} />
        {d.web_pending > 0 && <Stat label="Solicitudes web por validar" info="inicio.web" value={d.web_pending} tone="bad" sub="Pedidas desde el formulario público" onClick={() => nav('/botaduras')} />}
        <Stat label="Plazas libres" info="inicio.spaces" value={free} sub={`Ocupación ${occ}% · ${d.spaces.total} plazas`} onClick={() => nav('/plazas')} />
        <Stat label="Incidencias abiertas" info="inicio.incidents" value={d.open_incidents} tone={d.open_incidents ? 'bad' : ''} onClick={() => nav('/incidencias')} />
        <Stat label="Documentación pendiente" info="inicio.docs" value={d.docs_issues} sub="Falta o está caducada" tone={d.docs_issues ? 'bad' : ''} onClick={() => nav('/documentacion')} />
        <Stat label="Autorizaciones sin firmar / caducadas" info="inicio.auth" value={d.auth_pending} onClick={() => nav('/autorizados')} />
        <Stat label="Clientes activos" info="inicio.clients" value={d.clients} onClick={() => nav('/clientes')} />
      </div>
      <h3>Dinero</h3>
      <div className="stats">
        <Stat label={`Facturado ${d.season}`} info="inicio.billed" value={eur(d.billed)} onClick={() => nav('/cobros')} />
        <Stat label={`Cobrado ${d.season}`} info="inicio.collected" value={eur(d.collected)} tone="good" onClick={() => nav('/cobros')} />
        <Stat label="Deuda vencida" info="inicio.debt" value={eur(d.debt_total)} sub={`${d.debtors} morosos`} tone={d.debt_total ? 'bad' : ''} onClick={() => nav('/morosos')} />
        <Stat label="Contratos sin firmar" info="inicio.contracts" value={d.pending_signature} sub={d.uncharged_contracts ? `${d.uncharged_contracts} firmados sin facturar` : 'Todos los firmados facturados'} onClick={() => nav('/contratos')} />
      </div>
      <div className="card">
        <h3>Actividad reciente del equipo <Info k="inicio.activity" /></h3>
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
