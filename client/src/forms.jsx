// Formularios reutilizables: cliente, embarcación, contrato, cargo/servicio extra y cobro
import { useState, useMemo } from 'react';
import { api, eur, todayISO } from './api.js';
import { Modal, Field, ErrorBox, useData, ClientPicker, PAYMENT_METHODS, INCIDENT_TYPES } from './ui.jsx';
import { t } from './i18n.js';

export const WINTER = { desinvernada: t("Sin invernar"), invernada: t("Invernada"), no_aplica: t("No aplica") };

export function ClientFields({ f, set }) {
  const fld = (k, type = 'text') => ({ value: f[k] ?? '', type, onChange: (e) => set({ ...f, [k]: e.target.value }) });
  const c = (k) => ({ type: 'checkbox', checked: !!f[k], onChange: (e) => set({ ...f, [k]: e.target.checked ? 1 : 0 }) });
  return (
    <>
      <Field label={t("Nombre *")}><input {...fld('first_name')} required /></Field>
      <Field label={t("Apellidos")}><input {...fld('last_name')} /></Field>
      <Field label={t("DNI / NIE / CIF")}><input {...fld('dni')} /></Field>
      <Field label={t("Teléfono")}><input {...fld('phone', 'tel')} /></Field>
      <Field label="Email"><input {...fld('email', 'email')} /></Field>
      <Field label={t("Tipo")}>
        <select {...fld('kind')}><option value="cliente">{t("Particular")}</option><option value="empresa">{t("Empresa")}</option><option value="propia">{t("Propia (de la marina)")}</option></select>
      </Field>
      <Field label={t("Dirección")} span={2}><input {...fld('address')} /></Field>
      <Field label={t("Contacto emergencia 1")}><input {...fld('emergency1')} placeholder={t("Nombre y teléfono")} /></Field>
      <Field label={t("Contacto emergencia 2")}><input {...fld('emergency2')} /></Field>
      <Field label={t("Forma de pago")}>
        <select {...fld('payment_method')}>{Object.entries(PAYMENT_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      </Field>
      <Field label="IBAN"><input {...fld('iban')} /></Field>
      <div className="field span-2" style={{ flexDirection: 'row', gap: 18 }}>
        <label className="check"><input {...c('comm_email')} /> {t("Comunicaciones por email")}</label>
        <label className="check"><input {...c('comm_whatsapp')} /> {t("Grupo de WhatsApp")}</label>
      </div>
      <Field label={t("Notas")} span={2}><textarea {...fld('notes')} /></Field>
    </>
  );
}

export function BoatFields({ f, set, spaces }) {
  const fld = (k, type = 'text') => ({ value: f[k] ?? '', type, onChange: (e) => set({ ...f, [k]: e.target.value }) });
  return (
    <>
      <Field label={t("Marca")}><input {...fld('brand')} list="brands" /><datalist id="brands"><option>Yamaha</option><option>Sea-Doo</option><option>Kawasaki</option></datalist></Field>
      <Field label={t("Modelo")}><input {...fld('model')} /></Field>
      <Field label={t("Matrícula")}><input {...fld('registration')} /></Field>
      <Field label={t("HIN / bastidor")}><input {...fld('hin')} /></Field>
      <Field label={t("Nº motor")}><input {...fld('engine_number')} /></Field>
      <Field label={t("Horas de navegación")}><input {...fld('hours', 'number')} /></Field>
      <Field label={t("Estado")}>
        <select {...fld('winter_state')}>{Object.entries(WINTER).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      </Field>
      <Field label={t("Valor aprox. de mercado (€)")}><input {...fld('market_value', 'number')} /></Field>
      {spaces && (
        <Field label={t("Plaza")} span={2}>
          <SpaceSelect spaces={spaces} value={f.space_id} onChange={(v) => set({ ...f, space_id: v })} current={f.space_id} />
        </Field>
      )}
      <Field label={t("Accesorios")}><input {...fld('accessories')} placeholder={t("Funda, remolque…")} /></Field>
      <Field label={t("Daños observados")}><input {...fld('damages')} /></Field>
      <Field label={t("Observaciones")} span={2}><textarea {...fld('notes')} /></Field>
    </>
  );
}

export function SpaceSelect({ spaces, value, onChange, current }) {
  const byZone = useMemo(() => {
    const m = {};
    for (const s of spaces) {
      const free = !s.boat_id && s.status === 'disponible';
      if (!free && s.id !== Number(current)) continue;
      (m[s.zone_name || t("Sin zona")] ||= []).push(s);
    }
    return m;
  }, [spaces, current]);
  return (
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
      <option value="">{t("— Sin plaza —")}</option>
      {Object.entries(byZone).map(([z, list]) => (
        <optgroup key={z} label={t("{0} ({1} libres)", z, list.length)}>
          {list.map((s) => <option key={s.id} value={s.id}>{s.code}{s.label ? ` · ${s.label}` : ''}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

// Selección de plan + extras a partir del catálogo; devuelve líneas del contrato
export function ItemsEditor({ products, items, setItems }) {
  const plans = products.filter((p) => p.category === 'plan' && p.active);
  const extras = products.filter((p) => p.category === 'extra' && p.active);
  const planItem = items.find((i) => plans.some((p) => p.id === i.product_id));
  const toggle = (p) => {
    if (items.some((i) => i.product_id === p.id)) setItems(items.filter((i) => i.product_id !== p.id));
    else setItems([...items, { product_id: p.id, description: p.name, quantity: 1, unit_price: p.price }]);
  };
  const setPlan = (id) => {
    const rest = items.filter((i) => !plans.some((p) => p.id === i.product_id));
    const p = plans.find((x) => x.id === Number(id));
    setItems(p ? [{ product_id: p.id, description: p.name, quantity: 1, unit_price: p.price }, ...rest] : rest);
  };
  const upd = (idx, k, v) => setItems(items.map((it, i) => (i === idx ? { ...it, [k]: v } : it)));
  const total = items.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.unit_price) || 0), 0);
  return (
    <div className="span-2" style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Field label={t("Plan de pupilaje")}>
        <select value={planItem?.product_id || ''} onChange={(e) => setPlan(e.target.value)}>
          <option value="">{t("— Elegir plan —")}</option>
          {plans.map((p) => <option key={p.id} value={p.id}>{p.name} · {eur(p.price)}</option>)}
        </select>
      </Field>
      <div>
        <span className="muted" style={{ fontSize: '.88rem' }}>{t("Servicios adicionales")}</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 16px', marginTop: 6 }}>
          {extras.map((p) => (
            <label key={p.id} className="check"><input type="checkbox" checked={items.some((i) => i.product_id === p.id)} onChange={() => toggle(p)} /> {p.name} ({eur(p.price)})</label>
          ))}
        </div>
      </div>
      <div className="table-wrap">
        <table className="lines">
          <thead><tr><th>{t("Concepto")}</th><th className="num">{t("Cant.")}</th><th className="num">{t("Precio")}</th><th className="num">{t("Importe")}</th><th /></tr></thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={i}>
                <td><input value={it.description} onChange={(e) => upd(i, 'description', e.target.value)} /></td>
                <td style={{ width: 70 }}><input type="number" value={it.quantity} onChange={(e) => upd(i, 'quantity', e.target.value)} /></td>
                <td style={{ width: 110 }}><input type="number" step="0.01" value={it.unit_price} onChange={(e) => upd(i, 'unit_price', e.target.value)} /></td>
                <td className="num">{eur((Number(it.quantity) || 0) * (Number(it.unit_price) || 0))}</td>
                <td><button type="button" className="icon-btn" onClick={() => setItems(items.filter((_, j) => j !== i))} aria-label={t("Quitar")}>✕</button></td>
              </tr>
            ))}
            <tr>
              <td colSpan={3}><button type="button" className="link" onClick={() => setItems([...items, { product_id: null, description: '', quantity: 1, unit_price: 0 }])}>{t("+ Línea libre (otro periodo, descuento…)")}</button></td>
              <td className="num"><b>{eur(total)}</b></td><td />
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

// Alta rápida: cliente + embarcación + plaza + contrato en un solo paso
export function QuickSignup({ onClose, onSaved }) {
  const spaces = useData(() => api.get('/spaces'));
  const products = useData(() => api.get('/products'));
  const settings = useData(() => api.get('/settings'));
  const [c, setC] = useState({ kind: 'cliente', first_name: '', comm_email: 1, payment_method: 'transferencia' });
  const [b, setB] = useState({ brand: 'Yamaha', winter_state: 'desinvernada' });
  const [items, setItems] = useState([]);
  const [withContract, setWithContract] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setErr(''); setBusy(true);
    try {
      const { id } = await api.post('/clients', { ...c, boat: { ...b, space_id: null } });
      if (withContract && items.length) {
        const cl = await api.get(`/clients/${id}`);
        const boat = cl.boats[0];
        const season = Number(settings.data?.season);
        const isTemp = items.some((i) => /temporada/i.test(i.description));
        await api.post('/contracts', {
          client_id: id, boat_id: boat?.id, space_id: b.space_id, season,
          start_date: isTemp ? `${season}-05-01` : todayISO(), end_date: isTemp ? `${season}-10-31` : `${season}-12-31`,
          payment_method: c.payment_method, items,
        });
      } else if (b.space_id) {
        const cl = await api.get(`/clients/${id}`);
        if (cl.boats[0]) await api.put(`/boats/${cl.boats[0].id}`, { space_id: b.space_id });
      }
      onSaved(id);
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };
  return (
    <Modal wide title={t("Alta rápida de cliente")} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>{t("Cancelar")}</button><button className="btn primary" disabled={!c.first_name || busy} onClick={save}>{busy ? t("Guardando…") : t("Dar de alta")}</button></>}>
      <ErrorBox error={err} />
      <div className="form-grid">
        <h3>{t("Cliente")}</h3>
        <ClientFields f={c} set={setC} />
        <h3>{t("Embarcación")}</h3>
        <BoatFields f={b} set={setB} spaces={spaces.data || []} />
        <h3>{t("Contrato")}</h3>
        <label className="check span-2" style={{ gridColumn: '1/-1' }}><input type="checkbox" checked={withContract} onChange={(e) => setWithContract(e.target.checked)} /> {t("Crear el contrato de la temporada")} {settings.data?.season} {t("(queda en borrador hasta que se firme)")}</label>
        {withContract && products.data && <ItemsEditor products={products.data} items={items} setItems={setItems} />}
      </div>
    </Modal>
  );
}

export function ContractEditor({ contract, clientId, onClose, onSaved }) {
  const clients = useData(() => api.get('/clients'));
  const boats = useData(() => api.get('/boats'));
  const spaces = useData(() => api.get('/spaces'));
  const products = useData(() => api.get('/products'));
  const settings = useData(() => api.get('/settings'));
  const season = Number(settings.data?.season) || new Date().getFullYear();
  const [f, setF] = useState(contract ? { ...contract } : { client_id: clientId || null, status: 'borrador', payment_method: 'transferencia', start_date: todayISO(), end_date: `${new Date().getFullYear()}-12-31` });
  const [items, setItems] = useState(contract?.items || []);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? (e.target.checked ? 1 : 0) : e.target.value });
  const myBoats = (boats.data || []).filter((b) => b.client_id === f.client_id);
  const save = async () => {
    setErr('');
    try {
      const body = { ...f, season: f.season || season, boat_id: f.boat_id || myBoats[0]?.id || null, items };
      if (contract) { await api.put(`/contracts/${contract.id}`, body); onSaved(contract.id); }
      else { const r = await api.post('/contracts', body); onSaved(r.id); }
    } catch (e) { setErr(e.message); }
  };
  return (
    <Modal wide title={contract ? t("Contrato {0}", contract.number) : t("Nuevo contrato")} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>{t("Cancelar")}</button><button className="btn primary" disabled={!f.client_id} onClick={save}>{t("Guardar")}</button></>}>
      <ErrorBox error={err} />
      <div className="form-grid">
        <Field label={t("Cliente")} span={2}>
          <ClientPicker clients={clients.data || []} value={f.client_id} onChange={(id) => setF({ ...f, client_id: id, boat_id: null })} />
        </Field>
        <Field label={t("Embarcación")}>
          <select value={f.boat_id || ''} onChange={(e) => setF({ ...f, boat_id: Number(e.target.value) || null })}>
            <option value="">{myBoats.length ? t("— La primera del cliente —") : t("— El cliente no tiene embarcaciones —")}</option>
            {myBoats.map((b) => <option key={b.id} value={b.id}>{b.brand} {b.model} · {b.registration}</option>)}
          </select>
        </Field>
        <Field label={t("Plaza")}>
          <SpaceSelect spaces={spaces.data || []} value={f.space_id} current={contract?.space_id} onChange={(v) => setF({ ...f, space_id: v })} />
        </Field>
        <Field label={t("Temporada")}><input type="number" value={f.season || season} onChange={set('season')} /></Field>
        <Field label={t("Estado")}>
          <select value={f.status} onChange={set('status')}>
            <option value="borrador">{t("Borrador")}</option><option value="enviado">{t("Enviado al cliente")}</option><option value="firmado">{t("Firmado")}</option><option value="finalizado">{t("Finalizado")}</option><option value="cancelado">{t("Cancelado")}</option>
          </select>
        </Field>
        <Field label={t("Inicio")}><input type="date" value={f.start_date || ''} onChange={set('start_date')} /></Field>
        <Field label={t("Fin")}><input type="date" value={f.end_date || ''} onChange={set('end_date')} /></Field>
        <Field label={t("Forma de pago")}>
          <select value={f.payment_method || ''} onChange={set('payment_method')}>{Object.entries(PAYMENT_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </Field>
        <label className="check" style={{ alignSelf: 'end' }}><input type="checkbox" checked={!!f.docs_complete} onChange={set('docs_complete')} /> {t("Documentación completa")}</label>
        {products.data && <ItemsEditor products={products.data} items={items} setItems={setItems} />}
        <Field label={t("Observaciones de facturación")} span={2}><textarea value={f.billing_notes || ''} onChange={set('billing_notes')} placeholder={t("Ej.: descuento por 2ª unidad")} /></Field>
      </div>
    </Modal>
  );
}

// Cargo libre o servicio extra puntual (repostaje, transporte, rescate…)
export function ChargeForm({ clientId, onClose, onSaved }) {
  const clients = useData(() => api.get('/clients'));
  const products = useData(() => api.get('/products'));
  const [f, setF] = useState({ client_id: clientId || null, product_id: '', concept: '', amount: '', qty: 1, issue_date: todayISO(), paid_now: false, paid_method: 'tarjeta', notes: '' });
  const [err, setErr] = useState('');
  const pick = (id) => {
    const p = (products.data || []).find((x) => x.id === Number(id));
    setF({ ...f, product_id: id, concept: p ? p.name : f.concept, amount: p ? p.price * (f.qty || 1) : f.amount });
  };
  const save = async () => {
    try { await api.post('/charges', { ...f, product_id: f.product_id || null, amount: Number(f.amount) }); onSaved(); }
    catch (e) { setErr(e.message); }
  };
  const list = (products.data || []).filter((p) => p.active);
  return (
    <Modal title={t("Nuevo cargo / servicio extra")} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>{t("Cancelar")}</button><button className="btn primary" disabled={!f.client_id || !f.concept || f.amount === ''} onClick={save}>{t("Guardar")}</button></>}>
      <ErrorBox error={err} />
      <div className="form-grid">
        {!clientId && <Field label={t("Cliente")} span={2}><ClientPicker clients={clients.data || []} value={f.client_id} onChange={(id) => setF({ ...f, client_id: id })} autoFocus /></Field>}
        <Field label={t("Servicio")} span={2}>
          <select value={f.product_id} onChange={(e) => pick(e.target.value)}>
            <option value="">{t("— Concepto libre —")}</option>
            <optgroup label={t("Servicios puntuales")}>{list.filter((p) => p.category === 'puntual').map((p) => <option key={p.id} value={p.id}>{p.name} · {eur(p.price)}/{p.unit}</option>)}</optgroup>
            <optgroup label={t("Servicios de temporada")}>{list.filter((p) => p.category === 'extra').map((p) => <option key={p.id} value={p.id}>{p.name} · {eur(p.price)}</option>)}</optgroup>
            <optgroup label={t("Planes")}>{list.filter((p) => p.category === 'plan').map((p) => <option key={p.id} value={p.id}>{p.name} · {eur(p.price)}</option>)}</optgroup>
          </select>
        </Field>
        <Field label={t("Concepto")} span={2}><input value={f.concept} onChange={(e) => setF({ ...f, concept: e.target.value })} /></Field>
        <Field label={t("Cantidad")}><input type="number" value={f.qty} onChange={(e) => {
          const q = Number(e.target.value) || 1; const p = list.find((x) => x.id === Number(f.product_id));
          setF({ ...f, qty: e.target.value, amount: p ? p.price * q : f.amount });
        }} /></Field>
        <Field label={t("Importe total (€)")}><input type="number" step="0.01" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label={t("Fecha")}><input type="date" value={f.issue_date} onChange={(e) => setF({ ...f, issue_date: e.target.value })} /></Field>
        <Field label={t("Vencimiento")} hint={t("Por defecto, 15 días")}><input type="date" value={f.due_date || ''} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></Field>
        <label className="check span-2" style={{ gridColumn: '1/-1' }}><input type="checkbox" checked={f.paid_now} onChange={(e) => setF({ ...f, paid_now: e.target.checked })} /> {t("Cobrado en el momento")}</label>
        {f.paid_now && <Field label={t("Cobrado con")}><select value={f.paid_method} onChange={(e) => setF({ ...f, paid_method: e.target.value })}>{Object.entries(PAYMENT_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>}
      </div>
    </Modal>
  );
}

export function PaymentForm({ charge, onClose, onSaved }) {
  const pending = Math.round((charge.amount - charge.paid) * 100) / 100;
  const [f, setF] = useState({ amount: pending, date: todayISO(), method: 'transferencia', reference: '' });
  const [err, setErr] = useState('');
  const hist = useData(() => api.get(`/charges/${charge.id}/payments`));
  const save = async () => {
    try { await api.post(`/charges/${charge.id}/payments`, f); onSaved(); }
    catch (e) { setErr(e.message); }
  };
  return (
    <Modal title={t("Registrar cobro")} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>{t("Cancelar")}</button><button className="btn primary" disabled={!(f.amount > 0)} onClick={save}>{t("Registrar")}</button></>}>
      <ErrorBox error={err} />
      <p style={{ marginTop: 0 }}><b>{charge.client_name}</b><br /><span className="muted">{charge.concept}</span><br />{t("Importe")} {eur(charge.amount)} {t("· pagado")} {eur(charge.paid)} · <b>{t("pendiente")} {eur(pending)}</b></p>
      <div className="form-grid">
        <Field label={t("Importe cobrado (€)")}><input type="number" step="0.01" value={f.amount} onChange={(e) => setF({ ...f, amount: Number(e.target.value) })} /></Field>
        <Field label={t("Fecha")}><input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label={t("Forma de pago")}><select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{Object.entries(PAYMENT_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label={t("Referencia")}><input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
      </div>
      {hist.data?.length > 0 && <>
        <h3 style={{ marginTop: 16 }}>{t("Cobros anteriores")}</h3>
        {hist.data.map((p) => <div key={p.id} className="muted" style={{ fontSize: '.9rem' }}>{p.date} · {eur(p.amount)} · {PAYMENT_METHODS[p.method] || p.method} {p.user_name && `· ${p.user_name}`}</div>)}
      </>}
    </Modal>
  );
}

export function IncidentForm({ incident, clientId, onClose, onSaved }) {
  const clients = useData(() => api.get('/clients'));
  const boats = useData(() => api.get('/boats'));
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const [f, setF] = useState(incident ? { ...incident, date: incident.date?.replace(' ', 'T').slice(0, 16) } : { client_id: clientId || null, type: 'accidente', status: 'abierta', date: local, title: '', description: '' });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? (e.target.checked ? 1 : 0) : e.target.value });
  const myBoats = (boats.data || []).filter((b) => b.client_id === f.client_id);
  const save = async () => {
    try {
      const body = { ...f, date: f.date?.replace('T', ' '), boat_id: f.boat_id || myBoats[0]?.id || null, cost: f.cost === '' ? null : f.cost };
      if (incident) await api.put(`/incidents/${incident.id}`, body); else await api.post('/incidents', body);
      onSaved();
    } catch (e) { setErr(e.message); }
  };
  return (
    <Modal title={incident ? t("Editar incidencia") : t("Nueva incidencia")} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>{t("Cancelar")}</button><button className="btn primary" disabled={!f.title} onClick={save}>{t("Guardar")}</button></>}>
      <ErrorBox error={err} />
      <div className="form-grid">
        <Field label={t("Tipo")}><select value={f.type} onChange={set('type')}>{Object.entries(INCIDENT_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label={t("Fecha y hora")}><input type="datetime-local" value={f.date || ''} onChange={set('date')} /></Field>
        <Field label={t("Cliente (opcional)")} span={2}><ClientPicker clients={clients.data || []} value={f.client_id} onChange={(id) => setF({ ...f, client_id: id, boat_id: null })} /></Field>
        {myBoats.length > 1 && <Field label={t("Embarcación")} span={2}><select value={f.boat_id || ''} onChange={set('boat_id')}>{myBoats.map((b) => <option key={b.id} value={b.id}>{b.brand} {b.model} · {b.registration}</option>)}</select></Field>}
        <Field label={t("Título *")} span={2}><input value={f.title} onChange={set('title')} placeholder={t("Ej.: golpe contra pantalán")} /></Field>
        <Field label={t("Descripción")} span={2}><textarea value={f.description || ''} onChange={set('description')} placeholder={t("Qué pasó, testigos, daños, fotos tomadas…")} /></Field>
        <Field label={t("Coste estimado (€)")}><input type="number" value={f.cost ?? ''} onChange={set('cost')} /></Field>
        <Field label={t("Estado")}><select value={f.status} onChange={set('status')}><option value="abierta">{t("Abierta")}</option><option value="en_curso">{t("En curso")}</option><option value="cerrada">{t("Cerrada")}</option></select></Field>
        <label className="check span-2" style={{ gridColumn: '1/-1' }}><input type="checkbox" checked={!!f.notified} onChange={set('notified')} /> {t("Notificado por escrito al cliente")}</label>
      </div>
    </Modal>
  );
}
