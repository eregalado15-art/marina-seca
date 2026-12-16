// Documentación (archivos) y autorizaciones a terceros: componentes compartidos
import { useState, useRef } from 'react';
import { api, fdate, todayISO } from './api.js';
import { useData, Modal, Field, ErrorBox, Badge, useToast } from './ui.jsx';
import { t } from './i18n.js';

export const AUTH_STATE = {
  vigente: ['good', t("Vigente")],
  pendiente_firma: ['warn', t("Falta firma")],
  caducada: ['bad', t("Caducada")],
  futura: ['info', t("Aún no vigente")],
  revocada: ['muted', t("Revocada")],
};
export const AuthBadge = ({ state }) => <Badge s={AUTH_STATE[state]?.[0] || 'muted'}>{AUTH_STATE[state]?.[1] || state}</Badge>;

// Resumen de cumplimiento: { missing, expired, expiring }
export function DocStatus({ docs, compact }) {
  if (!docs) return null;
  const bad = docs.missing.length + docs.expired.length;
  if (!bad && !docs.expiring.length) return <Badge s="good">{t("Documentación completa")}</Badge>;
  if (compact) return <Badge s={bad ? 'bad' : 'warn'}>{bad ? t("Faltan {0} doc.", bad) : t("Docs por caducar")}</Badge>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: '.85rem' }}>
      {docs.missing.map((m) => <span key={m} style={{ color: 'var(--bad)' }}>{t("✗ Falta:")} {m}</span>)}
      {docs.expired.map((m) => <span key={m} style={{ color: 'var(--bad)' }}>{t("⚠ Caducado:")} {m}</span>)}
      {docs.expiring.map((m) => <span key={m} style={{ color: 'var(--warn)' }}>{t("⏳ Caduca pronto:")} {m}</span>)}
    </div>
  );
}

// Lista de documentos de un dueño + subida (archivo o cámara del móvil)
export function DocumentsPanel({ owner, id, onChange, title = t("Documentos") }) {
  const toast = useToast();
  const types = useData(() => api.get('/doc-types'));
  const key = owner === 'boat' ? 'boat_id' : owner === 'client' ? 'client_id' : 'authorized_id';
  const list = useData(() => api.get(`/documents?${key}=${id}&owner_type=${owner}`), [owner, id]);
  const [up, setUp] = useState(null);
  const myTypes = (types.data?.types || []).filter((x) => x.scope === owner);
  const today = todayISO();
  const del = async (d) => {
    if (!window.confirm(t("¿Borrar \"{0}\"?", d.type_label))) return;
    await api.del(`/documents/${d.id}`); list.reload(); onChange?.();
  };
  return (
    <div className="docs">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <h3 style={{ margin: 0 }}>{title}</h3>
        <button className="btn small" onClick={() => setUp({ type: myTypes.find((x) => x.required)?.key || myTypes[0]?.key })}>{t("⬆ Subir")}</button>
      </div>
      {list.data?.length === 0 && <p className="muted" style={{ fontSize: '.88rem' }}>{t("Sin documentos.")}</p>}
      <div className="doc-list">
        {(list.data || []).map((d) => {
          const expired = d.expires_at && d.expires_at < today;
          return (
            <div key={d.id} className="doc">
              <a href={`/api/documents/${d.id}/file`} target="_blank" rel="noreferrer" className="doc-icon">{d.mime === 'application/pdf' ? 'PDF' : 'IMG'}</a>
              <div className="main">
                <a href={`/api/documents/${d.id}/file`} target="_blank" rel="noreferrer"><b>{d.type_label}</b></a>
                <small>
                  {d.number && `Nº ${d.number} · `}
                  {d.expires_at ? <span style={{ color: expired ? 'var(--bad)' : undefined }}>{expired ? t("Caducó") : t("Caduca")} {fdate(d.expires_at)}</span> : t("Sin caducidad")}
                  {' · '}{t("subido")} {fdate(d.created_at)}{d.uploaded_by_name && t(" por {0}", d.uploaded_by_name)}
                </small>
              </div>
              <button className="icon-btn" aria-label={t("Borrar")} onClick={() => del(d)}>🗑</button>
            </div>
          );
        })}
      </div>
      {up && <UploadModal owner={owner} id={id} types={myTypes} initial={up} onClose={() => setUp(null)}
        onSaved={() => { setUp(null); list.reload(); onChange?.(); toast(t("Documento subido")); }} />}
    </div>
  );
}

function UploadModal({ owner, id, types, initial, onClose, onSaved }) {
  const [f, setF] = useState({ type: initial.type, expires_at: '', number: '', notes: '' });
  const [file, setFile] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const cam = useRef(); const pick = useRef();
  const fld = types.find((x) => x.key === f.type);
  const save = async () => {
    setErr(''); setBusy(true);
    try {
      const fd = new FormData();
      fd.append('type', f.type);
      fd.append(owner === 'boat' ? 'boat_id' : owner === 'client' ? 'client_id' : 'authorized_id', id);
      if (f.expires_at) fd.append('expires_at', f.expires_at);
      if (f.number) fd.append('number', f.number);
      if (f.notes) fd.append('notes', f.notes);
      fd.append('file', file);
      const r = await fetch('/api/documents', { method: 'POST', body: fd, credentials: 'same-origin' });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      onSaved();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal title={t("Subir documento")} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>{t("Cancelar")}</button><button className="btn primary" disabled={!file || busy} onClick={save}>{busy ? t("Subiendo…") : t("Guardar")}</button></>}>
      <ErrorBox error={err} />
      <div className="form-grid">
        <Field label={t("Tipo de documento")} span={2}>
          <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
            {types.map((x) => <option key={x.key} value={x.key}>{x.label}{x.required ? ' *' : ''}</option>)}
          </select>
        </Field>
        <div className="field span-2" style={{ gridColumn: '1/-1' }}>
          <span>{t("Archivo (PDF o foto, máx. 15 MB)")}</span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn" onClick={() => cam.current.click()}>{t("📷 Hacer foto")}</button>
            <button type="button" className="btn" onClick={() => pick.current.click()}>{t("📎 Elegir archivo")}</button>
          </div>
          <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => setFile(e.target.files[0])} />
          <input ref={pick} type="file" accept="application/pdf,image/*" hidden onChange={(e) => setFile(e.target.files[0])} />
          {file && <small>{file.name} · {(file.size / 1024).toFixed(0)} KB</small>}
        </div>
        {fld?.expires && <Field label={t("Fecha de caducidad")} hint={t("Para avisarte antes de que caduque")}><input type="date" value={f.expires_at} onChange={(e) => setF({ ...f, expires_at: e.target.value })} /></Field>}
        <Field label={t("Número (póliza, DNI…)")}><input value={f.number} onChange={(e) => setF({ ...f, number: e.target.value })} /></Field>
        <Field label={t("Notas")} span={2}><input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

// Alta / edición de una autorización a terceros
export function AuthorizedForm({ auth, clientId, boats = [], onClose, onSaved }) {
  const toast = useToast();
  const settings = useData(() => api.get('/settings'));
  const [f, setF] = useState(auth || { client_id: clientId, name: '', status: 'activo', valid_from: todayISO(), signed_doc: 0 });
  const [err, setErr] = useState('');
  const fld = (k, type = 'text') => ({ value: f[k] ?? '', type, onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  const save = async () => {
    setErr('');
    try {
      if (auth?.id) await api.put(`/authorized/${auth.id}`, f);
      else {
        const r = await api.post('/authorized', f);
        if (r.charged) toast(t("Supera los {0} usuarios incluidos: se ha generado un cargo de {1} € por usuario adicional", settings.data?.included_users || 2, r.charged), 'warn');
      }
      onSaved();
    } catch (e) { setErr(e.message); }
  };
  const revoke = async () => { if (window.confirm(t("¿Revocar esta autorización? Dejará de poder usar la embarcación."))) { await api.put(`/authorized/${auth.id}`, { status: 'revocado', valid_to: todayISO() }); onSaved(); } };
  return (
    <Modal wide title={auth?.id ? t("Autorización · {0}", auth.name) : t("Nueva autorización a tercero")} onClose={onClose}
      footer={<>{auth?.id && auth.status !== 'revocado' && <button className="btn danger" onClick={revoke}>{t("Revocar")}</button>}
        {auth?.status === 'revocado' && <button className="btn" onClick={async () => { await api.put(`/authorized/${auth.id}`, { status: 'activo', valid_to: null }); onSaved(); }}>{t("Reactivar")}</button>}
        <button className="btn" onClick={onClose}>{t("Cancelar")}</button><button className="btn primary" disabled={!f.name} onClick={save}>{t("Guardar")}</button></>}>
      <ErrorBox error={err} />
      {!auth?.id && <p className="muted" style={{ marginTop: 0, fontSize: '.9rem' }}>{t("El contrato incluye")} {settings.data?.included_users || 2} {t("usuarios, contando al titular. A partir de ahí, cada autorizado genera el cargo de «Usuario adicional».")}</p>}
      <div className="form-grid">
        <Field label={t("Nombre y apellidos *")}><input {...fld('name')} /></Field>
        <Field label={t("DNI / NIE")}><input {...fld('dni')} /></Field>
        <Field label={t("Teléfono")}><input {...fld('phone', 'tel')} /></Field>
        <Field label="Email"><input {...fld('email', 'email')} /></Field>
        <Field label={t("Dirección")} span={2}><input {...fld('address')} /></Field>
        <Field label={t("Relación con el titular")}><input {...fld('relation')} placeholder={t("Hijo/a, pareja, amigo/a…")} /></Field>
        <Field label={t("Titulación náutica")}><input {...fld('license')} placeholder={t("PNB, PER, licencia de navegación…")} /></Field>
        <Field label={t("Embarcación")}>
          <select value={f.boat_id || ''} onChange={(e) => setF({ ...f, boat_id: Number(e.target.value) || null })}>
            <option value="">{t("Todas las del titular")}</option>
            {boats.filter((b) => b.active).map((b) => <option key={b.id} value={b.id}>{b.brand} {b.model} · {b.registration}</option>)}
          </select>
        </Field>
        <div />
        <Field label={t("Válida desde")}><input {...fld('valid_from', 'date')} /></Field>
        <Field label={t("Válida hasta")} hint={t("Vacío = periodo indefinido")}><input {...fld('valid_to', 'date')} /></Field>
        <label className="check span-2" style={{ gridColumn: '1/-1' }}><input type="checkbox" checked={!!f.signed_doc} onChange={(e) => setF({ ...f, signed_doc: e.target.checked ? 1 : 0 })} /> {t("Autorización firmada por el titular entregada (se marca sola al subir el documento firmado)")}</label>
        <Field label={t("Notas")} span={2}><input {...fld('notes')} /></Field>
      </div>
      {auth?.id && (
        <div className="card" style={{ marginTop: 14 }}>
          <DocStatus docs={auth.docs} />
          <div style={{ height: 10 }} />
          <DocumentsPanel owner="authorized" id={auth.id} title={t("DNI, licencia y autorización firmada")} />
        </div>
      )}
    </Modal>
  );
}
