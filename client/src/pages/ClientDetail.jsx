import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api, eur, fdate, ftime } from '../api.js';
import { useData, Modal, Field, Badge, ErrorBox, Loading, Empty, useToast, INCIDENT_TYPES, PAYMENT_METHODS, CHANNELS, Info } from '../ui.jsx';
import { ClientFields, BoatFields, ContractEditor, ChargeForm, PaymentForm, IncidentForm, WINTER } from '../forms.jsx';
import { useAuth } from '../App.jsx';
import { DocumentsPanel, DocStatus, AuthorizedForm, AuthBadge } from '../docs.jsx';
import { t } from '../i18n.js';

export default function ClientDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const user = useAuth();
  const [tab, setTab] = useState('datos');
  const [modal, setModal] = useState(null);
  const { data: c, error, reload } = useData(() => api.get(`/clients/${id}`), [id]);
  const spaces = useData(() => api.get('/spaces'));
  if (error) return <ErrorBox error={error} />;
  if (!c) return <Loading />;
  const close = () => setModal(null);
  const done = (msg) => { close(); reload(); spaces.reload(); if (msg) toast(msg); };
  const pending = c.charges.filter((x) => ['pendiente', 'parcial'].includes(x.status)).reduce((s, x) => s + x.amount - x.paid, 0);

  const chargeContract = async (k) => {
    try { await api.post(`/contracts/${k.id}/charge`, {}); done(t("Cargo del contrato generado")); }
    catch (e) { toast(e.message, 'err'); }
  };
  const removeClient = async () => {
    if (!window.confirm(t("¿Dar de baja a este cliente? Se libera su plaza y se conserva el histórico."))) return;
    await api.del(`/clients/${id}`); nav('/clientes');
  };

  return (
    <>
      <div className="page-head">
        <button className="btn small" onClick={() => nav(-1)}>‹</button>
        <h1>{c.first_name} {c.last_name} {!c.active && <Badge s="cancelado">{t("Baja")}</Badge>}</h1>
        {c.phone && <a className="btn" href={`tel:${c.phone}`}>{t("📞 Llamar")}</a>}
        {c.phone && <a className="btn" href={`https://wa.me/${c.phone.replace(/\D/g, '').replace(/^(?=[67])/, '34')}`} target="_blank" rel="noreferrer">WhatsApp</a>}
      </div>
      {c.overdue > 0 && <div className="error-box">{t("Tiene")} {eur(c.overdue)} {t("vencidos sin pagar. Según contrato, no puede solicitar botaduras hasta ponerse al corriente.")}</div>}
      {c.infractions_leves >= 2 && <div className="warn-box">{c.infractions_leves} {t("infracciones leves esta temporada. A la tercera, el contrato permite la rescisión y expulsión (cláusula 7).")}</div>}
      <div className="stats">
        <div className="stat"><span className="stat-label">{t("Pendiente de cobro")} <Info k="ficha.pending" /></span><strong style={{ color: pending > 0 ? 'var(--bad)' : undefined }}>{eur(pending)}</strong></div>
        <div className="stat"><span className="stat-label">{t("Embarcaciones")} <Info k="ficha.boats" /></span><strong>{c.boats.filter((b) => b.active).length}</strong></div>
        <div className="stat"><span className="stat-label">{t("Botaduras (últimas 30)")} <Info k="ficha.launches" /></span><strong>{c.launches.filter((l) => l.status === 'finalizada').length}</strong></div>
        <div className="stat"><span className="stat-label">{t("Incidencias")} <Info k="ficha.incidents" /></span><strong>{c.incidents.length}</strong></div>
      </div>
      <div className="tabs">
        {[['datos', t("Datos y documentos")], ['barcos', t("Embarcaciones")], ['autorizados', t("Autorizados ({0})", c.authorized.filter((a) => a.state !== 'revocada').length)], ['contratos', t("Contratos")], ['cobros', t("Cargos y pagos")], ['incidencias', t("Incidencias")], ['botaduras', t("Botaduras")]].map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
        <Info k="ficha.tabs" />
      </div>

      {tab === 'datos' && (
        <div className="grid-2">
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><h3>{t("Datos personales")}</h3><button className="link" onClick={() => setModal({ t: 'client' })}>{t("Editar")}</button></div>
            <dl className="kv">
              <dt>DNI</dt><dd>{c.dni || '—'}</dd>
              <dt>{t("Teléfono")}</dt><dd>{c.phone || '—'}</dd>
              <dt>Email</dt><dd>{c.email || '—'}</dd>
              <dt>{t("Dirección")}</dt><dd>{c.address || '—'}</dd>
              <dt>{t("Emergencia")}</dt><dd>{[c.emergency1, c.emergency2].filter(Boolean).join(' / ') || '—'}</dd>
              <dt>{t("Forma de pago")}</dt><dd>{PAYMENT_METHODS[c.payment_method] || '—'} {c.iban && <small>· {c.iban}</small>}</dd>
              <dt>{t("Comunicaciones")}</dt><dd>{[c.comm_email && 'Email', c.comm_whatsapp && 'WhatsApp'].filter(Boolean).join(', ') || '—'}</dd>
              <dt>{t("Notas")}</dt><dd>{c.notes || '—'}</dd>
            </dl>
            {user.role === 'admin' && c.active ? <button className="btn danger small" style={{ marginTop: 14 }} onClick={removeClient}>{t("Dar de baja")}</button> : null}
          </div>
          <div className="card">
            <DocStatus docs={{ missing: c.boats.flatMap((b) => b.active ? b.docs.missing : []), expired: c.boats.flatMap((b) => b.active ? b.docs.expired : []), expiring: [] }} />
            <div style={{ height: 12 }} />
            <DocumentsPanel owner="client" id={c.id} title={t("Documentos del propietario (DNI, licencia…)")} onChange={reload} />
          </div>
        </div>
      )}

      {tab === 'barcos' && (
        <>
          <div className="toolbar"><button className="btn primary" onClick={() => setModal({ t: 'boat', boat: { client_id: c.id, brand: 'Yamaha', winter_state: 'desinvernada' } })}>{t("+ Añadir embarcación")}</button></div>
          {c.boats.length === 0 ? <Empty>{t("Sin embarcaciones.")}</Empty> : c.boats.map((b) => (
            <div key={b.id} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <h2>{b.brand} {b.model} {!b.active && <Badge s="cancelado">{t("Retirada")}</Badge>}</h2>
                <button className="link" onClick={() => setModal({ t: 'boat', boat: b })}>{t("Editar")}</button>
              </div>
              <dl className="kv" style={{ marginTop: 10 }}>
                <dt>{t("Plaza")}</dt><dd>{b.space_code || '—'}</dd>
                <dt>{t("Matrícula")}</dt><dd>{b.registration || '—'}</dd>
                <dt>HIN</dt><dd>{b.hin || '—'}</dd>
                <dt>{t("Nº motor")}</dt><dd>{b.engine_number || '—'}</dd>
                <dt>{t("Estado")}</dt><dd>{WINTER[b.winter_state] || '—'}</dd>
                <dt>{t("Horas")}</dt><dd>{b.hours ?? '—'}</dd>
                <dt>{t("Accesorios")}</dt><dd>{b.accessories || '—'}</dd>
                <dt>{t("Daños")}</dt><dd>{b.damages || '—'}</dd>
                <dt>{t("Valor aprox.")}</dt><dd>{b.market_value ? eur(b.market_value) : '—'}</dd>
                <dt>{t("Documentación")}</dt><dd><DocStatus docs={b.docs} /></dd>
              </dl>
              <div style={{ height: 14 }} />
              <DocumentsPanel owner="boat" id={b.id} title={t("Documentos de la embarcación (permiso, seguro…)")} onChange={reload} />
            </div>
          ))}
        </>
      )}

      {tab === 'autorizados' && (
        <>
          <div className="toolbar"><button className="btn primary" onClick={() => setModal({ t: 'auth' })}>{t("+ Autorizar a un tercero")}</button></div>
          {c.authorized.length === 0 ? <Empty>{t("Solo el titular puede usar la embarcación.")}</Empty> : (
            <div className="list">
              {c.authorized.map((a) => (
                <div key={a.id} className="auth-card click" style={{ cursor: 'pointer' }} onClick={() => setModal({ t: 'auth', auth: a })}>
                  <div className="main">
                    <b>{a.name} {a.extra ? <Badge s="info">{t("Usuario extra")}</Badge> : null}</b>
                    <small className="muted">{[a.dni, a.phone, a.relation, a.license].filter(Boolean).join(' · ')}</small><br />
                    <small className="muted">{a.boat_id ? a.boat_name : t("Todas sus embarcaciones")} {t("· desde")} {fdate(a.valid_from)} {a.valid_to ? t("hasta {0}", fdate(a.valid_to)) : t("(indefinida)")} · {a.launches} {t("botaduras")}</small>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end' }}>
                    <AuthBadge state={a.state} />
                    {a.state !== 'revocada' && <DocStatus docs={a.docs} compact />}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'contratos' && (
        <>
          <div className="toolbar"><button className="btn primary" onClick={() => setModal({ t: 'contract' })}>{t("+ Nuevo contrato")}</button></div>
          {c.contracts.length === 0 ? <Empty>{t("Sin contratos.")}</Empty> : (
            <div className="list">
              {c.contracts.map((k) => (
                <div key={k.id} className="item" style={{ flexWrap: 'wrap' }}>
                  <div className="main"><b>{t("Temporada")} {k.season} {t("· nº")} {k.number}</b><small>{t("Plaza")} {k.space_code || '—'} · {eur(k.total)} · {fdate(k.start_date)} – {fdate(k.end_date)}</small></div>
                  <Badge s={k.status} />
                  <a className="btn small" href={`/api/contracts/${k.id}/pdf`} target="_blank" rel="noreferrer">PDF</a>
                  <button className="btn small" onClick={async () => setModal({ t: 'contract', contract: await api.get(`/contracts/${k.id}`) })}>{t("Editar")}</button>
                  {k.status === 'firmado' && <button className="btn small" onClick={() => chargeContract(k)}>{t("Facturar")}</button>}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'cobros' && (
        <>
          <div className="toolbar"><button className="btn primary" onClick={() => setModal({ t: 'charge' })}>{t("+ Cargo / servicio extra")}</button></div>
          {c.charges.length === 0 ? <Empty>{t("Sin cargos.")}</Empty> : (
            <div className="list">
              {c.charges.map((ch) => (
                <div key={ch.id} className="item" style={{ flexWrap: 'wrap' }}>
                  <div className="main"><b>{ch.concept}</b><small>{ch.invoice_number || t("Sin nº factura")} · {fdate(ch.issue_date)} {t("· vence")} {fdate(ch.due_date)}</small></div>
                  <span className="num"><b>{eur(ch.amount)}</b>{ch.paid > 0 && ch.paid < ch.amount && <small><br />{t("pagado")} {eur(ch.paid)}</small>}</span>
                  <Badge s={ch.status} />
                  {['pendiente', 'parcial'].includes(ch.status) && <button className="btn small primary" onClick={() => setModal({ t: 'pay', charge: ch })}>{t("Cobrar")}</button>}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'incidencias' && (
        <>
          <div className="toolbar"><button className="btn primary" onClick={() => setModal({ t: 'incident' })}>{t("+ Nueva incidencia")}</button></div>
          {c.incidents.length === 0 ? <Empty>{t("Sin incidencias.")}</Empty> : c.incidents.map((i) => (
            <div key={i.id} className="item click" style={{ marginBottom: 8 }} onClick={() => setModal({ t: 'incident', incident: i })}>
              <div className="main"><b>{i.title}</b><small>{INCIDENT_TYPES[i.type]} · {fdate(i.date)} {i.cost ? `· ${eur(i.cost)}` : ''}</small></div>
              <Badge s={i.status} />
            </div>
          ))}
        </>
      )}

      {tab === 'botaduras' && (
        c.launches.length === 0 ? <Empty>{t("Sin botaduras registradas.")}</Empty> : (
          <div className="list">
            {c.launches.map((l) => (
              <div key={l.id} className="item">
                <div className="main"><b>{fdate(l.desired_date)} {l.desired_time}</b><small>{t("Pedida por")} {CHANNELS[l.channel] || l.channel} · {fdate(l.requested_at)} {ftime(l.requested_at)}</small></div>
                <Badge s={l.status} />
              </div>
            ))}
          </div>
        )
      )}

      {modal?.t === 'client' && <EditClient c={c} onClose={close} onSaved={() => done(t("Cliente actualizado"))} />}
      {modal?.t === 'boat' && <EditBoat boat={modal.boat} spaces={spaces.data || []} onClose={close} onSaved={() => done(t("Embarcación guardada"))} />}
      {modal?.t === 'auth' && <AuthorizedForm auth={modal.auth} clientId={c.id} boats={c.boats} onClose={close} onSaved={() => done(t("Autorización guardada"))} />}
      {modal?.t === 'contract' && <ContractEditor contract={modal.contract} clientId={c.id} onClose={close} onSaved={() => done(t("Contrato guardado"))} />}
      {modal?.t === 'charge' && <ChargeForm clientId={c.id} onClose={close} onSaved={() => done(t("Cargo añadido"))} />}
      {modal?.t === 'pay' && <PaymentForm charge={modal.charge} onClose={close} onSaved={() => done(t("Cobro registrado"))} />}
      {modal?.t === 'incident' && <IncidentForm incident={modal.incident} clientId={c.id} onClose={close} onSaved={() => done(t("Incidencia guardada"))} />}
    </>
  );
}

function EditClient({ c, onClose, onSaved }) {
  const [f, setF] = useState(c);
  const [err, setErr] = useState('');
  const save = async () => { try { await api.put(`/clients/${c.id}`, f); onSaved(); } catch (e) { setErr(e.message); } };
  return (
    <Modal wide title={t("Editar cliente")} onClose={onClose} footer={<><button className="btn" onClick={onClose}>{t("Cancelar")}</button><button className="btn primary" onClick={save}>{t("Guardar")}</button></>}>
      <ErrorBox error={err} />
      <div className="form-grid"><ClientFields f={f} set={setF} /></div>
    </Modal>
  );
}

function EditBoat({ boat, spaces, onClose, onSaved }) {
  const [f, setF] = useState(boat);
  const [err, setErr] = useState('');
  const save = async () => {
    try { if (boat.id) await api.put(`/boats/${boat.id}`, f); else await api.post('/boats', f); onSaved(); }
    catch (e) { setErr(e.message); }
  };
  const retire = async () => { if (window.confirm(t("¿Retirar la embarcación y liberar la plaza?"))) { await api.del(`/boats/${boat.id}`); onSaved(); } };
  return (
    <Modal wide title={boat.id ? t("Editar embarcación") : t("Nueva embarcación")} onClose={onClose}
      footer={<>{boat.id && boat.active ? <button className="btn danger" onClick={retire}>{t("Retirar")}</button> : null}<button className="btn" onClick={onClose}>{t("Cancelar")}</button><button className="btn primary" onClick={save}>{t("Guardar")}</button></>}>
      <ErrorBox error={err} />
      <div className="form-grid"><BoatFields f={f} set={setF} spaces={spaces} /></div>
    </Modal>
  );
}
