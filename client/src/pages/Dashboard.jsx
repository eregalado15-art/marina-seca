import { useNavigate } from 'react-router-dom';
import { api, eur, fdate, ftime } from '../api.js';
import { useData, usePolling, Stat, Loading, ErrorBox , Info } from '../ui.jsx';
import { WeatherStrip } from '../weather.jsx';
import { todayISO } from '../api.js';
import { t } from '../i18n.js';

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
      <div className="page-head"><h1>{t("Inicio · temporada")} {d.season}</h1></div>
      <WeatherStrip date={todayISO()} />
      <h3>{t("Hoy")}</h3>
      <div className="stats">
        <Stat label={t("Botaduras pendientes hoy")} info="inicio.launches" value={(lt.pendiente || 0) + (lt.confirmada || 0)} sub={t("{0} motos en el agua", lt.en_agua || 0)} onClick={() => nav('/botaduras')} />
        {d.web_pending > 0 && <Stat label={t("Solicitudes web por validar")} info="inicio.web" value={d.web_pending} tone="bad" sub={t("Pedidas desde el formulario público")} onClick={() => nav('/botaduras')} />}
        <Stat label={t("Plazas libres")} info="inicio.spaces" value={free} sub={t("Ocupación {0}% · {1} plazas", occ, d.spaces.total)} onClick={() => nav('/plazas')} />
        <Stat label={t("Incidencias abiertas")} info="inicio.incidents" value={d.open_incidents} tone={d.open_incidents ? 'bad' : ''} onClick={() => nav('/incidencias')} />
        <Stat label={t("Documentación pendiente")} info="inicio.docs" value={d.docs_issues} sub={t("Falta o está caducada")} tone={d.docs_issues ? 'bad' : ''} onClick={() => nav('/documentacion')} />
        <Stat label={t("Autorizaciones sin firmar / caducadas")} info="inicio.auth" value={d.auth_pending} onClick={() => nav('/autorizados')} />
        <Stat label={t("Clientes activos")} info="inicio.clients" value={d.clients} onClick={() => nav('/clientes')} />
      </div>
      <h3>{t("Dinero")}</h3>
      <div className="stats">
        <Stat label={t("Facturado {0}", d.season)} info="inicio.billed" value={eur(d.billed)} onClick={() => nav('/cobros')} />
        <Stat label={t("Cobrado {0}", d.season)} info="inicio.collected" value={eur(d.collected)} tone="good" onClick={() => nav('/cobros')} />
        <Stat label={t("Deuda vencida")} info="inicio.debt" value={eur(d.debt_total)} sub={t("{0} morosos", d.debtors)} tone={d.debt_total ? 'bad' : ''} onClick={() => nav('/morosos')} />
        <Stat label={t("Contratos sin firmar")} info="inicio.contracts" value={d.pending_signature} sub={d.uncharged_contracts ? t("{0} firmados sin facturar", d.uncharged_contracts) : t("Todos los firmados facturados")} onClick={() => nav('/contratos')} />
      </div>
      <div className="card">
        <h3>{t("Actividad reciente del equipo")} <Info k="inicio.activity" /></h3>
        {d.recent.length === 0 ? <p className="muted">{t("Todavía no hay actividad.")}</p> : (
          <div className="list">
            {d.recent.map((a) => (
              <div key={a.id} className="muted" style={{ fontSize: '.9rem' }}>
                <b style={{ color: 'var(--ink)' }}>{a.user_name || t("Sistema")}</b> · {a.action} · {fdate(a.created_at)} {ftime(a.created_at)}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
