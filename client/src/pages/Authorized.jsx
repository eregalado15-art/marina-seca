import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, fdate } from '../api.js';
import { useData, ErrorBox, Loading, Empty, Badge, useToast, Info } from '../ui.jsx';
import { AuthBadge, DocStatus, AuthorizedForm } from '../docs.jsx';
import { t } from '../i18n.js';

export default function Authorized() {
  const nav = useNavigate();
  const toast = useToast();
  const [state, setState] = useState('');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const { data, error, reload } = useData(() => api.get(`/authorized?state=${state}&q=${encodeURIComponent(q)}`), [state, q]);
  const open = async (a) => {
    const c = await api.get(`/clients/${a.client_id}`);
    setEdit({ auth: c.authorized.find((x) => x.id === a.id), boats: c.boats });
  };
  return (
    <>
      <div className="page-head"><h1>{t("Autorizaciones a terceros")} <Info k="autorizados.state" /></h1></div>
      <p className="muted" style={{ marginTop: -8, fontSize: '.9rem' }}>{t("Personas a las que el titular autoriza a pedir la botadura y usar su embarcación. Para dar de alta una nueva, entra en la ficha del cliente → Autorizados.")}</p>
      <div className="toolbar">
        <div className="seg">
          {[['', t("Todas")], ['vigente', t("Vigentes")], ['pendiente_firma', t("Falta firma")], ['sin_documentos', t("Falta DNI/licencia")], ['caducada', t("Caducadas")], ['revocada', t("Revocadas")]].map(([k, l]) => (
            <button key={k} className={state === k ? 'on' : ''} onClick={() => setState(k)}>{l}</button>
          ))}
        </div>
        <input type="search" className="grow" placeholder={t("Autorizado, DNI, titular o matrícula…")} value={q} onChange={(e) => setQ(e.target.value)} /> <Info k="autorizados.filter" />
      </div>
      <ErrorBox error={error} />
      {!data ? <Loading /> : data.length === 0 ? <Empty>{t("No hay autorizaciones con ese filtro.")}</Empty> : (
        <div className="list">
          {data.map((a, i) => (
            <div key={a.id} className="auth-card click" style={{ cursor: 'pointer' }} onClick={() => open(a)}>
              <div className="main">
                <b>{a.name} {a.extra ? <Badge s="info">{t("Usuario extra")}</Badge> : null}</b>
                <small className="muted">{[a.dni, a.phone, a.relation, a.license].filter(Boolean).join(' · ')}</small><br />
                <small>{t("Autoriza:")} <a href="#" onClick={(e) => { e.preventDefault(); e.stopPropagation(); nav(`/clientes/${a.client_id}`); }}>{a.client_name}</a> · {a.boat_id ? a.boat_name : t("todas sus embarcaciones")}</small><br />
                <small className="muted">{t("Desde")} {fdate(a.valid_from)} {a.valid_to ? t("hasta {0}", fdate(a.valid_to)) : t("(indefinida)")} · {a.launches} {t("botaduras")}</small>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end' }}>
                <AuthBadge state={a.state} />
                {a.state !== 'revocada' && <DocStatus docs={a.docs} compact />}{i === 0 && <Info k="autorizados.docs" />}
              </div>
            </div>
          ))}
        </div>
      )}
      {edit && <AuthorizedForm auth={edit.auth} boats={edit.boats} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); toast(t("Autorización guardada")); }} />}
    </>
  );
}
