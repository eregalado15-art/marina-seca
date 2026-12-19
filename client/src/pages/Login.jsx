// Acceso del personal (/acceso) y restablecer contraseña (/restablecer?token=…).
// La portada pública con la solicitud de botadura está en Public.jsx.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Info, LangSwitch } from '../ui.jsx';
import { api } from '../api.js';
import { t, lang } from '../i18n.js';

function PasswordInput({ value, onChange, autoComplete, id }) {
  const [show, setShow] = useState(false);
  return (
    <div className="pw-wrap">
      <input id={id} type={show ? 'text' : 'password'} autoComplete={autoComplete} value={value} onChange={onChange} required />
      <button type="button" className="pw-eye" onClick={() => setShow(!show)} aria-pressed={show} aria-label={show ? t('Ocultar contraseña') : t('Mostrar contraseña')}>
        {show ? t('Ocultar') : t('Mostrar')}
      </button>
    </div>
  );
}

function Card({ title, children }) {
  return (
    <div className="login">
      <div className="login-card">
        <div className="login-top"><h1><img src="/icon.svg" alt="" /> {title}</h1><LangSwitch /></div>
        {children}
        <p className="login-back"><Link to="/">← {t('Volver a la solicitud de botadura')}</Link></p>
      </div>
    </div>
  );
}

export default function StaffLogin({ onLogin }) {
  const [view, setView] = useState('login');
  const [mode, setMode] = useState({ lock_max: 5, lock_minutes: 15, email: false });
  useEffect(() => { api.get('/auth/recovery-mode').then(setMode).catch(() => {}); }, []);
  useEffect(() => { document.title = `${t('Acceso personal')} · Marina seca`; }, []);
  return (
    <Card title={t('Acceso personal')}>
      {view === 'login' ? <LoginForm onLogin={onLogin} mode={mode} onForgot={() => setView('forgot')} /> : <ForgotForm mode={mode} onBack={() => setView('login')} />}
    </Card>
  );
}

function LoginForm({ onLogin, mode, onForgot }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try { onLogin(await api.post('/auth/login', { email, password })); }
    catch (e2) { setErr(e2.message); setLocked(/bloquead|locked/i.test(e2.message)); }
    finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit}>
      <p className="muted" style={{ margin: 0 }}>{t('Accede con tu usuario')} <Info k="acceso.staff" /></p>
      {err && <div className={locked ? 'error-box lock' : 'error-box'}>{locked ? '🔒 ' : ''}{err}</div>}
      <label className="field"><span>Email</span><input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
      <label className="field" htmlFor="pw"><span>{t('Contraseña')}</span><PasswordInput id="pw" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      <button className="btn primary big" disabled={busy}>{busy ? t('Entrando…') : t('Entrar')}</button>
      <button type="button" className="link forgot" onClick={onForgot}>{t('¿Has olvidado tu contraseña?')}</button>
      <p className="small-print">🔒 {t('Por seguridad, tras {0} intentos fallidos el acceso se bloquea {1} minutos.', mode.lock_max, mode.lock_minutes)}</p>
    </form>
  );
}

function ForgotForm({ mode, onBack }) {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try { setSent((await api.post('/auth/forgot', { email, lang })).via); }
    catch (e2) { setErr(e2.message); }
    finally { setBusy(false); }
  };
  if (sent) return (
    <div className="request-done">
      <div className="ok-big">✓</div>
      <p>{sent === 'email'
        ? t('Si ese email tiene cuenta, te hemos enviado un enlace para elegir una contraseña nueva. Caduca en 1 hora; revisa también el correo no deseado.')
        : t('Hemos avisado a la administración de la marina. Te enviarán un enlace para elegir una contraseña nueva. Si es urgente, llámales.')}</p>
      <button type="button" className="btn" onClick={onBack}>{t('Volver al acceso')}</button>
    </div>
  );
  return (
    <form onSubmit={submit}>
      <h2 className="login-sub">{t('Recuperar contraseña')}</h2>
      <p className="muted" style={{ margin: 0 }}>{mode.email
        ? t('Escribe tu email y te enviaremos un enlace para elegir una contraseña nueva.')
        : t('Escribe tu email. La administración de la marina recibirá el aviso y te enviará un enlace para elegir una contraseña nueva.')}</p>
      {err && <div className="error-box">{err}</div>}
      <label className="field"><span>Email</span><input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
      <button className="btn primary big" disabled={busy}>{busy ? t('Enviando…') : t('Enviar')}</button>
      <button type="button" className="link forgot" onClick={onBack}>← {t('Volver al acceso')}</button>
    </form>
  );
}

export function ResetPassword() {
  const token = new URLSearchParams(window.location.search).get('token') || '';
  const nav = useNavigate();
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [err, setErr] = useState('');
  const [ok, setOk] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (a !== b) { setErr(t('Las dos contraseñas no coinciden')); return; }
    try { await api.post('/auth/reset', { token, password: a }); setOk(true); }
    catch (e2) { setErr(e2.message); }
  };
  return (
    <Card title={t('Nueva contraseña')}>
      {ok ? (
        <div className="request-done">
          <div className="ok-big">✓</div>
          <p>{t('Contraseña cambiada. Ya puedes entrar con la nueva.')}</p>
          <button className="btn primary" onClick={() => nav('/acceso')}>{t('Ir al acceso')}</button>
        </div>
      ) : (
        <form onSubmit={submit}>
          {!token && <div className="error-box">{t('El enlace no es válido o ha caducado. Pide uno nuevo.')}</div>}
          {err && <div className="error-box">{err}</div>}
          <label className="field" htmlFor="pw1"><span>{t('Nueva contraseña')}</span><PasswordInput id="pw1" autoComplete="new-password" value={a} onChange={(e) => setA(e.target.value)} /><small className="hint">{t('Mínimo 8 caracteres')}</small></label>
          <label className="field" htmlFor="pw2"><span>{t('Repite la contraseña')}</span><PasswordInput id="pw2" autoComplete="new-password" value={b} onChange={(e) => setB(e.target.value)} /></label>
          <button className="btn primary big" disabled={!token}>{t('Guardar contraseña')}</button>
        </form>
      )}
    </Card>
  );
}
