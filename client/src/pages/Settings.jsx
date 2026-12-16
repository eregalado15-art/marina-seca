import { useState, useEffect } from 'react';
import { api, eur } from '../api.js';
import { useData, Modal, Field, ErrorBox, Loading, useToast, Badge, Info } from '../ui.jsx';
import { useAuth } from '../App.jsx';

export default function Settings() {
  const user = useAuth();
  const [tab, setTab] = useState(user.role === 'admin' ? 'empresa' : 'cuenta');
  const tabs = user.role === 'admin'
    ? [['empresa', 'Empresa'], ['tarifas', 'Tarifas y servicios'], ['contrato', 'Texto del contrato'], ['usuarios', 'Usuarios'], ['cuenta', 'Mi cuenta']]
    : [['cuenta', 'Mi cuenta']];
  return (
    <>
      <div className="page-head"><h1>Ajustes</h1></div>
      <div className="tabs">{tabs.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}{user.role === 'admin' && <><Info k="ajustes.products" /><Info k="ajustes.users" /></>}</div>
      {tab === 'empresa' && <Company />}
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
  const t = (k) => ({ value: f[k] ?? '', onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  const save = async () => { await api.put('/settings', f); toast('Ajustes guardados'); };
  const logo = (e) => {
    const file = e.target.files[0]; if (!file) return;
    const r = new FileReader(); r.onload = () => setF({ ...f, logo: r.result }); r.readAsDataURL(file);
  };
  return (
    <div className="card">
      <div className="form-grid">
        <h3>Datos del depositario (aparecen en el contrato) <Info k="ajustes.company" /></h3>
        <Field label="Razón social"><input {...t('company_name')} /></Field>
        <Field label="CIF"><input {...t('company_cif')} /></Field>
        <Field label="Dirección social" span={2}><input {...t('company_address')} /></Field>
        <Field label="Dirección de la marina seca" span={2}><input {...t('marina_address')} /></Field>
        <Field label="Email de contacto"><input {...t('company_email')} /></Field>
        <Field label="Lugar de firma del contrato"><input {...t('contract_city')} /></Field>
        <Field label="Logo del contrato" span={2}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <img src={f.logo || '/api/settings/logo'} alt="Logo" style={{ height: 44, maxWidth: 180, objectFit: 'contain', background: '#fff', border: '1px solid var(--line)', borderRadius: 8, padding: 4 }} />
            <input type="file" accept="image/png,image/jpeg" onChange={logo} />
          </div>
        </Field>
        <h3>Funcionamiento</h3>
        <Field info="ajustes.season" label="Temporada actual"><input type="number" {...t('season')} /></Field>
        <Field info="ajustes.included" label="Usuarios autorizados incluidos"><input type="number" {...t('included_users')} /></Field>
        <Field info="ajustes.overdue" label="Días de deuda para incumplimiento grave"><input type="number" {...t('overdue_days')} /></Field>
        <Field info="ajustes.notice" label="Antelación mínima para botadura (horas)"><input type="number" {...t('launch_min_notice_hours')} /></Field>
        <h3>Estado del mar</h3>
        <Field info="ajustes.coords" label="Latitud de la marina" hint="Se usa si el móvil no da su GPS"><input {...t('marina_lat')} /></Field>
        <Field label="Longitud de la marina"><input {...t('marina_lon')} /></Field>
        <Field info="ajustes.thresholds" label="Precaución con viento desde (nudos)"><input type="number" {...t('wx_wind_caution_kn')} /></Field>
        <Field label="No recomendable con viento desde (nudos)"><input type="number" {...t('wx_wind_nogo_kn')} /></Field>
        <Field label="No recomendable con rachas desde (nudos)"><input type="number" {...t('wx_gust_nogo_kn')} /></Field>
        <Field label="Precaución con olas desde (m)"><input type="number" step="0.1" {...t('wx_wave_caution_m')} /></Field>
        <Field label="No recomendable con olas desde (m)"><input type="number" step="0.1" {...t('wx_wave_nogo_m')} /></Field>
        <Field info="ajustes.apikey" label="Clave API comercial de Open-Meteo" hint="Necesaria para uso comercial. Vacío = API gratuita (solo uso no comercial)"><input {...t('weather_api_key')} autoComplete="off" /></Field>
      </div>
      <div style={{ marginTop: 16 }}><button className="btn primary" onClick={save}>Guardar</button></div>
    </div>
  );
}

function ContractText() {
  const toast = useToast();
  const [f, setF] = useSettingsForm();
  if (!f) return <Loading />;
  const save = async () => { await api.put('/settings', { contract_clauses: f.contract_clauses, contract_schedule: f.contract_schedule }); toast('Texto del contrato guardado'); };
  return (
    <div className="card">
      <p className="muted" style={{ marginTop: 0, fontSize: '.9rem' }}>
        Formato: una línea en blanco separa párrafos; <code>## Título</code> para cada cláusula; <code>- texto</code> para viñetas; <code>**negrita**</code>.
        Variables: <code>{'{{EMPRESA}}'}</code>, <code>{'{{CIF}}'}</code>, <code>{'{{DOMICILIO}}'}</code>, <code>{'{{EMAIL_EMPRESA}}'}</code>, <code>{'{{HORARIOS}}'}</code> (inserta los horarios) y <code>{'{{OTROS_PRECIOS}}'}</code> (tabla con los servicios puntuales de Tarifas).
      </p>
      <Field label="Horarios"><textarea value={f.contract_schedule || ''} onChange={(e) => setF({ ...f, contract_schedule: e.target.value })} style={{ minHeight: 180, fontFamily: 'ui-monospace, monospace', fontSize: '.85rem' }} /></Field>
      <div style={{ height: 12 }} />
      <Field info="ajustes.clauses" label="Cláusulas"><textarea value={f.contract_clauses || ''} onChange={(e) => setF({ ...f, contract_clauses: e.target.value })} style={{ minHeight: 420, fontFamily: 'ui-monospace, monospace', fontSize: '.85rem' }} /></Field>
      <div style={{ marginTop: 16, display: 'flex', gap: 8 }}>
        <button className="btn primary" onClick={save}>Guardar</button>
        <a className="btn" href="/api/contract-template.pdf" target="_blank" rel="noreferrer">Ver contrato en blanco</a>
      </div>
    </div>
  );
}

const CATS = { plan: 'Planes de pupilaje', extra: 'Servicios de temporada', puntual: 'Servicios puntuales y penalizaciones' };
function Products() {
  const toast = useToast();
  const { data, reload } = useData(() => api.get('/products'));
  const [edit, setEdit] = useState(null);
  if (!data) return <Loading />;
  return (
    <>
      <div className="toolbar"><button className="btn primary" onClick={() => setEdit({ category: 'puntual', name: '', price: 0, unit: 'unidad', vat_included: 1, active: 1 })}>+ Nuevo producto o servicio</button></div>
      {Object.entries(CATS).map(([cat, label]) => (
        <div className="card" key={cat}>
          <h3>{label}</h3>
          <div className="table-wrap">
            <table>
              <tbody>
                {data.filter((p) => p.category === cat).map((p) => (
                  <tr key={p.id} className="click" onClick={() => setEdit(p)}>
                    <td><b>{p.name}</b> {!p.active && <Badge s="cancelado">Inactivo</Badge>}<br /><small>{p.description}</small></td>
                    <td className="num">{eur(p.price)}<br /><small>/{p.unit} {p.vat_included ? 'IVA incl.' : '+ IVA'}</small></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
      {edit && <ProductForm p={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); toast('Tarifa guardada'); }} />}
    </>
  );
}

function ProductForm({ p, onClose, onSaved }) {
  const [f, setF] = useState(p);
  const [err, setErr] = useState('');
  const t = (k, type = 'text') => ({ value: f[k] ?? '', type, onChange: (e) => setF({ ...f, [k]: type === 'number' ? Number(e.target.value) : e.target.value }) });
  const save = async () => { try { p.id ? await api.put(`/products/${p.id}`, f) : await api.post('/products', f); onSaved(); } catch (e) { setErr(e.message); } };
  return (
    <Modal title={p.id ? 'Editar tarifa' : 'Nueva tarifa'} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={!f.name} onClick={save}>Guardar</button></>}>
      <ErrorBox error={err} />
      <div className="form-grid">
        <Field label="Nombre" span={2}><input {...t('name')} /></Field>
        <Field label="Tipo"><select {...t('category')}>{Object.entries(CATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="Precio (€)"><input step="0.01" {...t('price', 'number')} /></Field>
        <Field label="Unidad"><select {...t('unit')}>{['año', 'temporada', 'mes', 'día', 'hora', 'unidad'].map((u) => <option key={u}>{u}</option>)}</select></Field>
        <label className="check"><input type="checkbox" checked={!!f.vat_included} onChange={(e) => setF({ ...f, vat_included: e.target.checked ? 1 : 0 })} /> IVA incluido</label>
        <Field label="Descripción (sale en el contrato)" span={2}><textarea {...t('description')} /></Field>
        <label className="check"><input type="checkbox" checked={!!f.active} onChange={(e) => setF({ ...f, active: e.target.checked ? 1 : 0 })} /> Activo</label>
      </div>
    </Modal>
  );
}

function Users() {
  const toast = useToast();
  const { data, reload } = useData(() => api.get('/users'));
  const [edit, setEdit] = useState(null);
  if (!data) return <Loading />;
  return (
    <>
      <div className="toolbar"><button className="btn primary" onClick={() => setEdit({ name: '', email: '', role: 'staff', password: '' })}>+ Nuevo usuario</button></div>
      <div className="list">
        {data.map((u) => (
          <div key={u.id} className="item click" onClick={() => setEdit({ ...u, password: '' })}>
            <div className="main"><b>{u.name}</b><small>{u.email}</small></div>
            <Badge s={u.role === 'admin' ? 'info' : 'muted'}>{u.role === 'admin' ? 'Administrador' : 'Personal'}</Badge>
            {!u.active && <Badge s="cancelado">Desactivado</Badge>}
          </div>
        ))}
      </div>
      <p className="muted" style={{ fontSize: '.88rem' }}>El personal puede gestionar botaduras, clientes, contratos, cobros e incidencias. Solo los administradores cambian tarifas, plazas, ajustes y usuarios, y pueden anular o borrar.</p>
      {edit && <UserForm u={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); toast('Usuario guardado'); }} />}
    </>
  );
}

function UserForm({ u, onClose, onSaved }) {
  const [f, setF] = useState(u);
  const [err, setErr] = useState('');
  const t = (k, type = 'text') => ({ value: f[k] ?? '', type, onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  const save = async () => {
    try { u.id ? await api.put(`/users/${u.id}`, { ...f, password: f.password || undefined }) : await api.post('/users', f); onSaved(); }
    catch (e) { setErr(e.message); }
  };
  return (
    <Modal title={u.id ? 'Editar usuario' : 'Nuevo usuario'} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={save}>Guardar</button></>}>
      <ErrorBox error={err} />
      <div className="form-grid">
        <Field label="Nombre"><input {...t('name')} /></Field>
        <Field label="Email"><input {...t('email', 'email')} /></Field>
        <Field label="Rol"><select {...t('role')}><option value="staff">Personal</option><option value="admin">Administrador</option></select></Field>
        <Field label={u.id ? 'Nueva contraseña (opcional)' : 'Contraseña'} hint="Mínimo 8 caracteres"><input {...t('password', 'password')} autoComplete="new-password" /></Field>
        {u.id && <label className="check"><input type="checkbox" checked={!!f.active} onChange={(e) => setF({ ...f, active: e.target.checked ? 1 : 0 })} /> Activo</label>}
      </div>
    </Modal>
  );
}

function Account() {
  const toast = useToast();
  const [f, setF] = useState({ current: '', next: '' });
  const [err, setErr] = useState('');
  const save = async () => { setErr(''); try { await api.post('/auth/password', f); setF({ current: '', next: '' }); toast('Contraseña cambiada'); } catch (e) { setErr(e.message); } };
  return (
    <div className="card" style={{ maxWidth: 420 }}>
      <h3>Cambiar contraseña</h3>
      <ErrorBox error={err} />
      <div className="form-grid" style={{ gridTemplateColumns: '1fr' }}>
        <Field label="Contraseña actual"><input type="password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} /></Field>
        <Field label="Nueva contraseña"><input type="password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} /></Field>
      </div>
      <button className="btn primary" style={{ marginTop: 14 }} onClick={save}>Cambiar</button>
    </div>
  );
}
