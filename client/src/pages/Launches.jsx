import { useState } from 'react';
import { api, eur, fdate, ftime, todayISO } from '../api.js';
import { useData, usePolling, Modal, Field, Badge, ClientPicker, CHANNELS, Empty, ErrorBox, useToast , Info } from '../ui.jsx';
import { AuthBadge, DocStatus } from '../docs.jsx';
import { WeatherStrip } from '../weather.jsx';
import { t } from '../i18n.js';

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
  const web = useData(() => api.get('/web-requests'));
  usePolling(() => { reload(); web.reload(); }, 15000);
  const afterWeb = (r) => {
    reload(); upcoming.reload(); web.reload();
    if (r?.warning) toast(r.warning, 'warn'); else if (r) toast(t("Solicitud validada y añadida a la cola"));
  };
  const copyLink = async () => {
    const url = `${window.location.origin}/solicitar-botadura`;
    try { await navigator.clipboard.writeText(url); toast(t("Enlace copiado: ") + url); }
    catch { window.prompt(t("Copia este enlace para tus clientes:"), url); }
  };

  const setStatus = async (l, status, extra = {}) => {
    try { await api.put(`/launches/${l.id}`, { status, ...extra }); reload(); upcoming.reload(); }
    catch (e) { toast(e.message, 'err'); }
  };
  const noShow = (l) => {
    const pen = window.confirm(t("¿Aplicar la penalización por incomparecencia al cliente?\n\nAceptar = marcar y cobrar la penalización\nCancelar = marcar sin penalizar"));
    setStatus(l, 'no_presentado', { penalize: pen });
  };

  const active = (data || []).filter((l) => ['pendiente', 'confirmada'].includes(l.status));
  const inWater = (data || []).filter((l) => l.status === 'en_agua');
  const done = (data || []).filter((l) => !['pendiente', 'confirmada', 'en_agua'].includes(l.status));
  const today = todayISO();

  return (
    <>
      <div className="page-head">
        <h1>{t("Agenda de botaduras")}</h1>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn" onClick={copyLink} title={t("Formulario para que los clientes pidan botadura sin usuario")}>{t("🔗 Enlace para clientes")}</button> <Info k="botaduras.link" />
          <button className="btn primary" onClick={() => setShowNew(true)}>{t("+ Nueva solicitud")}</button> <Info k="botaduras.new" />
        </div>
      </div>
      {web.data?.length > 0 && <WebRequests items={web.data} onDone={afterWeb} goTo={setDate} />}
      <div className="toolbar">
        <div className="seg">
          <button className={date === today ? 'on' : ''} onClick={() => setDate(today)}>{t("Hoy")}</button>
          <button className={date === addDays(today, 1) ? 'on' : ''} onClick={() => setDate(addDays(today, 1))}>{t("Mañana")}</button>
        </div>
        <button className="btn small" onClick={() => setDate(addDays(date, -1))} aria-label={t("Día anterior")}>‹</button>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: 170 }} />
        <button className="btn small" onClick={() => setDate(addDays(date, 1))} aria-label={t("Día siguiente")}>›</button> <Info k="botaduras.days" />
        {upcoming.data?.filter((u) => u.desired_date !== date).slice(0, 5).map((u) => (
          <button key={u.desired_date} className="btn small" onClick={() => setDate(u.desired_date)}>{fdate(u.desired_date)} · {u.n}</button>
        ))}
      </div>
      <ErrorBox error={error} />
      <WeatherStrip date={date} key={date} />
      <p className="muted" style={{ marginTop: 0, fontSize: '.88rem' }}>
        {t("Se atiende por estricto orden de petición. El número indica la posición en la cola según la hora en la que se pidió.")}
      </p>

      <h3>{t("En cola (")}{active.length}) <Info k="botaduras.queue" /></h3>
      <div className="queue">
        {active.length === 0 && <Empty>{t("No hay solicitudes pendientes para")} {fdate(date)}.</Empty>}
        {active.map((l, i) => (
          <QItem key={l.id} l={l} pos={i + 1}>
            {l.status === 'pendiente' && <button className="btn small" onClick={() => setStatus(l, 'confirmada')}>{t("Confirmar aviso")}</button>}
            <button className="btn small primary" onClick={() => setStatus(l, 'en_agua')}>{t("⚓ Botar")}</button>
            <button className="btn small" onClick={() => noShow(l)}>{t("No se presentó")}</button>
            <button className="btn small danger" onClick={() => setStatus(l, 'cancelada')}>{t("Anular")}</button>
          </QItem>
        ))}
      </div>

      {inWater.length > 0 && <>
        <h3 style={{ marginTop: 20 }}>{t("En el agua (")}{inWater.length}) <Info k="botaduras.water" /></h3>
        <div className="queue">
          {inWater.map((l) => (
            <QItem key={l.id} l={l} pos="🌊">
              <button className="btn small primary" onClick={() => setStatus(l, 'finalizada')}>{t("Retirada del agua")}</button>
            </QItem>
          ))}
        </div>
      </>}

      {done.length > 0 && <>
        <h3 style={{ marginTop: 20 }}>{t("Finalizadas / anuladas (")}{done.length}) <Info k="botaduras.done" /></h3>
        <div className="queue">
          {done.map((l) => (
            <QItem key={l.id} l={l} pos="✓">
              <button className="btn small" onClick={() => setStatus(l, 'pendiente')}>{t("Reabrir")}</button>
            </QItem>
          ))}
        </div>
      </>}

      {showNew && <NewLaunch date={date} onClose={() => setShowNew(false)} onSaved={(r) => {
        setShowNew(false); reload(); upcoming.reload();
        if (r.warning) toast(r.warning, 'warn'); else toast(t("Solicitud añadida a la cola"));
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
          {l.boat_name} {l.registration && `· ${l.registration}`} {l.space_code && t("· plaza {0}", l.space_code)}
        </div>
        <div className="qmeta">
          {t("Pedida")} {fdate(l.requested_at)} {ftime(l.requested_at)} {t("por")} {CHANNELS[l.channel] || l.channel}
          {l.desired_time && t(" · quiere salir a las {0}", l.desired_time)}
          {l.launched_at && t(" · botadura {0}", ftime(l.launched_at))}
          {l.returned_at && t(" · retirada {0}", ftime(l.returned_at))}
        </div>
        <span className="who">{t("Viene")}{pos === 1 && <Info k="botaduras.who" />}: {l.authorized_name ? <>{l.authorized_name} {t("(autorizado")}{l.authorized_dni ? `, ${l.authorized_dni}` : ''}) {l.authorized_state !== 'vigente' && <AuthBadge state={l.authorized_state} />}</> : t("el titular")}</span>
        {l.notes && <div className="qmeta">📝 {l.notes}</div>}
        {l.overdue > 0 && <div className="debt-flag">{t("⚠ Debe")} {eur(l.overdue)} {t("vencidos: según contrato no puede solicitar botadura")}</div>}
      </div>
      {l.phone ? <a className="btn small" href={`tel:${l.phone}`} aria-label={t("Llamar")}>📞</a> : <span />}
      <div className="qactions">{children}</div>
    </div>
  );
}

function NewLaunch({ date, onClose, onSaved }) {
  const clients = useData(() => api.get('/clients'));
  const boats = useData(() => api.get('/boats'));
  const now = new Date();
  const [f, setF] = useState({ client_id: null, boat_id: '', desired_date: date, desired_time: `${String(Math.min(now.getHours() + 4, 19)).padStart(2, '0')}:00`, channel: 'telefono', requested_by: t("Titular"), authorized_id: null, notes: '' });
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
    <Modal title={t("Nueva solicitud de botadura")} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>{t("Cancelar")}</button><button className="btn primary" disabled={!f.client_id} onClick={save}>{t("Añadir a la cola")}</button></>}>
      <ErrorBox error={err} />
      <div className="form-grid">
        <Field label={t("Cliente")} span={2}>
          <ClientPicker clients={clients.data || []} value={f.client_id} onChange={(id) => setF({ ...f, client_id: id, boat_id: '', authorized_id: null })} autoFocus />
        </Field>
        {client?.overdue > 0 && <div className="warn-box span-2" style={{ gridColumn: '1/-1' }}>{t("Este cliente tiene")} {eur(client.overdue)} {t("vencidos. Según el contrato, solo puede pedir botadura si está al corriente de pago.")}</div>}
        {myBoats.length > 1 && (
          <Field label={t("Embarcación")} span={2}>
            <select value={f.boat_id} onChange={set('boat_id')}>
              {myBoats.map((b) => <option key={b.id} value={b.id}>{b.brand} {b.model} · {b.registration} {b.space_code && `· ${b.space_code}`}</option>)}
            </select>
          </Field>
        )}
        <Field label={t("Día")}><input type="date" value={f.desired_date} onChange={set('desired_date')} /></Field>
        <Field label={t("Hora aproximada")}><input type="time" value={f.desired_time} onChange={set('desired_time')} /></Field>
        <Field label={t("Canal")}>
          <select value={f.channel} onChange={set('channel')}>{Object.entries(CHANNELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </Field>
        <Field label={t("Quién viene a navegar")}>
          <select value={f.authorized_id || ''} onChange={(e) => setF({ ...f, authorized_id: e.target.value ? Number(e.target.value) : null })}>
            <option value="">{t("El titular")}</option>
            {(auths.data || []).filter((a) => a.state !== 'revocada').map((a) => <option key={a.id} value={a.id}>{a.name}{a.state !== 'vigente' ? ' ⚠' : ''}</option>)}
          </select>
        </Field>
        {chosen && (chosen.state !== 'vigente' || chosen.docs.missing.length || chosen.docs.expired.length) ? (
          <div className="warn-box" style={{ gridColumn: '1/-1' }}>
            <b>{chosen.name}</b>: <AuthBadge state={chosen.state} /> <DocStatus docs={chosen.docs} />
          </div>
        ) : null}
        <Field label={t("Notas")} span={2}><input value={f.notes} onChange={set('notes')} placeholder={t("Ej.: quiere la moto en el agua, repostar…")} /></Field>
      </div>
    </Modal>
  );
}

// Solicitudes llegadas por el formulario público: hay que validarlas (asignarlas a un cliente) para que entren en la cola.
function WebRequests({ items, onDone, goTo }) {
  const toast = useToast();
  const [pick, setPick] = useState(null);
  const accept = async (w, body) => {
    try { onDone(await api.post(`/web-requests/${w.id}/accept`, body)); setPick(null); goTo(w.desired_date); }
    catch (e) { toast(e.message, 'err'); }
  };
  const reject = async (w) => {
    const reason = window.prompt(t("¿Rechazar la solicitud de {0}?\nMotivo (opcional, solo para el equipo):", w.name), '');
    if (reason === null) return;
    try { await api.post(`/web-requests/${w.id}/reject`, { reason }); onDone(null); }
    catch (e) { toast(e.message, 'err'); }
  };
  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <h3 style={{ marginTop: 0 }}>{t("🌐 Solicitudes web por validar (")}{items.length}) <Info k="botaduras.web" /></h3>
      <p className="muted" style={{ marginTop: 0, fontSize: '.88rem' }}>
        {t("Llegan desde el formulario de la pantalla de acceso. Comprueba quién es y asígnala a su cliente: entrará en la cola conservando la hora en que la pidió.")}
      </p>
      <div className="queue">
        {items.map((w) => (
          <div key={w.id} className="qitem web-req">
            <span className="qpos">🌐</span>
            <div>
              <b>{w.name}</b> <Badge s="pendiente" />
              <div className="qmeta">{t("Quiere salir el")} <b>{fdate(w.desired_date)}</b> {t("a las")} <b>{w.desired_time}</b>{w.boat_ref && ` · ${w.boat_ref}`}</div>
              <div className="qmeta">{t("Pedida")} {fdate(w.created_at)} {ftime(w.created_at)} · 📞 {w.phone}</div>
              {w.notes && <div className="qmeta">📝 {w.notes}</div>}
              {w.matches.length === 0 && <div className="debt-flag">{t("No coincide con ningún cliente ni autorizado: compruébalo antes de aceptarla.")}</div>}
            </div>
            <a className="btn small" href={`tel:${w.phone}`} aria-label={t("Llamar")}>📞</a>
            <div className="qactions">
              {w.matches.map((m) => (
                <button key={`${m.client_id}-${m.authorized_id}`} className="btn small primary" onClick={() => accept(w, { client_id: m.client_id, boat_id: m.boat_id, authorized_id: m.authorized_id })}
                  title={t("Coincide por {0}", m.why.map((w) => t(w)).join(', '))}>
                  ✓ {m.authorized_id ? t("{0} (autorizado de {1})", m.authorized_name, m.client_name) : m.client_name} {t("· por")} {m.why.map((w) => t(w)).join(', ')}
                </button>
              ))}
              <button className="btn small" onClick={() => setPick(w)}>{t("Elegir cliente…")}</button>
              <button className="btn small danger" onClick={() => reject(w)}>{t("Rechazar")}</button>
            </div>
          </div>
        ))}
      </div>
      {pick && <AssignWeb w={pick} onClose={() => setPick(null)} onAccept={(body) => accept(pick, body)} />}
    </div>
  );
}

function AssignWeb({ w, onClose, onAccept }) {
  const clients = useData(() => api.get('/clients'));
  const boats = useData(() => api.get('/boats'));
  const [f, setF] = useState({ client_id: null, boat_id: '', authorized_id: null });
  const myBoats = (boats.data || []).filter((b) => b.client_id === f.client_id);
  const client = (clients.data || []).find((c) => c.id === f.client_id);
  const auths = useData(() => (f.client_id ? api.get(`/clients/${f.client_id}`).then((c) => c.authorized) : Promise.resolve([])), [f.client_id]);
  return (
    <Modal title={t("Validar solicitud de {0}", w.name)} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>{t("Cancelar")}</button><button className="btn primary" disabled={!f.client_id} onClick={() => onAccept({ ...f, boat_id: f.boat_id || myBoats[0]?.id })}>{t("Añadir a la cola")}</button></>}>
      <p className="muted" style={{ marginTop: 0 }}>{fdate(w.desired_date)} {t("a las")} {w.desired_time} · 📞 {w.phone}{w.boat_ref && ` · ${w.boat_ref}`}</p>
      <div className="form-grid">
        <Field label={t("Cliente titular")} span={2}>
          <ClientPicker clients={clients.data || []} value={f.client_id} onChange={(id) => setF({ client_id: id, boat_id: '', authorized_id: null })} autoFocus />
        </Field>
        {client?.overdue > 0 && <div className="warn-box" style={{ gridColumn: '1/-1' }}>{t("Este cliente tiene")} {eur(client.overdue)} {t("vencidos. Según el contrato, solo puede pedir botadura si está al corriente de pago.")}</div>}
        {myBoats.length > 1 && (
          <Field label={t("Embarcación")} span={2}>
            <select value={f.boat_id} onChange={(e) => setF({ ...f, boat_id: e.target.value })}>
              {myBoats.map((b) => <option key={b.id} value={b.id}>{b.brand} {b.model} · {b.registration} {b.space_code && `· ${b.space_code}`}</option>)}
            </select>
          </Field>
        )}
        {f.client_id && (
          <Field label={t("Quién viene a navegar")} span={2}>
            <select value={f.authorized_id || ''} onChange={(e) => setF({ ...f, authorized_id: e.target.value ? Number(e.target.value) : null })}>
              <option value="">{t("El titular")}</option>
              {(auths.data || []).filter((a) => a.state !== 'revocada').map((a) => <option key={a.id} value={a.id}>{a.name}{a.state !== 'vigente' ? ' ⚠' : ''}</option>)}
            </select>
          </Field>
        )}
      </div>
    </Modal>
  );
}
