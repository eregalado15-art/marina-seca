import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, eur } from '../api.js';
import { useData, Empty, ErrorBox, Loading, Info } from '../ui.jsx';
import { QuickSignup } from '../forms.jsx';
import { t } from '../i18n.js';

export default function Clients() {
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [showNew, setShowNew] = useState(false);
  const { data, error } = useData(() => api.get('/clients?q=' + encodeURIComponent(q)), [q]);
  return (
    <>
      <div className="page-head">
        <h1>{t("Clientes")}</h1>
        <a className="btn desktop-only" href="/api/export/clientes.csv">{t("Exportar CSV")}</a><span className="desktop-only"> <Info k="clientes.csv" /></span>
        <button className="btn primary" onClick={() => setShowNew(true)}>{t("+ Alta rápida")}</button> <Info k="clientes.quick" />
      </div>
      <div className="toolbar">
        <input type="search" placeholder={t("Buscar por nombre, DNI, teléfono, email, matrícula, HIN o plaza…")} value={q} onChange={(e) => setQ(e.target.value)} /> <Info k="clientes.search" />
      </div>
      <ErrorBox error={error} />
      {!data ? <Loading /> : data.length === 0 ? <Empty>{t("No hay clientes que coincidan.")}</Empty> : (
        <>
          <div className="table-wrap desktop-only">
            <table>
              <thead><tr><th>{t("Cliente")}</th><th>{t("Teléfono")}</th><th>{t("Embarcación · plaza")}</th><th className="num">{t("Pendiente")} <Info k="clientes.pending" /></th><th className="num">{t("Vencido")} <Info k="clientes.overdue" /></th></tr></thead>
              <tbody>
                {data.map((c) => (
                  <tr key={c.id} className="click" onClick={() => nav(`/clientes/${c.id}`)}>
                    <td><b>{c.first_name} {c.last_name}</b><br /><small>{c.dni}</small></td>
                    <td>{c.phone}</td>
                    <td>{c.boats || <span className="muted">—</span>}</td>
                    <td className="num">{c.balance > 0 ? eur(c.balance) : '—'}</td>
                    <td className="num" style={{ color: c.overdue > 0 ? 'var(--bad)' : undefined, fontWeight: c.overdue > 0 ? 600 : 400 }}>{c.overdue > 0 ? eur(c.overdue) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="list mobile-only">
            {data.map((c) => (
              <div key={c.id} className="item click" onClick={() => nav(`/clientes/${c.id}`)}>
                <div className="main"><b>{c.first_name} {c.last_name}</b><small>{c.boats || t("Sin embarcación")}</small></div>
                {c.overdue > 0 && <span className="badge bad">{eur(c.overdue)}</span>}
              </div>
            ))}
          </div>
        </>
      )}
      {showNew && <QuickSignup onClose={() => setShowNew(false)} onSaved={(id) => nav(`/clientes/${id}`)} />}
    </>
  );
}
