import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useData, Modal, Field, ErrorBox, Loading, useToast, STATUS_LABEL, Info } from '../ui.jsx';
import { useAuth } from '../App.jsx';
import { t } from '../i18n.js';

export default function Spaces() {
  const user = useAuth();
  const nav = useNavigate();
  const toast = useToast();
  const isAdmin = user.role === 'admin';
  const spaces = useData(() => api.get('/spaces'));
  const zones = useData(() => api.get('/zones'));
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [modal, setModal] = useState(null);
  if (!spaces.data || !zones.data) return <Loading />;
  const reload = () => { spaces.reload(); zones.reload(); };
  const kind = (s) => (s.boat_id ? 'occ' : s.status === 'disponible' ? 'free' : s.status === 'bloqueada' ? 'blocked' : 'own');
  const shown = spaces.data.filter((s) => (filter === 'all' || kind(s) === filter) &&
    (!q || `${s.code} ${s.label || ''} ${s.client_name || ''} ${s.registration || ''} ${s.model || ''}`.toLowerCase().includes(q.toLowerCase())));
  const count = (k) => spaces.data.filter((s) => kind(s) === k).length;

  return (
    <>
      <div className="page-head">
        <h1>{t("Plazas")}</h1>
        {isAdmin && <button className="btn" onClick={() => setModal({ t: 'zone' })}>{t("+ Zona")}</button>}
        {isAdmin && <><button className="btn primary" onClick={() => setModal({ t: 'bulk' })}>{t("+ Añadir plazas")}</button><Info k="plazas.add" /></>}
      </div>
      <div className="toolbar">
        <div className="seg">
          {[['all', t("Todas ({0})", spaces.data.length)], ['free', t("Libres ({0})", count('free'))], ['occ', t("Ocupadas ({0})", count('occ'))], ['own', t("Propias/taller ({0})", count('own'))], ['blocked', t("Bloqueadas ({0})", count('blocked'))]].map(([k, l]) => (
            <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>
          ))}
        </div>
        <input type="search" className="grow" placeholder={t("Buscar plaza, cliente, matrícula…")} value={q} onChange={(e) => setQ(e.target.value)} /> <Info k="plazas.filter" />
      </div>
      <div className="legend">
        <span><i style={{ background: '#f2fbf5', border: '1px solid #bfe6cc' }} />{t("Libre")}</span>
        <span><i style={{ background: '#eef4fd', border: '1px solid #c6d9f5' }} />{t("Ocupada")}</span>
        <span><i style={{ background: '#f4f0fe', border: '1px solid #d9cefb' }} />{t("Propia / taller")}</span>
        <span><i style={{ background: '#f1f3f6' }} />{t("Bloqueada")}</span>
        <span><i style={{ background: '#f2a600' }} />{t("Contrato sin firmar")}</span> <Info k="plazas.legend" />
      </div>
      {zones.data.map((z) => {
        const list = shown.filter((s) => s.zone_id === z.id);
        const total = spaces.data.filter((s) => s.zone_id === z.id);
        const used = total.filter((s) => kind(s) !== 'free').length;
        if (!list.length && (filter !== 'all' || q)) return null;
        return (
          <div className="zone" key={z.id}>
            <div className="zone-head">
              <i style={{ background: z.color }} /><h2>{z.name}</h2>
              <span className="muted">{used}/{total.length} {t("ocupadas")}</span>{z.id === zones.data[0]?.id && <Info k="plazas.zone" />}
              {isAdmin && <button className="link" onClick={() => setModal({ t: 'zone', zone: z })}>{t("Editar")}</button>}
            </div>
            <div className="slots">
              {list.map((s) => (
                <button key={s.id} className={`slot ${kind(s)} ${s.boat_id && s.contract_status && s.contract_status !== 'firmado' ? 'unsigned' : ''}`}
                  onClick={() => (s.client_id ? nav(`/clientes/${s.client_id}`) : isAdmin ? setModal({ t: 'space', space: s }) : null)}
                  title={s.client_name ? `${s.client_name} · ${s.brand || ''} ${s.model || ''} ${s.registration || ''}` : STATUS_LABEL[s.status]}>
                  <b>{s.code}</b>
                  <small>{s.client_name || (s.status !== 'disponible' ? STATUS_LABEL[s.status] : t("Libre"))}</small>
                  {s.model && <small>{s.model}</small>}
                  {!s.client_name && s.notes && <small>{s.notes}</small>}
                </button>
              ))}
            </div>
          </div>
        );
      })}
      {modal?.t === 'zone' && <ZoneForm zone={modal.zone} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload(); toast(t("Zona guardada")); }} />}
      {modal?.t === 'bulk' && <BulkForm zones={zones.data} onClose={() => setModal(null)} onSaved={(n) => { setModal(null); reload(); toast(t("{0} plazas creadas", n)); }} />}
      {modal?.t === 'space' && <SpaceForm space={modal.space} zones={zones.data} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload(); }} />}
    </>
  );
}

function ZoneForm({ zone, onClose, onSaved }) {
  const [f, setF] = useState(zone || { name: '', color: '#2563eb', sort: 0 });
  const [err, setErr] = useState('');
  const save = async () => { try { zone ? await api.put(`/zones/${zone.id}`, f) : await api.post('/zones', f); onSaved(); } catch (e) { setErr(e.message); } };
  const del = async () => { try { await api.del(`/zones/${zone.id}`); onSaved(); } catch (e) { setErr(e.message); } };
  return (
    <Modal title={zone ? t("Editar zona") : t("Nueva zona")} onClose={onClose}
      footer={<>{zone && <button className="btn danger" onClick={del}>{t("Eliminar")}</button>}<button className="btn" onClick={onClose}>{t("Cancelar")}</button><button className="btn primary" disabled={!f.name} onClick={save}>{t("Guardar")}</button></>}>
      <ErrorBox error={err} />
      <div className="form-grid">
        <Field label={t("Nombre")} span={2}><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={t("Ej.: Marina seca descubierta, Indoor, Pantalán A…")} /></Field>
        <Field label={t("Color")}><input type="color" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} style={{ height: 42 }} /></Field>
        <Field label={t("Orden")}><input type="number" value={f.sort} onChange={(e) => setF({ ...f, sort: Number(e.target.value) })} /></Field>
      </div>
    </Modal>
  );
}

function BulkForm({ zones, onClose, onSaved }) {
  const [f, setF] = useState({ zone_id: zones[0]?.id, prefix: '', from: 1, to: 10, pad: 0 });
  const [err, setErr] = useState('');
  const save = async () => { try { const r = await api.post('/spaces/bulk', f); onSaved(r.created); } catch (e) { setErr(e.message); } };
  const ex = (n) => f.prefix + String(n).padStart(Number(f.pad) || 0, '0');
  return (
    <Modal title={t("Añadir plazas")} onClose={onClose} footer={<><button className="btn" onClick={onClose}>{t("Cancelar")}</button><button className="btn primary" onClick={save}>{t("Crear plazas")}</button></>}>
      <ErrorBox error={err} />
      <div className="form-grid">
        <Field label={t("Zona")} span={2}><select value={f.zone_id} onChange={(e) => setF({ ...f, zone_id: Number(e.target.value) })}>{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></Field>
        <Field label={t("Prefijo")} hint={t("Opcional, ej.: A-, PL-")}><input value={f.prefix} onChange={(e) => setF({ ...f, prefix: e.target.value })} /></Field>
        <Field label={t("Dígitos")} hint="0 = sin ceros a la izquierda"><input type="number" value={f.pad} onChange={(e) => setF({ ...f, pad: e.target.value })} /></Field>
        <Field label={t("Desde")}><input type="number" value={f.from} onChange={(e) => setF({ ...f, from: Number(e.target.value) })} /></Field>
        <Field label={t("Hasta")}><input type="number" value={f.to} onChange={(e) => setF({ ...f, to: Number(e.target.value) })} /></Field>
      </div>
      <p className="muted">{t("Se crearán")} {Math.max(0, f.to - f.from + 1)} {t("plazas:")} {ex(f.from)}, {ex(f.from + 1)} … {ex(f.to)}{t(". Las que ya existan se ignoran. Después puedes renombrar cada una.")}</p>
    </Modal>
  );
}

function SpaceForm({ space, zones, onClose, onSaved }) {
  const [f, setF] = useState(space);
  const [err, setErr] = useState('');
  const fld = (k) => ({ value: f[k] ?? '', onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  const save = async () => { try { await api.put(`/spaces/${space.id}`, f); onSaved(); } catch (e) { setErr(e.message); } };
  const del = async () => { if (!window.confirm(t("¿Eliminar la plaza?"))) return; try { await api.del(`/spaces/${space.id}`); onSaved(); } catch (e) { setErr(e.message); } };
  return (
    <Modal title={t("Plaza {0}", space.code)} onClose={onClose} footer={<><button className="btn danger" onClick={del}>{t("Eliminar")}</button><button className="btn" onClick={onClose}>{t("Cancelar")}</button><button className="btn primary" onClick={save}>{t("Guardar")}</button></>}>
      <ErrorBox error={err} />
      <div className="form-grid">
        <Field label={t("Código / nombre")}><input {...fld('code')} /></Field>
        <Field label={t("Descripción")}><input {...fld('label')} placeholder={t("Ej.: junto a grúa, grande…")} /></Field>
        <Field label={t("Zona")}><select value={f.zone_id} onChange={(e) => setF({ ...f, zone_id: Number(e.target.value) })}>{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></Field>
        <Field label={t("Estado")}><select {...fld('status')}><option value="disponible">{t("Disponible")}</option><option value="propia">{t("Propia (moto de la marina)")}</option><option value="taller">{t("Taller")}</option><option value="bloqueada">{t("Bloqueada")}</option></select></Field>
        <Field label={t("Notas")} span={2}><input {...fld('notes')} /></Field>
      </div>
      <p className="muted" style={{ fontSize: '.88rem' }}>{t("Para asignar un cliente, ve a su ficha y elige esta plaza en su embarcación o contrato.")}</p>
    </Modal>
  );
}
