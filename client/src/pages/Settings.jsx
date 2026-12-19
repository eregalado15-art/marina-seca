import { useState, useEffect } from 'react';
import { DEFAULT_PHASES, parsePhases, phaseIndexOn, nowAt, TZ } from '../../../shared/schedule.js';
import { publicInfo } from '../api.js';
import { api, eur, fdate, ftime } from '../api.js';
import { useData, Modal, Field, ErrorBox, Loading, useToast, Badge, Info } from '../ui.jsx';
import { useAuth } from '../App.jsx';
import { t, L, locale, lang } from '../i18n.js';

export default function Settings() {
  const user = useAuth();
  const [tab, setTab] = useState(user.role === 'admin' ? 'empresa' : 'cuenta');
  const tabs = user.role === 'admin'
    ? [['empresa', t("Empresa")], ['portada', t("Portada y horarios")], ['tarifas', t("Tarifas y servicios")], ['contrato', t("Texto del contrato")], ['usuarios', t("Usuarios")], ['cuenta', t("Mi cuenta")]]
    : [['portada', t("Portada y horarios")], ['cuenta', t("Mi cuenta")]];
  return (
    <>
      <div className="page-head"><h1>{t("Ajustes")}</h1></div>
      <div className="tabs">{tabs.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}{user.role === 'admin' && <><Info k="ajustes.products" /><Info k="ajustes.users" /></>}</div>
      {tab === 'empresa' && <Company />}
      {tab === 'portada' && <PublicSettings admin={user.role === 'admin'} />}
      {tab === 'tarifas' && <Products />}
      {tab === 'contrato' && <ContractText />}
      {tab === 'usuarios' && <Users />}
      {tab === 'cuenta' && <Account />}
    </>
  );
}

function useSettingsForm() {
  const { data } = useData(() => api.get('/settings'));
  const [f, setF] = useState(null);
  useEffect(() => { if (data) setF(data); }, [data]);
  return [f, setF];
}

function Company() {
  const toast = useToast();
  const [f, setF] = useSettingsForm();
  if (!f) return <Loading />;
  const fld = (k) => ({ value: f[k] ?? '', onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  const save = async () => { await api.put('/settings', f); toast(t("Ajustes guardados")); };
  const logo = (e) => {
    const file = e.target.files[0]; if (!file) return;
    const r = new FileReader(); r.onload = () => setF({ ...f, logo: r.result }); r.readAsDataURL(file);
  };
  return (
    <div className="card">
      <div className="form-grid">
        <h3>{t("Datos del depositario (aparecen en el contrato)")} <Info k="ajustes.company" /></h3>
        <Field label={t("Razón social")}><input {...fld('company_name')} /></Field>
        <Field label="CIF"><input {...fld('company_cif')} /></Field>
        <Field label={t("Dirección social")} span={2}><input {...fld('company_address')} /></Field>
        <Field label={t("Dirección de la marina seca")} span={2}><input {...fld('marina_address')} /></Field>
        <Field label={t("Email de contacto")}><input {...fld('company_email')} /></Field>
        <Field label={t("Lugar de firma del contrato")}><input {...fld('contract_city')} /></Field>
        <Field label={t("Logo del contrato")} span={2}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <img src={f.logo || '/api/settings/logo'} alt={t("Logo")} style={{ height: 44, maxWidth: 180, objectFit: 'contain', background: '#fff', border: '1px solid var(--line)', borderRadius: 8, padding: 4 }} />
            <input type="file" accept="image/png,image/jpeg" onChange={logo} />
          </div>
        </Field>
        <h3>{t("Funcionamiento")}</h3>
        <Field info="ajustes.season" label={t("Temporada actual")}><input type="number" {...fld('season')} /></Field>
        <Field info="ajustes.included" label={t("Usuarios autorizados incluidos")}><input type="number" {...fld('included_users')} /></Field>
        <Field info="ajustes.overdue" label={t("Días de deuda para incumplimiento grave")}><input type="number" {...fld('overdue_days')} /></Field>
        <h3>{t("Estado del mar")}</h3>
        <Field info="ajustes.coords" label={t("Latitud de la marina")} hint={t("Se usa si el móvil no da su GPS")}><input {...fld('marina_lat')} /></Field>
        <Field label={t("Longitud de la marina")}><input {...fld('marina_lon')} /></Field>
        <Field info="ajustes.thresholds" label={t("Precaución con viento desde (nudos)")}><input type="number" {...fld('wx_wind_caution_kn')} /></Field>
        <Field label={t("No recomendable con viento desde (nudos)")}><input type="number" {...fld('wx_wind_nogo_kn')} /></Field>
        <Field label={t("No recomendable con rachas desde (nudos)")}><input type="number" {...fld('wx_gust_nogo_kn')} /></Field>
        <Field label={t("Precaución con olas desde (m)")}><input type="number" step="0.1" {...fld('wx_wave_caution_m')} /></Field>
        <Field label={t("No recomendable con olas desde (m)")}><input type="number" step="0.1" {...fld('wx_wave_nogo_m')} /></Field>
        <Field info="ajustes.apikey" label={t("Clave API comercial de Open-Meteo")} hint={t("Necesaria para uso comercial. Vacío = API gratuita (solo uso no comercial)")}><input {...fld('weather_api_key')} autoComplete="off" /></Field>
      </div>
      <div style={{ marginTop: 16 }}><button className="btn primary" onClick={save}>{t("Guardar")}</button></div>
    </div>
  );
}

function ContractText() {
  const toast = useToast();
  const [f, setF] = useSettingsForm();
  if (!f) return <Loading />;
  const save = async () => { await api.put('/settings', { contract_clauses: f.contract_clauses, contract_schedule: f.contract_schedule }); toast(t("Texto del contrato guardado")); };
  return (
    <div className="card">
      <p className="muted" style={{ marginTop: 0, fontSize: '.9rem' }}>
        {t("Formato: una línea en blanco separa párrafos;")} <code>## Título</code> {t("para cada cláusula;")} <code>- texto</code> {t("para viñetas;")} <code>**negrita**</code>{t(". Variables:")} <code>{'{{EMPRESA}}'}</code>, <code>{'{{CIF}}'}</code>, <code>{'{{DOMICILIO}}'}</code>, <code>{'{{EMAIL_EMPRESA}}'}</code>, <code>{'{{HORARIOS}}'}</code> {t("(inserta los horarios) y")} <code>{'{{OTROS_PRECIOS}}'}</code> {t("(tabla con los servicios puntuales de Tarifas).")}
      </p>
      <Field label={t("Horarios")}><textarea value={f.contract_schedule || ''} onChange={(e) => setF({ ...f, contract_schedule: e.target.value })} style={{ minHeight: 180, fontFamily: 'ui-monospace, monospace', fontSize: '.85rem' }} /></Field>
      <div style={{ height: 12 }} />
      <Field info="ajustes.clauses" label={t("Cláusulas")}><textarea value={f.contract_clauses || ''} onChange={(e) => setF({ ...f, contract_clauses: e.target.value })} style={{ minHeight: 420, fontFamily: 'ui-monospace, monospace', fontSize: '.85rem' }} /></Field>
      <div style={{ marginTop: 16, display: 'flex', gap: 8 }}>
        <button className="btn primary" onClick={save}>{t("Guardar")}</button>
        <a className="btn" href="/api/contract-template.pdf" target="_blank" rel="noreferrer">{t("Ver contrato en blanco")}</a>
      </div>
    </div>
  );
}

const CATS = L({ plan: "Planes de pupilaje", extra: "Servicios de temporada", puntual: "Servicios puntuales y penalizaciones" });
function Products() {
  const toast = useToast();
  const { data, reload } = useData(() => api.get('/products'));
  const [edit, setEdit] = useState(null);
  if (!data) return <Loading />;
  return (
    <>
      <div className="toolbar"><button className="btn primary" onClick={() => setEdit({ category: 'puntual', name: '', price: 0, unit: 'unidad', vat_included: 1, active: 1 })}>{t("+ Nuevo producto o servicio")}</button></div>
      {Object.entries(CATS).map(([cat, label]) => (
        <div className="card" key={cat}>
          <h3>{label}</h3>
          <div className="table-wrap">
            <table>
              <tbody>
                {data.filter((p) => p.category === cat).map((p) => (
                  <tr key={p.id} className="click" onClick={() => setEdit(p)}>
                    <td><b>{p.name}</b> {!p.active && <Badge s="cancelado">{t("Inactivo")}</Badge>}<br /><small>{p.description}</small></td>
                    <td className="num">{eur(p.price)}<br /><small>/{p.unit} {p.vat_included ? t("IVA incl.") : t("+ IVA")}</small></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
      {edit && <ProductForm p={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); toast(t("Tarifa guardada")); }} />}
    </>
  );
}

function ProductForm({ p, onClose, onSaved }) {
  const [f, setF] = useState(p);
  const [err, setErr] = useState('');
  const fld = (k, type = 'text') => ({ value: f[k] ?? '', type, onChange: (e) => setF({ ...f, [k]: type === 'number' ? Number(e.target.value) : e.target.value }) });
  const save = async () => { try { p.id ? await api.put(`/products/${p.id}`, f) : await api.post('/products', f); onSaved(); } catch (e) { setErr(e.message); } };
  return (
    <Modal title={p.id ? t("Editar tarifa") : t("Nueva tarifa")} onClose={onClose} footer={<><button className="btn" onClick={onClose}>{t("Cancelar")}</button><button className="btn primary" disabled={!f.name} onClick={save}>{t("Guardar")}</button></>}>
      <ErrorBox error={err} />
      <div className="form-grid">
        <Field label={t("Nombre")} span={2}><input {...fld('name')} /></Field>
        <Field label={t("Tipo")}><select {...fld('category')}>{Object.entries(CATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label={t("Precio (€)")}><input step="0.01" {...fld('price', 'number')} /></Field>
        <Field label={t("Unidad")}><select {...fld('unit')}>{['año', 'temporada', 'mes', 'día', 'hora', 'unidad'].map((u) => <option key={u}>{u}</option>)}</select></Field>
        <label className="check"><input type="checkbox" checked={!!f.vat_included} onChange={(e) => setF({ ...f, vat_included: e.target.checked ? 1 : 0 })} /> {t("IVA incluido")}</label>
        <Field label={t("Descripción (sale en el contrato)")} span={2}><textarea {...fld('description')} /></Field>
        <label className="check"><input type="checkbox" checked={!!f.active} onChange={(e) => setF({ ...f, active: e.target.checked ? 1 : 0 })} /> {t("Activo")}</label>
      </div>
    </Modal>
  );
}

function Users() {
  const toast = useToast();
  const { data, reload } = useData(() => api.get('/users'));
  const reqs = useData(() => api.get('/password-requests'));
  const [edit, setEdit] = useState(null);
  const [link, setLink] = useState(null);
  if (!data) return <Loading />;
  const makeLink = async (u) => { const r = await api.post(`/users/${u.user_id || u.id}/reset-link`); setLink({ ...r, name: u.name }); reqs.reload(); };
  const dismiss = async (r) => { await api.post(`/password-requests/${r.id}/dismiss`); reqs.reload(); };
  return (
    <>
      {reqs.data?.length > 0 && (
        <div className="card reset-reqs">
          <h3>🔑 {t("Peticiones de recuperar contraseña")} <Info k="ajustes.resets" /></h3>
          {reqs.data.map((r) => (
            <div key={r.id} className="item">
              <div className="main"><b>{r.name}</b><small>{r.email} · {fdate(r.created_at)} {ftime(r.created_at)}</small></div>
              <button className="btn primary" onClick={() => makeLink(r)}>{t("Crear enlace")}</button>
              <button className="btn" onClick={() => dismiss(r)}>{t("Descartar")}</button>
            </div>
          ))}
        </div>
      )}
      {link && <ResetLinkModal link={link} onClose={() => setLink(null)} />}
      <div className="toolbar"><button className="btn primary" onClick={() => setEdit({ name: '', email: '', role: 'staff', password: '' })}>{t("+ Nuevo usuario")}</button></div>
      <div className="list">
        {data.map((u) => (
          <div key={u.id} className="item click" onClick={() => setEdit({ ...u, password: '' })}>
            <div className="main"><b>{u.name}</b><small>{u.email}</small></div>
            <Badge s={u.role === 'admin' ? 'info' : 'muted'}>{u.role === 'admin' ? t("Administrador") : t("Personal")}</Badge>
            {!u.active && <Badge s="cancelado">{t("Desactivado")}</Badge>}
          </div>
        ))}
      </div>
      <p className="muted" style={{ fontSize: '.88rem' }}>{t("El personal puede gestionar botaduras, clientes, contratos, cobros e incidencias. Solo los administradores cambian tarifas, plazas, ajustes y usuarios, y pueden anular o borrar.")}</p>
      {edit && <UserForm u={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); reqs.reload(); toast(t("Usuario guardado")); }} onLink={() => { const u = edit; setEdit(null); makeLink(u); }} />}
    </>
  );
}

function UserForm({ u, onClose, onSaved, onLink }) {
  const [f, setF] = useState(u);
  const [err, setErr] = useState('');
  const fld = (k, type = 'text') => ({ value: f[k] ?? '', type, onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  const save = async () => {
    try { u.id ? await api.put(`/users/${u.id}`, { ...f, password: f.password || undefined }) : await api.post('/users', f); onSaved(); }
    catch (e) { setErr(e.message); }
  };
  return (
    <Modal title={u.id ? t("Editar usuario") : t("Nuevo usuario")} onClose={onClose} footer={<><button className="btn" onClick={onClose}>{t("Cancelar")}</button><button className="btn primary" onClick={save}>{t("Guardar")}</button></>}>
      <ErrorBox error={err} />
      <div className="form-grid">
        <Field label={t("Nombre")}><input {...fld('name')} /></Field>
        <Field label="Email"><input {...fld('email', 'email')} /></Field>
        <Field label={t("Rol")}><select {...fld('role')}><option value="staff">{t("Personal")}</option><option value="admin">{t("Administrador")}</option></select></Field>
        <Field label={u.id ? t("Nueva contraseña (opcional)") : t("Contraseña")} hint={t("Mínimo 8 caracteres")}><input {...fld('password', 'password')} autoComplete="new-password" /></Field>
        {u.id && <label className="check"><input type="checkbox" checked={!!f.active} onChange={(e) => setF({ ...f, active: e.target.checked ? 1 : 0 })} /> {t("Activo")}</label>}
        {u.id && <div><button type="button" className="btn" onClick={onLink}>🔑 {t("Crear enlace para que elija contraseña")}</button><Info k="ajustes.resets" /></div>}
      </div>
    </Modal>
  );
}

function Account() {
  const toast = useToast();
  const [f, setF] = useState({ current: '', next: '' });
  const [err, setErr] = useState('');
  const save = async () => { setErr(''); try { await api.post('/auth/password', f); setF({ current: '', next: '' }); toast(t("Contraseña cambiada")); } catch (e) { setErr(e.message); } };
  return (
    <div className="card" style={{ maxWidth: 420 }}>
      <h3>{t("Cambiar contraseña")}</h3>
      <ErrorBox error={err} />
      <div className="form-grid" style={{ gridTemplateColumns: '1fr' }}>
        <Field label={t("Contraseña actual")}><input type="password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} /></Field>
        <Field label={t("Nueva contraseña")}><input type="password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} /></Field>
      </div>
      <button className="btn primary" style={{ marginTop: 14 }} onClick={save}>{t("Cambiar")}</button>
    </div>
  );
}

function ResetLinkModal({ link, onClose }) {
  const toast = useToast();
  const copy = async () => { try { await navigator.clipboard.writeText(link.link); toast(t("Enlace copiado")); } catch { /* sin portapapeles */ } };
  const msg = t("Hola {0}, con este enlace puedes elegir tu nueva contraseña de Marina seca (vale {1} h y solo una vez): {2}", link.name, link.hours, link.link);
  return (
    <Modal title={t("Enlace para {0}", link.name)} onClose={onClose} footer={<button className="btn primary" onClick={onClose}>{t("Hecho")}</button>}>
      <p className="muted" style={{ marginTop: 0 }}>{t("Pásale este enlace. Vale {0} horas y solo se puede usar una vez.", link.hours)}</p>
      <input readOnly value={link.link} onFocus={(e) => e.target.select()} style={{ width: '100%' }} />
      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        <button className="btn" onClick={copy}>📋 {t("Copiar")}</button>
        <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">WhatsApp</a>
      </div>
    </Modal>
  );
}

// ---- Portada pública: horario por temporadas (todo el personal) y datos del negocio (administradores) ----
const MONTHS_ = () => [...Array(12)].map((_, i) => new Date(Date.UTC(2024, i, 15)).toLocaleDateString(locale, { month: 'long', timeZone: 'UTC' }));
const WEEK = () => [1, 2, 3, 4, 5, 6, 7].map((d) => new Date(Date.UTC(2024, 0, d)).toLocaleDateString(locale, { weekday: lang === 'es' ? 'narrow' : 'short', timeZone: 'UTC' }));
const HALF_HOURS = [...Array(48)].map((_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);

function MonthDay({ value, onChange }) {
  const [m, d] = value.split('-');
  const months = MONTHS_();
  return (
    <span className="md-pick">
      <select value={d} onChange={(e) => onChange(`${m}-${e.target.value}`)} aria-label={t("Día")}>{[...Array(31)].map((_, i) => { const v = String(i + 1).padStart(2, '0'); return <option key={v} value={v}>{i + 1}</option>; })}</select>
      <select value={m} onChange={(e) => onChange(`${e.target.value}-${d}`)} aria-label={t("Mes")}>{months.map((n, i) => { const v = String(i + 1).padStart(2, '0'); return <option key={v} value={v}>{n}</option>; })}</select>
    </span>
  );
}

function PublicSettings({ admin }) {
  const toast = useToast();
  const [f, setF] = useSettingsForm();
  const [phases, setPhases] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { if (f && !phases) setPhases(parsePhases(f.launch_phases)); }, [f]);
  if (!f || !phases) return <Loading />;
  const fld = (k) => ({ value: f[k] ?? '', onChange: (e) => setF({ ...f, [k]: e.target.value }), disabled: !admin });
  const setP = (i, patch) => setPhases(phases.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const move = (i, d) => { const n = [...phases]; [n[i], n[i + d]] = [n[i + d], n[i]]; setPhases(n); };
  const today = nowAt(TZ).date;
  const cur = phaseIndexOn(today, phases);
  const saveSchedule = async () => {
    setErr('');
    try { await api.put('/schedule', { launch_phases: phases, launch_min_notice_hours: f.launch_min_notice_hours, confirm_minutes: f.confirm_minutes }); publicInfo(true); toast(t("Horario guardado")); }
    catch (e) { setErr(e.message); }
  };
  const savePublic = async () => {
    await api.put('/settings', { public_name: f.public_name, public_location: f.public_location, public_phone: f.public_phone, public_email: f.public_email, public_maps_url: f.public_maps_url, public_privacy: f.public_privacy });
    publicInfo(true); toast(t("Datos de la portada guardados"));
  };
  return (
    <>
      <div className="card">
        <h3>{t("Horario de botaduras por temporadas")} <Info k="ajustes.schedule" /></h3>
        <p className="muted" style={{ marginTop: 0 }}>{t("La portada resalta la fase vigente según la fecha de hoy y solo ofrece horas dentro de su horario. Si dos fases coinciden en una fecha, manda la primera de la lista.")}</p>
        <ErrorBox error={err} />
        <div className="phase-list">
          {phases.map((p, i) => (
            <div key={i} className={`phase ${i === cur ? 'on' : ''}`}>
              <div className="phase-top">
                <input className="phase-name" value={p.name} onChange={(e) => setP(i, { name: e.target.value })} aria-label={t("Nombre de la fase")} />
                {i === cur && <span className="season-tag">{t("Vigente hoy")}</span>}
                <span className="phase-tools">
                  <button type="button" className="icon-btn" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("Subir")}>↑</button>
                  <button type="button" className="icon-btn" disabled={i === phases.length - 1} onClick={() => move(i, 1)} aria-label={t("Bajar")}>↓</button>
                  <button type="button" className="icon-btn" onClick={() => setPhases(phases.filter((_, j) => j !== i))} aria-label={t("Quitar fase")}>🗑</button>
                </span>
              </div>
              <div className="phase-row">
                <span className="phase-label">{t("Fechas")}</span>
                <div className="phase-periods">
                  {p.periods.map((r, k) => (
                    <div key={k} className="phase-period">
                      {t("del")} <MonthDay value={r[0]} onChange={(v) => setP(i, { periods: p.periods.map((x, j) => (j === k ? [v, x[1]] : x)) })} />
                      {t("al")} <MonthDay value={r[1]} onChange={(v) => setP(i, { periods: p.periods.map((x, j) => (j === k ? [x[0], v] : x)) })} />
                      {p.periods.length > 1 && <button type="button" className="link" onClick={() => setP(i, { periods: p.periods.filter((_, j) => j !== k) })}>{t("quitar")}</button>}
                    </div>
                  ))}
                  <button type="button" className="link" onClick={() => setP(i, { periods: [...p.periods, ['01-01', '01-31']] })}>{t("+ otro tramo de fechas")}</button>
                </div>
              </div>
              <div className="phase-row">
                <span className="phase-label">{t("Horario")}</span>
                <span>{t("de")} <select value={p.open} onChange={(e) => setP(i, { open: e.target.value })}>{HALF_HOURS.map((h) => <option key={h}>{h}</option>)}</select> {t("a")} <select value={p.close} onChange={(e) => setP(i, { close: e.target.value })}>{HALF_HOURS.map((h) => <option key={h}>{h}</option>)}</select></span>
              </div>
              <div className="phase-row">
                <span className="phase-label">{t("Días")}</span>
                <span className="day-chips">{WEEK().map((w, k) => { const d = k + 1; const on = p.days.includes(d); return <button key={d} type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={() => setP(i, { days: on ? p.days.filter((x) => x !== d) : [...p.days, d].sort() })}>{w}</button>; })}</span>
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0 16px' }}>
          <button type="button" className="btn" onClick={() => setPhases([...phases, { name: t("Nueva fase"), periods: [['01-01', '01-31']], open: '10:00', close: '18:00', days: [1, 2, 3, 4, 5, 6, 7] }])}>{t("+ Añadir fase")}</button>
          <button type="button" className="btn" onClick={() => setPhases(DEFAULT_PHASES)}>{t("Restaurar horario del contrato")}</button>
        </div>
        <div className="form-grid">
          <Field info="ajustes.notice" label={t("Antelación mínima para botadura (horas)")}><input type="number" min="0" max="72" value={f.launch_min_notice_hours ?? ''} onChange={(e) => setF({ ...f, launch_min_notice_hours: e.target.value })} /></Field>
          <Field label={t("Plazo de confirmación telefónica (minutos)")}><input type="number" min="5" max="600" value={f.confirm_minutes ?? ''} onChange={(e) => setF({ ...f, confirm_minutes: e.target.value })} /></Field>
        </div>
        <div style={{ marginTop: 16, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn primary" onClick={saveSchedule}>{t("Guardar horario")}</button>
          <a className="btn" href="/" target="_blank" rel="noreferrer">{t("Ver portada")} ↗</a>
        </div>
      </div>
      <div className="card">
        <h3>{t("Datos de la portada")} <Info k="ajustes.public" /></h3>
        {!admin && <p className="muted" style={{ marginTop: 0 }}>{t("Solo los administradores pueden cambiar estos datos.")}</p>}
        <div className="form-grid">
          <Field label={t("Nombre comercial")}><input {...fld('public_name')} /></Field>
          <Field label={t("Teléfono de contacto")}><input {...fld('public_phone')} placeholder="+34 600 000 000" /></Field>
          <Field label={t("Ubicación")} span={2}><input {...fld('public_location')} /></Field>
          <Field label={t("Enlace al mapa (opcional)")} hint={t("Por ejemplo, el enlace de Google Maps de la marina")}><input {...fld('public_maps_url')} placeholder="https://maps.app.goo.gl/…" /></Field>
          <Field label={t("Email para privacidad")}><input type="email" {...fld('public_email')} /></Field>
          <Field label={t("Aviso de privacidad")} span={2} hint={t("Una línea en blanco separa párrafos; ## Título para cada apartado. Variables: {{NOMBRE}}, {{UBICACION}}, {{TELEFONO}}, {{EMAIL}}, {{EMPRESA}}, {{CIF}}. Revísalo con vuestro asesor legal.")}><textarea {...fld('public_privacy')} style={{ minHeight: 220 }} /></Field>
        </div>
        {admin && <div style={{ marginTop: 16, display: 'flex', gap: 8 }}><button className="btn primary" onClick={savePublic}>{t("Guardar datos")}</button><a className="btn" href="/privacidad" target="_blank" rel="noreferrer">{t("Ver aviso")} ↗</a></div>}
      </div>
    </>
  );
}
