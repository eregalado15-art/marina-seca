import { useState } from 'react';
import { api, eur, fdate } from '../api.js';
import { useData, Badge, ErrorBox, Loading, Empty, INCIDENT_TYPES, useToast, Info } from '../ui.jsx';
import { IncidentForm } from '../forms.jsx';
import { t } from '../i18n.js';

export default function Incidents() {
  const toast = useToast();
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [modal, setModal] = useState(null);
  const { data, error, reload } = useData(() => api.get(`/incidents?${status ? 'status=' + status : ''}&${type ? 'type=' + type : ''}`), [status, type]);
  return (
    <>
      <div className="page-head">
        <h1>{t("Incidencias y accidentes")} <Info k="incidencias.types" /></h1>
        <button className="btn primary" onClick={() => setModal({})}>{t("+ Registrar")}</button>
      </div>
      <div className="toolbar">
        <div className="seg">
          {[['', t("Todas")], ['abierta', t("Abiertas")], ['en_curso', t("En curso")], ['cerrada', t("Cerradas")]].map(([k, l]) => <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{l}</button>)}
          <Info k="incidencias.filter" />
        </div>
        <select value={type} onChange={(e) => setType(e.target.value)} style={{ width: 200 }}>
          <option value="">{t("Todos los tipos")}</option>
          {Object.entries(INCIDENT_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <ErrorBox error={error} />
      {!data ? <Loading /> : data.length === 0 ? <Empty>{t("Sin incidencias.")}</Empty> : (
        <div className="list">
          {data.map((i) => (
            <div key={i.id} className="item click" onClick={() => setModal({ incident: i })}>
              <div className="main">
                <b>{i.title}</b>
                <small>{INCIDENT_TYPES[i.type]} · {fdate(i.date)} · {i.client_name || t("Sin cliente")} {i.boat_name?.trim() && `· ${i.boat_name}`}</small>
                {i.description && <small>{i.description}</small>}
              </div>
              {i.cost ? <span className="muted">{eur(i.cost)}</span> : null}
              <Badge s={i.status} />
            </div>
          ))}
        </div>
      )}
      {modal && <IncidentForm incident={modal.incident} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload(); toast(t("Incidencia guardada")); }} />}
    </>
  );
}
