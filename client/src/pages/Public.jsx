// Portada pública (la raíz de la web): solicitud de botadura sin cuenta.
// La confirmación sigue siendo humana, por teléfono: la solicitud queda «por validar» y el personal
// la casa con la ficha del cliente en Botaduras.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Info, LangSwitch } from '../ui.jsx';
import { api, fday, publicInfo } from '../api.js';
import { t, locale } from '../i18n.js';
import { DemoBanner } from '../demo.jsx';
import { nowAt, openDays, slotsFor, openState, phaseIndexOn, addDays } from '../../../shared/schedule.js';

const SAVED = 'botada_mis_datos';
const DRAFT = 'botadura_borrador';
const WD = () => [1, 2, 3, 4, 5, 6, 7].map((d) => new Date(Date.UTC(2024, 0, d)).toLocaleDateString(locale, { weekday: 'short', timeZone: 'UTC' }).replace('.', ''));

export function usePublicInfo() {
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { publicInfo().then(setInfo).catch((e) => setErr(e.message)); }, []);
  return [info, err];
}

// Encabezado con la identidad del negocio
export function PublicHeader({ info }) {
  const tel = (info?.phone || '').replace(/[^\d+]/g, '');
  return (
    <header className="pub-head">
      <div className="pub-brand">
        <img src="/icon.svg" alt="" />
        <div>
          <h1>{info?.name || 'Marina seca'}</h1>
          {info?.location && (info.maps_url
            ? <a className="pub-loc" href={info.maps_url} target="_blank" rel="noreferrer">📍 {info.location}</a>
            : <span className="pub-loc">📍 {info.location}</span>)}
        </div>
      </div>
      <div className="pub-head-side">
        <LangSwitch />
        {tel && <a className="pub-phone" href={`tel:${tel}`}>📞 {info.phone}</a>}
      </div>
      <Info k="portada.business" light />
    </header>
  );
}

export function PublicFooter({ user }) {
  return (
    <footer className="pub-foot">
      <Link to="/privacidad">{t('Aviso de privacidad')}</Link>
      <span aria-hidden="true">·</span>
      {user ? <Link to="/panel">{t('Ir al panel de gestión')} →</Link> : <Link to="/acceso" className="staff-link">{t('Acceso personal')}</Link>}
    </footer>
  );
}

const dayLabel = (iso, today) => (iso === today ? `${t('Hoy')} · ${fday(iso)}` : iso === addDays(today, 1) ? `${t('Mañana')} · ${fday(iso)}` : fday(iso));
const daysText = (days) => {
  const wd = WD();
  const set = [...days].sort();
  if (set.length === 7) return t('todos los días');
  if (set.join() === '1,2,3,4,5') return t('de lunes a viernes');
  if (set.join() === '6,7') return t('fines de semana');
  const runs = []; // agrupa días seguidos: «mar–dom»
  for (const d of set) { const last = runs[runs.length - 1]; if (last && last[1] === d - 1) last[1] = d; else runs.push([d, d]); }
  return runs.map(([a, b]) => (a === b ? wd[a - 1] : `${wd[a - 1]}–${wd[b - 1]}`)).join(', ');
};
const periodText = (r) => r.map(([a, b]) => `${a.slice(3)}/${a.slice(0, 2)} – ${b.slice(3)}/${b.slice(0, 2)}`).join(' · ');

// Horario de hoy + reglas (antelación y plazo de confirmación)
function TodayBox({ info, now }) {
  const st = openState(info.phases, now);
  const next = st.nextOpen;
  return (
    <div className="pub-today">
      <div className={`pub-open ${st.open ? 'yes' : 'no'}`}>
        <span className="dot" aria-hidden="true" />
        {st.open
          ? <span><b>{t('Abierto ahora')}</b> · {t('botaduras hoy de {0} a {1}', st.today.open, st.today.close)} <small>({st.today.phase.name})</small></span>
          : <span><b>{t('Ahora cerrado')}</b>{next && <> · {t('abrimos {0} a las {1}', next.date === now.date ? t('hoy') : fday(next.date), next.time)}</>}</span>}
        <Info k="portada.today" />
      </div>
      <ul className="pub-rules">
        <li>⏱ {t('Pide la botadura con al menos {0} h de antelación.', info.notice_hours)}</li>
        <li>📞 {t('Te confirmamos por teléfono en menos de {0} min, en horario de apertura.', info.confirm_minutes)}</li>
        {!st.open && next && <li className="pub-closed">🌙 {t('Fuera de horario: confirmaremos tu solicitud al abrir, {0} a las {1}.', next.date === now.date ? t('hoy') : fday(next.date), next.time)}</li>}
      </ul>
    </div>
  );
}

// Tabla de temporadas con la fase vigente resaltada
export function SeasonTable({ info, now }) {
  const cur = phaseIndexOn(now.date, info.phases);
  return (
    <section className="pub-card">
      <h3>{t('Horario de botaduras por temporada')} <Info k="portada.seasons" /></h3>
      <ul className="season-list">
        {info.phases.map((p, i) => (
          <li key={i} className={i === cur ? 'on' : ''}>
            <div className="season-name"><b>{p.name}</b>{i === cur && <span className="season-tag">{t('Vigente hoy')}</span>}</div>
            <div className="season-dates">{periodText(p.periods)}</div>
            <div className="season-hours">{p.days.length ? <><b>{p.open}–{p.close}</b> · {daysText(p.days)}</> : <b>{t('Cerrado')}</b>}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function PublicPage({ user }) {
  const [info, err] = usePublicInfo();
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 60e3); return () => clearInterval(id); }, []);
  useEffect(() => { document.title = info?.name ? `${t('Solicitar botadura')} · ${info.name}` : t('Solicitar botadura'); }, [info]);
  if (!info) return <div className="pub"><div className="pub-card">{err ? <div className="error-box">{err}</div> : <BrandLoader />}</div></div>;
  const now = nowAt(info.tz);
  return (
    <div className="pub">
      {info.demo && <DemoBanner />}
      <PublicHeader info={info} />
      <div className="pub-grid">
        <section className="pub-card pub-main">
          <h2>⚓ {t('Solicitar botadura')}</h2>
          <TodayBox info={info} now={now} />
          <RequestForm info={info} now={now} />
        </section>
        <aside><SeasonTable info={info} now={now} /></aside>
      </div>
      <PublicFooter user={user} />
    </div>
  );
}

export function BrandLoader() {
  return <div className="brand-loader" role="status"><img src="/icon.svg" alt="" /><span>Marina seca</span><i aria-hidden="true" /></div>;
}

const Aviso = () => (
  <div className="warn-box" role="note" style={{ margin: 0, textAlign: 'left' }}>
    ⚠ {t('La solicitud de botadura no implica confirmación por posibles motivos de volumen, clima, autorizaciones o motivos externos a la empresa.')}<Info k="acceso.aviso" />
  </div>
);

function RequestForm({ info, now }) {
  const days = useMemo(() => openDays(info.phases, now, info.notice_hours, info.max_days_ahead), [info, now.date, now.time]);
  const first = days[0] ? { date: days[0], time: slotsFor(days[0], info.phases, now, info.notice_hours).find((s) => s.ok)?.time } : null;
  const init = () => {
    const saved = (() => { try { return JSON.parse(localStorage.getItem(SAVED)) || {}; } catch { return {}; } })();
    const draft = (() => { try { return JSON.parse(sessionStorage.getItem(DRAFT)) || {}; } catch { return {}; } })();
    return { name: saved.name || '', phone: saved.phone || '', boat_ref: saved.boat_ref || '', notes: '', ...draft, desired_date: first?.date || '', desired_time: first?.time || '', website: '', ...(draft.picked ? { desired_date: draft.desired_date, desired_time: draft.desired_time } : {}) };
  };
  const [f, setF] = useState(init);
  const [picked, setPicked] = useState(!!f.picked);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const shownAt = useRef(Date.now());

  // Borrador de esta pestaña (sobrevive a cambiar de idioma)
  useEffect(() => { try { const { website, ...rest } = f; sessionStorage.setItem(DRAFT, JSON.stringify({ ...rest, picked })); } catch { /* sin almacenamiento */ } }, [f, picked]);

  // Si el día o la hora guardados ya no valen (pasó la hora, cambió el horario), vuelve al siguiente hueco
  const slots = f.desired_date ? slotsFor(f.desired_date, info.phases, now, info.notice_hours) : [];
  useEffect(() => {
    if (!first) return;
    const valid = days.includes(f.desired_date) && slots.some((s) => s.ok && s.time === f.desired_time);
    if (!valid) { setF((x) => ({ ...x, desired_date: first.date, desired_time: first.time })); setPicked(false); }
  }, [first?.date, first?.time, f.desired_date, f.desired_time]); // eslint-disable-line

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const pickDay = (e) => {
    const d = e.target.value;
    const s = slotsFor(d, info.phases, now, info.notice_hours);
    const keep = s.find((x) => x.ok && x.time === f.desired_time);
    setF({ ...f, desired_date: d, desired_time: keep ? keep.time : s.find((x) => x.ok)?.time || '' });
    setPicked(true);
  };
  const pickTime = (time) => { setF({ ...f, desired_time: time }); setPicked(true); };

  const submit = async (e) => {
    e.preventDefault();
    if (!f.desired_time) { setErr(t('Elige la hora')); return; }
    setBusy(true); setErr('');
    try {
      await api.post('/public/launch-request', { ...f, elapsed_ms: Date.now() - shownAt.current });
      try { localStorage.setItem(SAVED, JSON.stringify({ name: f.name, phone: f.phone, boat_ref: f.boat_ref })); sessionStorage.removeItem(DRAFT); } catch { /* sin almacenamiento */ }
      setDone({ ...f, state: openState(info.phases, nowAt(info.tz)) });
    } catch (e2) { setErr(e2.message); }
    finally { setBusy(false); }
  };

  if (done) {
    const st = done.state;
    return (
      <div className="request-done">
        <div className="ok-big">✓</div>
        <h2>{t('Solicitud recibida')}</h2>
        <p>{t('Hemos apuntado tu petición de botadura para el')} <b>{fday(done.desired_date)}</b> {t('a las')} <b>{done.desired_time}</b>.</p>
        <p className="muted">
          {st.open
            ? t('Tu turno cuenta desde ahora. Te llamaremos o escribiremos por WhatsApp al {0} en menos de {1} min para confirmarla.', done.phone, info.confirm_minutes)
            : t('Tu turno cuenta desde ahora. Ahora estamos cerrados: te llamaremos o escribiremos por WhatsApp al {0} al abrir, {1} a las {2}.', done.phone, st.nextOpen ? (st.nextOpen.date === nowAt(info.tz).date ? t('hoy') : fday(st.nextOpen.date)) : '', st.nextOpen?.time || '')}
        </p>
        <Aviso />
        <button className="btn" onClick={() => { setDone(null); setF({ ...f, notes: '' }); shownAt.current = Date.now(); }}>{t('Hacer otra solicitud')}</button>
      </div>
    );
  }

  if (!days.length) {
    return <div className="warn-box">{t('Ahora mismo no hay días con botaduras en los próximos {0} días. Llámanos al {1}.', info.max_days_ahead, info.phone)}</div>;
  }

  return (
    <form onSubmit={submit} className="pub-form">
      {err && <div className="error-box">{err}</div>}
      <label className="field"><span>{t('Nombre y apellidos')}<Info k="acceso.form" /></span><input autoComplete="name" value={f.name} onChange={set('name')} required minLength={3} maxLength={80} /></label>

      <div className="field">
        <span>{t('Día y hora')} <Info k="portada.slots" /></span>
        {!picked && first && <div className="slot-hint">✨ {t('Siguiente hueco orientativo: {0}, {1}. Puedes cambiarlo.', dayLabel(first.date, now.date), first.time)}</div>}
        <select value={f.desired_date} onChange={pickDay} aria-label={t('Día')}>
          {days.map((d) => <option key={d} value={d}>{dayLabel(d, now.date)}</option>)}
        </select>
        <div className="slot-grid" role="radiogroup" aria-label={t('Hora')}>
          {slots.map((s) => (
            <button key={s.time} type="button" role="radio" aria-checked={f.desired_time === s.time} disabled={!s.ok}
              className={f.desired_time === s.time ? 'on' : ''} onClick={() => pickTime(s.time)}
              title={s.ok ? '' : t('Sin la antelación mínima')}>{s.time}</button>
          ))}
        </div>
        <small className="hint">{t('Solo se muestran horas dentro del horario de ese día. Las tachadas no llegan a la antelación mínima.')}</small>
      </div>

      <label className="field"><span>{t('Teléfono')}</span>
        <input type="tel" autoComplete="tel" inputMode="tel" value={f.phone} onChange={set('phone')} required maxLength={25} placeholder="+34 612 345 678" />
        <small className="hint">{t('Con prefijo de país si no es un número español. Te confirmaremos a este número.')}</small>
      </label>
      <label className="field"><span>{t('Matrícula o plaza')} <small className="muted">{t('(opcional)')}</small></span>
        <input value={f.boat_ref} onChange={set('boat_ref')} maxLength={40} placeholder={t('Ej.: 7ª-BA-1-23-24 o 115')} />
        <small className="hint">👍 {t('Nos ayuda a localizar tu moto más rápido.')}</small>
      </label>
      <label className="field"><span>{t('Comentarios')} <small className="muted">{t('(opcional)')}</small></span>
        <textarea rows={3} value={f.notes} onChange={set('notes')} maxLength={300} placeholder={t('Ej.: repostar, venimos 2 personas…')} />
      </label>
      {/* Campo trampa anti-spam: invisible para las personas */}
      <label className="hp" aria-hidden="true">Web<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} /></label>
      <Aviso />
      <button className="btn primary big" disabled={busy}>{busy ? t('Enviando…') : t('Enviar solicitud')}</button>
      <p className="small-print">{t('Solo el titular al corriente de pago, o una persona autorizada por él, puede pedir botadura. Usaremos estos datos únicamente para gestionar tu solicitud.')} <Link to="/privacidad">{t('Aviso de privacidad')}</Link><Info k="acceso.spam" /></p>
    </form>
  );
}

// Aviso de privacidad (texto editable en Ajustes › Portada y horarios)
export function PrivacyPage({ user }) {
  const [info] = usePublicInfo();
  const [p, setP] = useState(null);
  useEffect(() => { api.get('/public/privacy').then(setP).catch(() => setP({ text: '' })); }, []);
  return (
    <div className="pub">
      <PublicHeader info={info} />
      <section className="pub-card pub-doc">
        <p><Link to="/">← {t('Volver a la solicitud de botadura')}</Link></p>
        <h2>{t('Aviso de privacidad')}</h2>
        {!p ? <BrandLoader /> : p.text.split(/\n{2,}/).map((b, i) => (b.startsWith('## ') ? <h3 key={i}>{b.slice(3)}</h3> : <p key={i}>{b}</p>))}
      </section>
      <PublicFooter user={user} />
    </div>
  );
}

