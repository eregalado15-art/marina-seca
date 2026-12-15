import { useState } from 'react';
import { api, eur, fdate, ftime, todayISO } from '../api.js';
import { useData, usePolling, Modal, Field, Badge, ClientPicker, CHANNELS, Empty, ErrorBox, useToast } from '../ui.jsx';
import { AuthBadge, DocStatus } from '../docs.jsx';
import { WeatherStrip } from '../weather.jsx';

const addDays = (iso, n) => {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

export default function Launches() {
  const [date, setDate] = useState(todayISO());
  const [showNew, setShowNew] = useState(false);
  const toast = useToast();
  const { data, error, reload } = useData(() => api.get(`/launches?date=${date}`), [date]);
  const upcoming = useData(() => api.get('/launches/upcoming'), [date]);
  usePolling(reload, 15000);

  const setStatus = async (l, status, extra = {}) => {
    try { await api.put(`/launches/${l.id}`, { status, ...extra }); reload(); upcoming.reload(); }
    catch (e) { toast(e.message, 'err'); }
  };
  const noShow = (l) => {
    const pen = window.confirm('¿Aplicar la penalización por incomparecencia al cliente?\n\nAceptar = marcar y cobrar la penalización\nCancelar = marcar sin penalizar');
    setStatus(l, 'no_presentado', { penalize: pen });
  };

  const active = (data || []).filter((l) => ['pendiente', 'confirmada'].includes(l.status));
  const inWater = (data || []).filter((l) => l.status === 'en_agua');
  const done = (data || []).filter((l) => !['pendiente', 'confirmada', 'en_agua'].includes(l.status));
  const today = todayISO();

  return (
    <>
      <div className="page-head">
        <h1>Agenda de botadas</h1>
        <button className="btn primary" onClick={() => setShowNew(true)}>+ Nueva solicitud</button>
      </div>
      <div className="toolbar">
        <div className="seg">
          <button className={date === today ? 'on' : ''} onClick={() => setDate(today)}>Hoy</button>
          <button className={date === addDays(today, 1) ? 'on' : ''} onClick={() => setDate(addDays(today, 1))}>Mañana</button>
        </div>
        <button className="btn small" onClick={() => setDate(addDays(date, -1))} aria-label="Día anterior">‹</button>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: 170 }} />
        <button className="btn small" onClick={() => setDate(addDays(date, 1))} aria-label="Día siguiente">›</button>
        {upcoming.data?.filter((u) => u.desired_date !== date).slice(0, 5).map((u) => (
          <button key={u.desired_date} className="btn small" onClick={() => setDate(u.desired_date)}>{fdate(u.desired_date)} · {u.n}</button>
        ))}
      </div>
      <ErrorBox error={error} />
      <WeatherStrip date={date} key={date} />
      <p className="muted" style={{ marginTop: 0, fontSize: '.88rem' }}>
        Se atiende por estricto orden de petición. El número indica la posición en la cola según la hora en la que se pidió.
      </p>

      <h3>En cola ({active.length})</h3>
      <div className="queue">
        {active.length === 0 && <Empty>No hay solicitudes pendientes para {fdate(date)}.</Empty>}
        {active.map((l, i) => (
          <QItem key={l.id} l={l} pos={i + 1}>
            {l.status === 'pendiente' && <button className="btn small" onClick={() => setStatus(l, 'confirmada')}>Confirmar aviso</button>}
            <button className="btn small primary" onClick={() => setStatus(l, 'en_agua')}>⚓ Botar</button>
            <button className="btn small" onClick={() => noShow(l)}>No se presentó</button>
            <button className="btn small danger" onClick={() => setStatus(l, 'cancelada')}>Anular</button>
          </QItem>
        ))}
      </div>

      {inWater.length > 0 && <>
        <h3 style={{ marginTop: 20 }}>En el agua ({inWater.length})</h3>
        <div className="queue">
          {inWater.map((l) => (
            <QItem key={l.id} l={l} pos="🌊">
              <button className="btn small primary" onClick={() => setStatus(l, 'finalizada')}>Retirada del agua</button>
            </QItem>
          ))}
        </div>
      </>}

      {done.length > 0 && <>
        <h3 style={{ marginTop: 20 }}>Finalizadas / anuladas ({done.length})</h3>
        <div className="queue">
          {done.map((l) => (
            <QItem key={l.id} l={l} pos="✓">
              <button className="btn small" onClick={() => setStatus(l, 'pendiente')}>Reabrir</button>
            </QItem>
          ))}
        </div>
      </>}

      {showNew && <NewLaunch date={date} onClose={() => setShowNew(false)} onSaved={(r) => {
        setShowNew(false); reload(); upcoming.reload();
        if (r.warning) toast(r.warning, 'warn'); else toast('Solicitud añadida a la cola');
      }} />}
    </>
  );
}

function QItem({ l, pos, children }) {
  return (
    <div className={`qitem ${l.status}`}>
      <span className="qpos">{pos}</span>
      <div>
        <b>{l.client_name}</b> <Badge s={l.status} />
        <div className="qmeta">
          {l.boat_name} {l.registration && `· ${l.registration}`} {l.space_code && `· plaza ${l.space_code}`}
        </div>
        <div className="qmeta">
          Pedida {fdate(l.requested_at)} {ftime(l.requested_at)} por {CHANNELS[l.channel] || l.channel}
          {l.desired_time && ` · quiere salir a las ${l.desired_time}`}
          {l.launched_at && ` · botada ${ftime(l.launched_at)}`}
          {l.returned_at && ` · retirada ${ftime(l.returned_at)}`}
        </div>
        <span className="who">Viene: {l.authorized_name ? <>{l.authorized_name} (autorizado{l.authorized_dni ? `, ${l.authorized_dni}` : ''}) {l.authorized_state !== 'vigente' && <AuthBadge state={l.authorized_state} />}</> : 'el titular'}</span>
        {l.notes && <div className="qmeta">📝 {l.notes}</div>}
        {l.overdue > 0 && <div className="debt-flag">⚠ Debe {eur(l.overdue)} vencidos: según contrato no puede solicitar botada</div>}
      </div>
      {l.phone ? <a className="btn small" href={`tel:${l.phone}`} aria-label="Llamar">📞</a> : <span />}
      <div className="qactions">{children}</div>
    </div>
  );
}

function NewLaunch({ date, onClose, onSaved }) {
  const clients = useData(() => api.get('/clients'));
  const boats = useData(() => api.get('/boats'));
  const now = new Date();
  const [f, setF] = useState({ client_id: null, boat_id: '', desired_date: date, desired_time: `${String(Math.min(now.getHours() + 4, 19)).padStart(2, '0')}:00`, channel: 'telefono', requested_by: 'Titular', authorized_id: null, notes: '' });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const myBoats = (boats.data || []).filter((b) => b.client_id === f.client_id);
  const client = (clients.data || []).find((c) => c.id === f.client_id);
  const auths = useData(() => (f.client_id ? api.get(`/clients/${f.client_id}`).then((c) => c.authorized) : Promise.resolve([])), [f.client_id]);
  const chosen = (auths.data || []).find((a) => a.id === Number(f.authorized_id));
  const save = async () => {
    try { onSaved(await api.post('/launches', { ...f, boat_id: f.boat_id || myBoats[0]?.id })); }
    catch (e) { setErr(e.message); }
  };
  return (
    <Modal title="Nueva solicitud de botada" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={!f.client_id} onClick={save}>Añadir a la cola</button></>}>
      <ErrorBox error={err} />
      <div className="form-grid">
        <Field label="Cliente" span={2}>
          <ClientPicker clients={clients.data || []} value={f.client_id} onChange={(id) => setF({ ...f, client_id: id, boat_id: '', authorized_id: null })} autoFocus />
        </Field>
        {client?.overdue > 0 && <div className="warn-box span-2" style={{ gridColumn: '1/-1' }}>Este cliente tiene {eur(client.overdue)} vencidos. Según el contrato, solo puede pedir botada si está al corriente de pago.</div>}
        {myBoats.length > 1 && (
          <Field label="Embarcación" span={2}>
            <select value={f.boat_id} onChange={set('boat_id')}>
              {myBoats.map((b) => <option key={b.id} value={b.id}>{b.brand} {b.model} · {b.registration} {b.space_code && `· ${b.space_code}`}</option>)}
            </select>
          </Field>
        )}
        <Field label="Día"><input type="date" value={f.desired_date} onChange={set('desired_date')} /></Field>
        <Field label="Hora aproximada"><input type="time" value={f.desired_time} onChange={set('desired_time')} /></Field>
        <Field label="Canal">
          <select value={f.channel} onChange={set('channel')}>{Object.entries(CHANNELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </Field>
        <Field label="Quién viene a navegar">
          <select value={f.authorized_id || ''} onChange={(e) => setF({ ...f, authorized_id: e.target.value ? Number(e.target.value) : null })}>
            <option value="">El titular</option>
            {(auths.data || []).filter((a) => a.state !== 'revocada').map((a) => <option key={a.id} value={a.id}>{a.name}{a.state !== 'vigente' ? ' ⚠' : ''}</option>)}
          </select>
        </Field>
        {chosen && (chosen.state !== 'vigente' || chosen.docs.missing.length || chosen.docs.expired.length) ? (
          <div className="warn-box" style={{ gridColumn: '1/-1' }}>
            <b>{chosen.name}</b>: <AuthBadge state={chosen.state} /> <DocStatus docs={chosen.docs} />
          </div>
        ) : null}
        <Field label="Notas" span={2}><input value={f.notes} onChange={set('notes')} placeholder="Ej.: quiere la moto en el agua, repostar…" /></Field>
      </div>
    </Modal>
  );
}
