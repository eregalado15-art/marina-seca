// Tipos de documento y comprobación de documentación obligatoria / caducada.
import { db } from './db.js';

// scope: a quién pertenece el documento. required: obligatorio. expires: tiene fecha de caducidad.
export const DOC_TYPES = [
  { key: 'permiso_navegacion', label: 'Permiso de navegación', scope: 'boat', required: true, expires: true },
  { key: 'seguro', label: 'Seguro de la embarcación', scope: 'boat', required: true, expires: true },
  { key: 'certificado_navegabilidad', label: 'Certificado de navegabilidad', scope: 'boat', required: false, expires: true },
  { key: 'foto_estado', label: 'Fotos del estado / daños', scope: 'boat', required: false, expires: false },
  { key: 'otro_barco', label: 'Otro documento de la embarcación', scope: 'boat', required: false, expires: false },
  { key: 'dni_propietario', label: 'DNI / NIE del propietario', scope: 'client', required: true, expires: true },
  { key: 'licencia_propietario', label: 'Licencia / titulación de navegación del propietario', scope: 'client', required: true, expires: true },
  { key: 'contrato_firmado', label: 'Contrato firmado', scope: 'client', required: false, expires: false },
  { key: 'mandato_sepa', label: 'Domiciliación SEPA firmada', scope: 'client', required: false, expires: false },
  { key: 'otro_cliente', label: 'Otro documento del cliente', scope: 'client', required: false, expires: false },
  { key: 'dni_autorizado', label: 'DNI / NIE del autorizado', scope: 'authorized', required: true, expires: true },
  { key: 'licencia_autorizado', label: 'Licencia / titulación de navegación del autorizado', scope: 'authorized', required: true, expires: true },
  { key: 'autorizacion_firmada', label: 'Autorización firmada por el titular', scope: 'authorized', required: true, expires: false },
];
export const DOC_TYPE = Object.fromEntries(DOC_TYPES.map((t) => [t.key, t]));
const WARN_DAYS = 30;

// Último documento de cada tipo para un dueño
function latest(where, param) {
  const rows = db.prepare(`SELECT * FROM documents WHERE ${where} ORDER BY COALESCE(expires_at,'9999') DESC, id DESC`).all(param);
  const m = {};
  for (const r of rows) if (!m[r.type]) m[r.type] = r;
  return m;
}

function check(scope, docs) {
  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + WARN_DAYS * 864e5).toISOString().slice(0, 10);
  const out = { missing: [], expired: [], expiring: [] };
  for (const t of DOC_TYPES.filter((x) => x.scope === scope)) {
    const d = docs[t.key];
    if (!d) { if (t.required) out.missing.push(t.label); continue; }
    if (d.expires_at && d.expires_at < today) out.expired.push(`${t.label} (${d.expires_at})`);
    else if (d.expires_at && d.expires_at <= soon) out.expiring.push(`${t.label} (${d.expires_at})`);
  }
  return out;
}
const merge = (...xs) => ({ missing: xs.flatMap((x) => x.missing), expired: xs.flatMap((x) => x.expired), expiring: xs.flatMap((x) => x.expiring) });

export const boatCompliance = (boat) => merge(check('boat', latest('boat_id=?', boat.id)), boat.client_id ? check('client', latest("client_id=? AND owner_type='client'", boat.client_id)) : { missing: [], expired: [], expiring: [] });
export const authorizedCompliance = (authId) => check('authorized', latest('authorized_id=?', authId));

// Lista de todo lo que falta o caduca (embarcaciones de clientes activos y autorizados activos)
export function complianceReport() {
  const boats = db.prepare(`SELECT b.*, c.first_name || ' ' || COALESCE(c.last_name,'') client_name, s.code space_code
    FROM boats b JOIN clients c ON c.id=b.client_id LEFT JOIN spaces s ON s.id=b.space_id
    WHERE b.active=1 AND c.active=1 AND c.kind!='propia' ORDER BY c.first_name`).all();
  const auths = db.prepare(`SELECT a.*, c.first_name || ' ' || COALESCE(c.last_name,'') client_name FROM authorized_users a JOIN clients c ON c.id=a.client_id
    WHERE a.status!='revocado' AND (a.valid_to IS NULL OR a.valid_to >= date('now')) AND c.active=1`).all();
  const rows = [];
  for (const b of boats) {
    const r = boatCompliance(b);
    rows.push({ kind: 'boat', id: b.id, client_id: b.client_id, name: `${b.brand || ''} ${b.model || ''} ${b.registration ? '· ' + b.registration : ''}`.trim(), client_name: b.client_name, space_code: b.space_code, ...r, ok: !r.missing.length && !r.expired.length });
  }
  for (const a of auths) {
    const r = authorizedCompliance(a.id);
    rows.push({ kind: 'authorized', id: a.id, client_id: a.client_id, name: a.name, client_name: a.client_name, ...r, ok: !r.missing.length && !r.expired.length });
  }
  return rows;
}

// Mantiene contracts.docs_complete (la antigua columna DOC.COMPLETA del Excel) en función de los documentos reales
export function syncDocsComplete(boatId) {
  const b = db.prepare('SELECT * FROM boats WHERE id=?').get(boatId);
  if (!b) return;
  const r = boatCompliance(b);
  db.prepare('UPDATE contracts SET docs_complete=? WHERE boat_id=? AND status NOT IN (\'cancelado\',\'finalizado\')').run(!r.missing.length && !r.expired.length ? 1 : 0, boatId);
}
export function syncClientBoats(clientId) {
  for (const b of db.prepare('SELECT id FROM boats WHERE client_id=?').all(clientId)) syncDocsComplete(b.id);
}
