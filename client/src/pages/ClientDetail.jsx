import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api, eur, fdate, ftime } from '../api.js';
import { useData, Modal, Field, Badge, ErrorBox, Loading, Empty, useToast, INCIDENT_TYPES, PAYMENT_METHODS, CHANNELS } from '../ui.jsx';
import { ClientFields, BoatFields, ContractEditor, ChargeForm, PaymentForm, IncidentForm, WINTER } from '../forms.jsx';
import { useAuth } from '../App.jsx';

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
    try { await api.post(`/contracts/${k.id}/charge`, {}); done('Cargo del contrato generado'); }
    catch (e) { toast(e.message, 'err'); }
  };
  const removeClient = async () => {
    if (!window.confirm('¿Dar de baja a este cliente? Se libera su plaza y se conserva el histórico.')) return;
    await api.del(`/clients/${id}`); nav('/clientes');
  };

  return (
    <>
      <div className="page-head">
        <button className="btn small" onClick={() => nav(-1)}>‹</button>
        <h1>{c.first_name} {c.last_name} {!c.active && <Badge s="cancelado">Baja</Badge>}</h1>
        {c.phone && <a className="btn" href={`tel:${c.phone}`}>📞 Llamar</a>}
        {c.phone && <a className="btn" href={`https://wa.me/${c.phone.replace(/\D/g, '').replace(/^(?=[67])/, '34')}`} target="_blank" rel="noreferrer">WhatsApp</a>}
      </div>
      {c.overdue > 0 && <div className="error-box">Tiene {eur(c.overdue)} vencidos sin pagar. Según contrato, no puede solicitar botadas hasta ponerse al corriente.</div>}
      {c.infractions_leves >= 2 && <div className="warn-box">{c.infractions_leves} infracciones leves esta temporada. A la tercera, el contrato permite la rescisión y expulsión (cláusula 7).</div>}
      <div className="stats">
        <div className="stat"><span className="stat-label">Pendiente de cobro</span><strong style={{ color: pending > 0 ? 'var(--bad)' : undefined }}>{eur(pending)}</strong></div>
        <div className="stat"><span className="stat-label">Embarcaciones</span><strong>{c.boats.filter((b) => b.active).length}</strong></div>
        <div className="stat"><span className="stat-label">Botadas (últimas 30)</span><strong>{c.launches.filter((l) => l.status === 'finalizada').length}</strong></div>
        <div className="stat"><span className="stat-label">Incidencias</span><strong>{c.incidents.length}</strong></div>
      </div>
      <div className="tabs">
        {[['datos', 'Datos'], ['barcos', 'Embarcaciones'], ['contratos', 'Contratos'], ['cobros', 'Cargos y pagos'], ['incidencias', 'Incidencias'], ['botadas', 'Botadas']].map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === 'datos' && (
        <div className="grid-2">
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><h3>Datos personales</h3><button className="link" onClick={() => setModal({ t: 'client' })}>Editar</button></div>
            <dl className="kv">
              <dt>DNI</dt><dd>{c.dni || '—'}</dd>
              <dt>Teléfono</dt><dd>{c.phone || '—'}</dd>
              <dt>Email</dt><dd>{c.email || '—'}</dd>
              <dt>Dirección</dt><dd>{c.address || '—'}</dd>
              <dt>Emergencia</dt><dd>{[c.emergency1, c.emergency2].filter(Boolean).join(' / ') || '—'}</dd>
              <dt>Forma de pago</dt><dd>{PAYMENT_METHODS[c.payment_method] || '—'} {c.iban && <small>· {c.iban}</small>}</dd>
              <dt>Comunicaciones</dt><dd>{[c.comm_email && 'Email', c.comm_whatsapp && 'WhatsApp'].filter(Boolean).join(', ') || '—'}</dd>
              <dt>Notas</dt><dd>{c.notes || '—'}</dd>
            </dl>
            {user.role === 'admin' && c.active ? <button className="btn danger small" style={{ marginTop: 14 }} onClick={removeClient}>Dar de baja</button> : null}
          </div>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><h3>Usuarios autorizados</h3><button className="link" onClick={() => setModal({ t: 'auth' })}>+ Añadir</button></div>
            {c.authorized.length === 0 ? <p className="muted">Solo el titular.</p> : c.authorized.map((a) => (
              <div key={a.id} className="item" style={{ marginBottom: 6 }}>
                <div className="main"><b>{a.name} {a.extra ? <Badge s="info">Extra</Badge> : null}</b><small>{[a.dni, a.phone, a.relation].filter(Boolean).join(' · ')}</small></div>
                <button className="icon-btn" aria-label="Quitar" onClick={async () => { await api.del(`/authorized/${a.id}`); reload(); }}>✕</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'barcos' && (
        <>
          <div className="toolbar"><button className="btn primary" onClick={() => setModal({ t: 'boat', boat: { client_id: c.id, brand: 'Yamaha', winter_state: 'desinvernada' } })}>+ Añadir embarcación</button></div>
          {c.boats.length === 0 ? <Empty>Sin embarcaciones.</Empty> : c.boats.map((b) => (
            <div key={b.id} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <h2>{b.brand} {b.model} {!b.active && <Badge s="cancelado">Retirada</Badge>}</h2>
                <button className="link" onClick={() => setModal({ t: 'boat', boat: b })}>Editar</button>
              </div>
              <dl className="kv" style={{ marginTop: 10 }}>
                <dt>Plaza</dt><dd>{b.space_code || '—'}</dd>
                <dt>Matrícula</dt><dd>{b.registration || '—'}</dd>
                <dt>HIN</dt><dd>{b.hin || '—'}</dd>
                <dt>Nº motor</dt><dd>{b.engine_number || '—'}</dd>
                <dt>Estado</dt><dd>{WINTER[b.winter_state] || '—'}</dd>
                <dt>Horas</dt><dd>{b.hours ?? '—'}</dd>
                <dt>Accesorios</dt><dd>{b.accessories || '—'}</dd>
                <dt>Daños</dt><dd>{b.damages || '—'}</dd>
                <dt>Valor aprox.</dt><dd>{b.market_value ? eur(b.market_value) : '—'}</dd>
              </dl>
            </div>
          ))}
        </>
      )}

      {tab === 'contratos' && (
        <>
          <div className="toolbar"><button className="btn primary" onClick={() => setModal({ t: 'contract' })}>+ Nuevo contrato</button></div>
          {c.contracts.length === 0 ? <Empty>Sin contratos.</Empty> : (
            <div className="list">
              {c.contracts.map((k) => (
                <div key={k.id} className="item" style={{ flexWrap: 'wrap' }}>
                  <div className="main"><b>Temporada {k.season} · nº {k.number}</b><small>Plaza {k.space_code || '—'} · {eur(k.total)} · {fdate(k.start_date)} – {fdate(k.end_date)}</small></div>
                  <Badge s={k.status} />
                  <a className="btn small" href={`/api/contracts/${k.id}/pdf`} target="_blank" rel="noreferrer">PDF</a>
                  <button className="btn small" onClick={async () => setModal({ t: 'contract', contract: await api.get(`/contracts/${k.id}`) })}>Editar</button>
                  {k.status === 'firmado' && <button className="btn small" onClick={() => chargeContract(k)}>Facturar</button>}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'cobros' && (
        <>
          <div className="toolbar"><button className="btn primary" onClick={() => setModal({ t: 'charge' })}>+ Cargo / servicio extra</button></div>
          {c.charges.length === 0 ? <Empty>Sin cargos.</Empty> : (
            <div className="list">
              {c.charges.map((ch) => (
                <div key={ch.id} className="item" style={{ flexWrap: 'wrap' }}>
                  <div className="main"><b>{ch.concept}</b><small>{ch.invoice_number || 'Sin nº factura'} · {fdate(ch.issue_date)} · vence {fdate(ch.due_date)}</small></div>
                  <span className="num"><b>{eur(ch.amount)}</b>{ch.paid > 0 && ch.paid < ch.amount && <small><br />pagado {eur(ch.paid)}</small>}</span>
                  <Badge s={ch.status} />
                  {['pendiente', 'parcial'].includes(ch.status) && <button className="btn small primary" onClick={() => setModal({ t: 'pay', charge: ch })}>Cobrar</button>}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'incidencias' && (
        <>
          <div className="toolbar"><button className="btn primary" onClick={() => setModal({ t: 'incident' })}>+ Nueva incidencia</button></div>
          {c.incidents.length === 0 ? <Empty>Sin incidencias.</Empty> : c.incidents.map((i) => (
            <div key={i.id} className="item click" style={{ marginBottom: 8 }} onClick={() => setModal({ t: 'incident', incident: i })}>
              <div className="main"><b>{i.title}</b><small>{INCIDENT_TYPES[i.type]} · {fdate(i.date)} {i.cost ? `· ${eur(i.cost)}` : ''}</small></div>
              <Badge s={i.status} />
            </div>
          ))}
        </>
      )}

      {tab === 'botadas' && (
        c.launches.length === 0 ? <Empty>Sin botadas registradas.</Empty> : (
          <div className="list">
            {c.launches.map((l) => (
              <div key={l.id} className="item">
                <div className="main"><b>{fdate(l.desired_date)} {l.desired_time}</b><small>Pedida por {CHANNELS[l.channel] || l.channel} · {fdate(l.requested_at)} {ftime(l.requested_at)}</small></div>
                <Badge s={l.status} />
              </div>
            ))}
          </div>
        )
      )}

      {modal?.t === 'client' && <EditClient c={c} onClose={close} onSaved={() => done('Cliente actualizado')} />}
      {modal?.t === 'boat' && <EditBoat boat={modal.boat} spaces={spaces.data || []} onClose={close} onSaved={() => done('Embarcación guardada')} />}
      {modal?.t === 'auth' && <AddAuthorized clientId={c.id} onClose={close} onSaved={() => done('Usuario autorizado añadido')} />}
      {modal?.t === 'contract' && <ContractEditor contract={modal.contract} clientId={c.id} onClose={close} onSaved={() => done('Contrato guardado')} />}
      {modal?.t === 'charge' && <ChargeForm clientId={c.id} onClose={close} onSaved={() => done('Cargo añadido')} />}
      {modal?.t === 'pay' && <PaymentForm charge={modal.charge} onClose={close} onSaved={() => done('Cobro registrado')} />}
      {modal?.t === 'incident' && <IncidentForm incident={modal.incident} clientId={c.id} onClose={close} onSaved={() => done('Incidencia guardada')} />}
    </>
  );
}

function EditClient({ c, onClose, onSaved }) {
  const [f, setF] = useState(c);
  const [err, setErr] = useState('');
  const save = async () => { try { await api.put(`/clients/${c.id}`, f); onSaved(); } catch (e) { setErr(e.message); } };
  return (
    <Modal wide title="Editar cliente" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={save}>Guardar</button></>}>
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
  const retire = async () => { if (window.confirm('¿Retirar la embarcación y liberar la plaza?')) { await api.del(`/boats/${boat.id}`); onSaved(); } };
  return (
    <Modal wide title={boat.id ? 'Editar embarcación' : 'Nueva embarcación'} onClose={onClose}
      footer={<>{boat.id && boat.active ? <button className="btn danger" onClick={retire}>Retirar</button> : null}<button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={save}>Guardar</button></>}>
      <ErrorBox error={err} />
      <div className="form-grid"><BoatFields f={f} set={setF} spaces={spaces} /></div>
    </Modal>
  );
}

function AddAuthorized({ clientId, onClose, onSaved }) {
  const [f, setF] = useState({ client_id: clientId, name: '', extra: 0 });
  const t = (k) => ({ value: f[k] || '', onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  const save = async () => { await api.post('/authorized', f); onSaved(); };
  return (
    <Modal title="Usuario autorizado" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={!f.name} onClick={save}>Añadir</button></>}>
      <div className="form-grid">
        <Field label="Nombre y apellidos" span={2}><input {...t('name')} /></Field>
        <Field label="DNI"><input {...t('dni')} /></Field>
        <Field label="Teléfono"><input {...t('phone')} /></Field>
        <Field label="Relación con el titular"><input {...t('relation')} /></Field>
        <label className="check"><input type="checkbox" checked={!!f.extra} onChange={(e) => setF({ ...f, extra: e.target.checked ? 1 : 0 })} /> Usuario extra (de pago)</label>
      </div>
    </Modal>
  );
}
