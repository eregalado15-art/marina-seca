import { Info, LangSwitch } from '../ui.jsx';
import { useEffect, useRef, useState } from 'react';
import { api, fdate, todayISO } from '../api.js';
import { t } from '../i18n.js';

// Pantalla de acceso. Tiene dos pestañas:
//  · "Solicitar botadura": formulario público para clientes, sin login (enlace directo: /solicitar-botadura)
//  · "Acceso personal": login del equipo de la marina
export default function Login({ onLogin }) {
  const [tab, setTab] = useState(window.location.pathname.startsWith('/solicitar') ? 'request' : 'login');
  return (
    <div className="login">
      <div className="login-card">
        <div className="login-top"><h1><img src="/icon.svg" alt="" /> Marina seca</h1><LangSwitch /></div>
        <div className="login-tabs-wrap"><div className="seg login-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'request'} className={tab === 'request' ? 'on' : ''} onClick={() => setTab('request')}>{t("⚓ Solicitar botadura")}</button>
          <button type="button" role="tab" aria-selected={tab === 'login'} className={tab === 'login' ? 'on' : ''} onClick={() => setTab('login')}>{t("Acceso personal")}</button>
        </div><Info k="acceso.tabs" /></div>
        {tab === 'login' ? <LoginForm onLogin={onLogin} /> : <RequestForm />}
      </div>
    </div>
  );
}

function LoginForm({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try { onLogin(await api.post('/auth/login', { email, password })); }
    catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit}>
      <p className="muted" style={{ margin: 0 }}>{t("Accede con tu usuario")}</p>
      {err && <div className="error-box">{err}</div>}
      <label className="field"><span>Email</span><input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
      <label className="field"><span>{t("Contraseña")}</span><input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
      <button className="btn primary" disabled={busy}>{busy ? t("Entrando…") : t("Entrar")}</button>
    </form>
  );
}

const SAVED = 'botada_mis_datos';
const AVISO = t("La solicitud de botadura no implica confirmación por posibles motivos de volumen, clima, autorizaciones o motivos externos a la empresa.");
const Aviso = () => <div className="warn-box" role="note" style={{ margin: 0, textAlign: 'left' }}>⚠ {AVISO}<Info k="acceso.aviso" /></div>;
const nextHour = () => `${String(Math.min(Math.max(new Date().getHours() + 2, 9), 19)).padStart(2, '0')}:00`;

function RequestForm() {
  const saved = (() => { try { return JSON.parse(localStorage.getItem(SAVED)) || {}; } catch { return {}; } })();
  const [f, setF] = useState({ name: saved.name || '', phone: saved.phone || '', boat_ref: saved.boat_ref || '', desired_date: todayISO(), desired_time: nextHour(), notes: '', website: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [info, setInfo] = useState({ max_days_ahead: 60 });
  const shownAt = useRef(Date.now());
  useEffect(() => { api.get('/public/info').then(setInfo).catch(() => {}); }, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const maxDate = (() => { const d = new Date(); d.setDate(d.getDate() + (info.max_days_ahead || 60)); return d.toISOString().slice(0, 10); })();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      await api.post('/public/launch-request', { ...f, elapsed_ms: Date.now() - shownAt.current });
      try { localStorage.setItem(SAVED, JSON.stringify({ name: f.name, phone: f.phone, boat_ref: f.boat_ref })); } catch { /* sin almacenamiento */ }
      setDone({ ...f });
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  if (done) return (
    <div className="request-done">
      <div className="ok-big">✓</div>
      <h2>{t("Solicitud recibida")}</h2>
      <p>{t("Hemos apuntado tu petición de botadura para el")} <b>{fdate(done.desired_date)}</b> {t("a las")} <b>{done.desired_time}</b>.</p>
      <p className="muted">{t("Tu turno cuenta desde ahora. El personal de la marina la revisará y te confirmará por teléfono o WhatsApp al")} <b>{done.phone}</b>. </p>
      <Aviso />
      <button className="btn" onClick={() => { setDone(null); setF({ ...f, notes: '' }); shownAt.current = Date.now(); }}>{t("Hacer otra solicitud")}</button>
    </div>
  );

  return (
    <form onSubmit={submit}>
      <p className="muted" style={{ margin: 0 }}>{t("¿Eres cliente? Pide aquí que te preparemos la moto, sin necesidad de usuario. Se atiende por orden de petición.")}</p>
      {err && <div className="error-box">{err}</div>}
      <label className="field"><span>{t("Nombre y apellidos")}<Info k="acceso.form" /></span><input autoComplete="name" value={f.name} onChange={set('name')} required minLength={3} maxLength={80} /></label>
      <div className="login-row">
        <label className="field"><span>{t("Día")}</span><input type="date" value={f.desired_date} min={todayISO()} max={maxDate} onChange={set('desired_date')} required /></label>
        <label className="field"><span>{t("Hora")}</span><input type="time" step="900" value={f.desired_time} onChange={set('desired_time')} required /></label>
      </div>
      <label className="field"><span>{t("Teléfono")}</span><input type="tel" autoComplete="tel" inputMode="tel" value={f.phone} onChange={set('phone')} required placeholder={t("Para confirmarte la botadura")} maxLength={25} /></label>
      <label className="field"><span>{t("Matrícula o plaza")} <small className="muted">{t("(opcional)")}</small></span><input value={f.boat_ref} onChange={set('boat_ref')} maxLength={40} placeholder={t("Ej.: 7ª-BA-1-23-24 o 115")} /></label>
      <label className="field"><span>{t("Comentarios")} <small className="muted">{t("(opcional)")}</small></span><input value={f.notes} onChange={set('notes')} maxLength={300} placeholder={t("Ej.: repostar, venimos 2 personas…")} /></label>
      {/* Campo trampa anti-spam: invisible para las personas */}
      <label className="hp" aria-hidden="true">Web<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} /></label>
      <Aviso />
      <button className="btn primary" disabled={busy}>{busy ? t("Enviando…") : t("Enviar solicitud")}</button>
      <p className="muted small-print">{t("Solo el titular al corriente de pago, o una persona autorizada por él, puede pedir botadura. Usaremos estos datos únicamente para gestionar tu solicitud.")}<Info k="acceso.spam" /></p>
    </form>
  );
}
