import express from 'express';
import cookieParser from 'cookie-parser';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { db, getSetting, setSetting, tx } from './db.js';
import { seedBase, seedDemo } from './seed.js';
import { contractPdf } from './pdf.js';

seedBase();
if (process.env.SEED_DEMO) seedDemo();

const app = express();
app.set('trust proxy', 1); // detrás del proxy HTTPS de Render u otro
app.use(express.json({ limit: '5mb' }));
app.use(cookieParser());

// ---------------- utilidades ----------------
const today = () => new Date().toISOString().slice(0, 10);
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const wrap = (fn) => (req, res) => {
  try { const out = fn(req, res); if (out !== undefined && !res.headersSent) res.json(out); }
  catch (e) { console.error(e); if (!res.headersSent) bad(res, e.message || 'Error', 500); }
};
const log = (req, action, entity, id) =>
  db.prepare('INSERT INTO activity_log(user_id,action,entity,entity_id) VALUES(?,?,?,?)').run(req.user?.id ?? null, action, entity, id ?? null);

function pickFields(body, fields) {
  const o = {};
  for (const f of fields) if (body[f] !== undefined) o[f] = body[f] === '' ? null : typeof body[f] === 'boolean' ? (body[f] ? 1 : 0) : body[f];
  return o;
}
function insert(table, data) {
  const k = Object.keys(data);
  return db.prepare(`INSERT INTO ${table}(${k.join(',')}) VALUES(${k.map((x) => '@' + x).join(',')})`).run(data).lastInsertRowid;
}
function update(table, id, data) {
  const k = Object.keys(data);
  if (!k.length) return;
  db.prepare(`UPDATE ${table} SET ${k.map((x) => `${x}=@${x}`).join(',')} WHERE id=@__id`).run({ ...data, __id: id });
}

const F = {
  clients: ['kind', 'first_name', 'last_name', 'dni', 'address', 'email', 'phone', 'emergency1', 'emergency2', 'comm_email', 'comm_whatsapp', 'payment_method', 'bank', 'iban', 'swift', 'notes', 'active'],
  boats: ['client_id', 'space_id', 'brand', 'model', 'registration', 'hin', 'engine_number', 'hours', 'accessories', 'winter_state', 'damages', 'market_value', 'notes', 'active'],
  authorized_users: ['client_id', 'name', 'dni', 'phone', 'email', 'relation', 'extra'],
  zones: ['name', 'color', 'sort'],
  spaces: ['zone_id', 'code', 'label', 'status', 'notes', 'active'],
  products: ['category', 'code', 'name', 'description', 'price', 'unit', 'vat_included', 'zone_id', 'active', 'sort'],
  contracts: ['number', 'client_id', 'boat_id', 'space_id', 'season', 'start_date', 'end_date', 'status', 'docs_complete', 'signed_at', 'payment_method', 'billing_notes'],
  charges: ['client_id', 'contract_id', 'product_id', 'boat_id', 'concept', 'amount', 'issue_date', 'due_date', 'invoice_number', 'invoiced', 'sent', 'status', 'notes'],
  incidents: ['client_id', 'boat_id', 'date', 'type', 'title', 'description', 'cost', 'status', 'notified'],
  launch_requests: ['client_id', 'boat_id', 'requested_by', 'desired_date', 'desired_time', 'channel', 'status', 'notes'],
};

// Saldo: importe de cargos no anulados menos pagos
const CHARGE_SQL = `
  SELECT ch.*, COALESCE((SELECT SUM(amount) FROM payments p WHERE p.charge_id=ch.id),0) paid,
         c.first_name || ' ' || COALESCE(c.last_name,'') client_name
  FROM charges ch JOIN clients c ON c.id=ch.client_id`;

function refreshChargeStatus(chargeId) {
  const ch = db.prepare(CHARGE_SQL + ' WHERE ch.id=?').get(chargeId);
  if (!ch || ch.status === 'anulado') return;
  const st = ch.paid >= ch.amount - 0.005 ? 'pagado' : ch.paid > 0 ? 'parcial' : 'pendiente';
  db.prepare('UPDATE charges SET status=? WHERE id=?').run(st, chargeId);
}

function debtorsQuery(graceDays = 0) {
  return db.prepare(`
    SELECT c.id, c.first_name, c.last_name, c.phone, c.email,
      SUM(ch.amount - COALESCE((SELECT SUM(amount) FROM payments p WHERE p.charge_id=ch.id),0)) debt,
      COUNT(ch.id) charges, MIN(ch.due_date) oldest_due,
      CAST(julianday('now') - julianday(MIN(ch.due_date)) AS INTEGER) days_overdue
    FROM charges ch JOIN clients c ON c.id=ch.client_id
    WHERE ch.status IN ('pendiente','parcial') AND ch.due_date IS NOT NULL
      AND julianday('now') - julianday(ch.due_date) > ?
    GROUP BY c.id HAVING debt > 0.005 ORDER BY debt DESC`).all(graceDays);
}
const clientDebt = (clientId) => db.prepare(`
  SELECT COALESCE(SUM(ch.amount - COALESCE((SELECT SUM(amount) FROM payments p WHERE p.charge_id=ch.id),0)),0) overdue
  FROM charges ch WHERE ch.client_id=? AND ch.status IN ('pendiente','parcial') AND ch.due_date < date('now')`).get(clientId).overdue;

// ---------------- autenticación ----------------
const COOKIE = 'marina_sess';
app.post('/api/auth/login', wrap((req, res) => {
  const { email, password } = req.body || {};
  const u = db.prepare('SELECT * FROM users WHERE email=? AND active=1').get(String(email || '').trim().toLowerCase());
  if (!u || !(bcrypt.compareSync(String(password || ''), u.password_hash) || bcrypt.compareSync(String(password || '').trim(), u.password_hash))) return bad(res, 'Email o contraseña incorrectos', 401);
  const token = crypto.randomBytes(32).toString('hex');
  const exp = new Date(Date.now() + 30 * 864e5).toISOString();
  db.prepare('INSERT INTO sessions(token,user_id,expires_at) VALUES(?,?,?)').run(token, u.id, exp);
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 30 * 864e5 });
  return { id: u.id, name: u.name, email: u.email, role: u.role };
}));
app.post('/api/auth/logout', wrap((req, res) => {
  db.prepare('DELETE FROM sessions WHERE token=?').run(req.cookies[COOKIE] || '');
  res.clearCookie(COOKIE);
  return { ok: true };
}));

app.use('/api', (req, res, next) => {
  const s = db.prepare(`SELECT u.id,u.name,u.email,u.role FROM sessions s JOIN users u ON u.id=s.user_id
                        WHERE s.token=? AND s.expires_at > ? AND u.active=1`).get(req.cookies[COOKIE] || '', new Date().toISOString());
  if (!s) return bad(res, 'No autenticado', 401);
  req.user = s;
  next();
});
const adminOnly = (req, res, next) => (req.user.role === 'admin' ? next() : bad(res, 'Solo administradores', 403));

app.get('/api/auth/me', wrap((req) => req.user));
app.post('/api/auth/password', wrap((req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id);
  if (!bcrypt.compareSync(String(req.body.current || ''), u.password_hash)) return bad(res, 'Contraseña actual incorrecta');
  if (String(req.body.next || '').length < 8) return bad(res, 'La nueva contraseña debe tener al menos 8 caracteres');
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(bcrypt.hashSync(req.body.next, 10), u.id);
  return { ok: true };
}));

// ---------------- usuarios ----------------
app.get('/api/users', adminOnly, wrap(() => db.prepare('SELECT id,name,email,role,active,created_at FROM users ORDER BY name').all()));
app.post('/api/users', adminOnly, wrap((req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !email || String(password || '').length < 8) return bad(res, 'Nombre, email y contraseña (mín. 8) obligatorios');
  const id = insert('users', { name, email: email.trim().toLowerCase(), password_hash: bcrypt.hashSync(password, 10), role: role === 'admin' ? 'admin' : 'staff' });
  return { id };
}));
app.put('/api/users/:id', adminOnly, wrap((req) => {
  const d = pickFields(req.body, ['name', 'email', 'role', 'active']);
  if (req.body.password) d.password_hash = bcrypt.hashSync(req.body.password, 10);
  update('users', req.params.id, d);
  if (d.active === 0) db.prepare('DELETE FROM sessions WHERE user_id=?').run(req.params.id);
  return { ok: true };
}));

// ---------------- ajustes ----------------
const SETTINGS_KEYS = ['company_name', 'company_cif', 'company_address', 'company_email', 'marina_address', 'contract_city', 'season', 'overdue_days', 'launch_min_notice_hours', 'included_users', 'contract_clauses', 'contract_schedule'];
app.get('/api/settings', wrap(() => Object.fromEntries(SETTINGS_KEYS.map((k) => [k, getSetting(k)]).concat([['has_logo', !!getSetting('logo')]]))));
app.put('/api/settings', adminOnly, wrap((req) => {
  for (const k of SETTINGS_KEYS) if (req.body[k] !== undefined) setSetting(k, String(req.body[k]));
  if (req.body.logo !== undefined) setSetting('logo', req.body.logo || '');
  log(req, 'ajustes', 'settings');
  return { ok: true };
}));
app.get('/api/settings/logo', (req, res) => {
  const l = getSetting('logo');
  if (l) { const [, b64] = l.split(','); res.type(l.slice(5, l.indexOf(';'))).send(Buffer.from(b64, 'base64')); }
  else res.sendFile(path.resolve('assets/logo-default.png'));
});

// ---------------- zonas y plazas ----------------
app.get('/api/zones', wrap(() => db.prepare('SELECT z.*, (SELECT COUNT(*) FROM spaces s WHERE s.zone_id=z.id AND s.active=1) spaces FROM zones z ORDER BY sort,id').all()));
app.post('/api/zones', adminOnly, wrap((req) => ({ id: insert('zones', pickFields(req.body, F.zones)) })));
app.put('/api/zones/:id', adminOnly, wrap((req) => { update('zones', req.params.id, pickFields(req.body, F.zones)); return { ok: true }; }));
app.delete('/api/zones/:id', adminOnly, wrap((req, res) => {
  if (db.prepare('SELECT COUNT(*) n FROM spaces WHERE zone_id=?').get(req.params.id).n) return bad(res, 'La zona tiene plazas; muévelas o bórralas antes');
  db.prepare('DELETE FROM zones WHERE id=?').run(req.params.id); return { ok: true };
}));

app.get('/api/spaces', wrap(() => db.prepare(`
  SELECT s.*, z.name zone_name, z.color zone_color,
    b.id boat_id, b.brand, b.model, b.registration, b.winter_state,
    c.id client_id, c.first_name || ' ' || COALESCE(c.last_name,'') client_name,
    (SELECT k.status FROM contracts k WHERE k.space_id=s.id AND k.status!='cancelado' ORDER BY k.season DESC, k.id DESC LIMIT 1) contract_status
  FROM spaces s LEFT JOIN zones z ON z.id=s.zone_id
  LEFT JOIN boats b ON b.space_id=s.id AND b.active=1
  LEFT JOIN clients c ON c.id=b.client_id
  WHERE s.active=1 GROUP BY s.id ORDER BY z.sort, s.code`).all()));
app.post('/api/spaces', adminOnly, wrap((req) => ({ id: insert('spaces', pickFields(req.body, F.spaces)) })));
// Alta masiva: prefijo + rango (ej. 101-140, o "PL-" 1-12 con 2 dígitos)
app.post('/api/spaces/bulk', adminOnly, wrap((req, res) => {
  const { zone_id, prefix = '', from, to, pad = 0 } = req.body;
  const a = Number(from), b = Number(to);
  if (!zone_id || !Number.isInteger(a) || !Number.isInteger(b) || b < a || b - a > 1000) return bad(res, 'Rango no válido');
  const ins = db.prepare('INSERT OR IGNORE INTO spaces(zone_id,code) VALUES(?,?)');
  let n = 0;
  tx(() => { for (let i = a; i <= b; i++) n += ins.run(zone_id, prefix + String(i).padStart(Number(pad) || 0, '0')).changes; })();
  return { created: n };
}));
app.put('/api/spaces/:id', adminOnly, wrap((req) => { update('spaces', req.params.id, pickFields(req.body, F.spaces)); return { ok: true }; }));
app.delete('/api/spaces/:id', adminOnly, wrap((req, res) => {
  if (db.prepare('SELECT 1 FROM boats WHERE space_id=? AND active=1').get(req.params.id)) return bad(res, 'La plaza está ocupada');
  db.prepare('UPDATE spaces SET active=0 WHERE id=?').run(req.params.id); return { ok: true };
}));

// ---------------- productos / tarifas ----------------
app.get('/api/products', wrap(() => db.prepare('SELECT * FROM products ORDER BY category, sort, name').all()));
app.post('/api/products', adminOnly, wrap((req) => ({ id: insert('products', pickFields(req.body, F.products)) })));
app.put('/api/products/:id', adminOnly, wrap((req) => { update('products', req.params.id, pickFields(req.body, F.products)); return { ok: true }; }));
app.delete('/api/products/:id', adminOnly, wrap((req) => { db.prepare('UPDATE products SET active=0 WHERE id=?').run(req.params.id); return { ok: true }; }));

// ---------------- clientes ----------------
app.get('/api/clients', wrap((req) => {
  const q = `%${(req.query.q || '').trim()}%`;
  return db.prepare(`
    SELECT c.*,
      (SELECT GROUP_CONCAT(COALESCE(b.brand,'') || ' ' || COALESCE(b.model,'') || CASE WHEN s.code IS NOT NULL THEN ' · ' || s.code ELSE '' END, ' | ')
         FROM boats b LEFT JOIN spaces s ON s.id=b.space_id WHERE b.client_id=c.id AND b.active=1) boats,
      COALESCE((SELECT SUM(ch.amount - COALESCE((SELECT SUM(amount) FROM payments p WHERE p.charge_id=ch.id),0))
         FROM charges ch WHERE ch.client_id=c.id AND ch.status IN ('pendiente','parcial')),0) balance,
      COALESCE((SELECT SUM(ch.amount - COALESCE((SELECT SUM(amount) FROM payments p WHERE p.charge_id=ch.id),0))
         FROM charges ch WHERE ch.client_id=c.id AND ch.status IN ('pendiente','parcial') AND ch.due_date < date('now')),0) overdue
    FROM clients c
    WHERE (c.first_name || ' ' || COALESCE(c.last_name,'') || ' ' || COALESCE(c.dni,'') || ' ' || COALESCE(c.phone,'') || ' ' || COALESCE(c.email,'')
           || ' ' || COALESCE((SELECT GROUP_CONCAT(COALESCE(b.registration,'') || ' ' || COALESCE(b.hin,'') || ' ' || COALESCE(s.code,'')) FROM boats b LEFT JOIN spaces s ON s.id=b.space_id WHERE b.client_id=c.id),'')) LIKE ?
      AND (? = '1' OR c.active=1)
    ORDER BY c.first_name, c.last_name`).all(q, req.query.all || '0');
}));

app.get('/api/clients/:id', wrap((req, res) => {
  const id = req.params.id;
  const c = db.prepare('SELECT * FROM clients WHERE id=?').get(id);
  if (!c) return bad(res, 'No encontrado', 404);
  c.boats = db.prepare('SELECT b.*, s.code space_code FROM boats b LEFT JOIN spaces s ON s.id=b.space_id WHERE b.client_id=? ORDER BY b.active DESC, b.id').all(id);
  c.authorized = db.prepare('SELECT * FROM authorized_users WHERE client_id=?').all(id);
  c.contracts = db.prepare(`SELECT k.*, s.code space_code, (SELECT SUM(quantity*unit_price) FROM contract_items i WHERE i.contract_id=k.id) total
                            FROM contracts k LEFT JOIN spaces s ON s.id=k.space_id WHERE k.client_id=? ORDER BY k.season DESC, k.id DESC`).all(id);
  c.charges = db.prepare(CHARGE_SQL + ' WHERE ch.client_id=? ORDER BY ch.issue_date DESC').all(id);
  c.incidents = db.prepare('SELECT * FROM incidents WHERE client_id=? ORDER BY date DESC').all(id);
  c.launches = db.prepare('SELECT * FROM launch_requests WHERE client_id=? ORDER BY desired_date DESC, requested_at DESC LIMIT 30').all(id);
  c.overdue = clientDebt(id);
  c.infractions_leves = db.prepare(`SELECT COUNT(*) n FROM incidents WHERE client_id=? AND type='infraccion_leve' AND strftime('%Y',date)=?`).get(id, getSetting('season')).n;
  return c;
}));

// Alta rápida: cliente + embarcación (+ plaza) + autorizados en una sola llamada
app.post('/api/clients', wrap((req, res) => {
  const d = pickFields(req.body, F.clients);
  if (!d.first_name) return bad(res, 'El nombre es obligatorio');
  const id = tx(() => {
    const cid = insert('clients', d);
    if (req.body.boat && (req.body.boat.brand || req.body.boat.model || req.body.boat.registration))
      insert('boats', { ...pickFields(req.body.boat, F.boats), client_id: cid });
    for (const a of req.body.authorized || []) if (a.name) insert('authorized_users', { ...pickFields(a, F.authorized_users), client_id: cid });
    return cid;
  })();
  log(req, 'alta cliente', 'clients', id);
  return { id };
}));
app.put('/api/clients/:id', wrap((req) => { update('clients', req.params.id, pickFields(req.body, F.clients)); log(req, 'edita cliente', 'clients', +req.params.id); return { ok: true }; }));
app.delete('/api/clients/:id', adminOnly, wrap((req) => {
  // Baja lógica: se conserva el histórico de pagos y contratos
  db.prepare('UPDATE clients SET active=0 WHERE id=?').run(req.params.id);
  db.prepare('UPDATE boats SET space_id=NULL, active=0 WHERE client_id=?').run(req.params.id);
  log(req, 'baja cliente', 'clients', +req.params.id);
  return { ok: true };
}));

app.post('/api/authorized', wrap((req) => ({ id: insert('authorized_users', pickFields(req.body, F.authorized_users)) })));
app.delete('/api/authorized/:id', wrap((req) => { db.prepare('DELETE FROM authorized_users WHERE id=?').run(req.params.id); return { ok: true }; }));

// ---------------- embarcaciones ----------------
app.get('/api/boats', wrap(() => db.prepare(`SELECT b.*, s.code space_code, c.first_name || ' ' || COALESCE(c.last_name,'') client_name
   FROM boats b LEFT JOIN spaces s ON s.id=b.space_id LEFT JOIN clients c ON c.id=b.client_id WHERE b.active=1 ORDER BY client_name`).all()));
function checkSpaceFree(spaceId, boatId) {
  if (!spaceId) return null;
  const o = db.prepare('SELECT id FROM boats WHERE space_id=? AND active=1 AND id != ?').get(spaceId, boatId || 0);
  return o ? 'La plaza ya está ocupada por otra embarcación' : null;
}
app.post('/api/boats', wrap((req, res) => {
  const d = pickFields(req.body, F.boats);
  const e = checkSpaceFree(d.space_id); if (e) return bad(res, e);
  return { id: insert('boats', d) };
}));
app.put('/api/boats/:id', wrap((req, res) => {
  const d = pickFields(req.body, F.boats);
  const e = checkSpaceFree(d.space_id, +req.params.id); if (e) return bad(res, e);
  update('boats', req.params.id, d); return { ok: true };
}));
app.delete('/api/boats/:id', wrap((req) => { db.prepare('UPDATE boats SET active=0, space_id=NULL WHERE id=?').run(req.params.id); return { ok: true }; }));

// ---------------- contratos ----------------
const contractFull = (id) => {
  const k = db.prepare(`SELECT k.*, s.code space_code, z.name zone_name FROM contracts k LEFT JOIN spaces s ON s.id=k.space_id LEFT JOIN zones z ON z.id=s.zone_id WHERE k.id=?`).get(id);
  if (!k) return null;
  k.items = db.prepare('SELECT i.*, p.category, p.code product_code FROM contract_items i LEFT JOIN products p ON p.id=i.product_id WHERE contract_id=? ORDER BY i.id').all(id);
  k.total = k.items.reduce((s, i) => s + i.quantity * i.unit_price, 0);
  k.client = db.prepare('SELECT * FROM clients WHERE id=?').get(k.client_id);
  k.boat = k.boat_id ? db.prepare('SELECT * FROM boats WHERE id=?').get(k.boat_id) : null;
  k.authorized = db.prepare('SELECT * FROM authorized_users WHERE client_id=?').all(k.client_id);
  k.charges = db.prepare(CHARGE_SQL + ' WHERE ch.contract_id=?').all(id);
  return k;
};
app.get('/api/contracts', wrap((req) => db.prepare(`
  SELECT k.*, s.code space_code, c.first_name || ' ' || COALESCE(c.last_name,'') client_name,
    COALESCE(b.brand,'') || ' ' || COALESCE(b.model,'') boat_name,
    (SELECT SUM(quantity*unit_price) FROM contract_items i WHERE i.contract_id=k.id) total,
    (SELECT GROUP_CONCAT(description, ' + ') FROM contract_items i WHERE i.contract_id=k.id) items,
    (SELECT COUNT(*) FROM charges ch WHERE ch.contract_id=k.id AND ch.status!='anulado') charged,
    (SELECT COALESCE(SUM(p.amount),0) FROM payments p JOIN charges ch ON ch.id=p.charge_id WHERE ch.contract_id=k.id) paid
  FROM contracts k JOIN clients c ON c.id=k.client_id LEFT JOIN spaces s ON s.id=k.space_id LEFT JOIN boats b ON b.id=k.boat_id
  WHERE (? IS NULL OR k.season=?) ORDER BY k.season DESC, k.number DESC`).all(req.query.season || null, req.query.season || null)));
app.get('/api/contracts/:id', wrap((req, res) => contractFull(req.params.id) || bad(res, 'No encontrado', 404)));

function saveItems(contractId, items) {
  db.prepare('DELETE FROM contract_items WHERE contract_id=?').run(contractId);
  for (const it of items || []) if (it.description) insert('contract_items', { contract_id: contractId, product_id: it.product_id || null, description: it.description, quantity: Number(it.quantity) || 1, unit_price: Number(it.unit_price) || 0 });
}
app.post('/api/contracts', wrap((req, res) => {
  const d = pickFields(req.body, F.contracts);
  if (!d.client_id) return bad(res, 'Falta el cliente');
  d.season = d.season || Number(getSetting('season'));
  d.created_by = req.user.id;
  const id = tx(() => {
    if (!d.number) {
      const n = db.prepare('SELECT COUNT(*) n FROM contracts WHERE season=?').get(d.season).n + 1;
      d.number = `${d.season}-${String(n).padStart(4, '0')}`;
      while (db.prepare('SELECT 1 FROM contracts WHERE number=?').get(d.number)) d.number += 'b';
    }
    const id = insert('contracts', d);
    saveItems(id, req.body.items);
    // Asignar plaza a la embarcación si viene indicada
    if (d.boat_id && d.space_id) {
      const e = checkSpaceFree(d.space_id, d.boat_id); if (e) throw new Error(e);
      db.prepare('UPDATE boats SET space_id=? WHERE id=?').run(d.space_id, d.boat_id);
    }
    return id;
  })();
  log(req, 'nuevo contrato', 'contracts', id);
  return { id };
}));
app.put('/api/contracts/:id', wrap((req) => {
  const d = pickFields(req.body, F.contracts);
  if (d.status === 'firmado' && !d.signed_at) {
    const cur = db.prepare('SELECT signed_at FROM contracts WHERE id=?').get(req.params.id);
    if (!cur.signed_at) d.signed_at = today();
  }
  tx(() => {
    update('contracts', req.params.id, d);
    if (req.body.items) saveItems(req.params.id, req.body.items);
    const k = db.prepare('SELECT boat_id, space_id FROM contracts WHERE id=?').get(req.params.id);
    if (k.boat_id && k.space_id && d.space_id !== undefined) {
      const e = checkSpaceFree(k.space_id, k.boat_id); if (e) throw new Error(e);
      db.prepare('UPDATE boats SET space_id=? WHERE id=?').run(k.space_id, k.boat_id);
    }
  })();
  log(req, 'edita contrato', 'contracts', +req.params.id);
  return { ok: true };
}));
app.delete('/api/contracts/:id', adminOnly, wrap((req) => { db.prepare('DELETE FROM contracts WHERE id=?').run(req.params.id); return { ok: true }; }));

// Genera el cargo (factura) del contrato
app.post('/api/contracts/:id/charge', wrap((req, res) => {
  const k = contractFull(req.params.id);
  if (!k) return bad(res, 'No encontrado', 404);
  if (k.charges.some((c) => c.status !== 'anulado') && !req.body.force) return bad(res, 'Este contrato ya tiene un cargo generado');
  const issue = req.body.issue_date || today();
  const due = req.body.due_date || new Date(new Date(issue).getTime() + 15 * 864e5).toISOString().slice(0, 10);
  const id = insert('charges', {
    client_id: k.client_id, contract_id: k.id, boat_id: k.boat_id, product_id: k.items[0]?.product_id || null,
    concept: `Contrato ${k.season} · ${k.items.map((i) => i.description).join(' + ')}`, amount: k.total,
    issue_date: issue, due_date: due, created_by: req.user.id,
  });
  log(req, 'cargo contrato', 'charges', id);
  return { id };
}));

app.get('/api/contracts/:id/pdf', (req, res) => {
  try {
    const k = contractFull(req.params.id);
    if (!k) return bad(res, 'No encontrado', 404);
    const settings = Object.fromEntries(SETTINGS_KEYS.map((key) => [key, getSetting(key)]));
    settings.logo = getSetting('logo');
    const products = db.prepare('SELECT * FROM products WHERE active=1 ORDER BY category, sort').all();
    res.type('application/pdf');
    res.setHeader('Content-Disposition', `${req.query.download ? 'attachment' : 'inline'}; filename="contrato-${k.number}.pdf"`);
    contractPdf({ contract: k, settings, products, blank: false }).pipe(res);
  } catch (e) { console.error(e); bad(res, e.message, 500); }
});
// Contrato en blanco para rellenar a mano
app.get('/api/contract-template.pdf', (req, res) => {
  const settings = Object.fromEntries(SETTINGS_KEYS.map((key) => [key, getSetting(key)]));
  settings.logo = getSetting('logo');
  const products = db.prepare('SELECT * FROM products WHERE active=1 ORDER BY category, sort').all();
  res.type('application/pdf');
  contractPdf({ contract: null, settings, products, blank: true }).pipe(res);
});

// ---------------- cargos y pagos ----------------
app.get('/api/charges', wrap((req) => {
  const where = [];
  const p = [];
  if (req.query.status) { where.push('ch.status = ?'); p.push(req.query.status); }
  if (req.query.client_id) { where.push('ch.client_id = ?'); p.push(req.query.client_id); }
  if (req.query.open) where.push("ch.status IN ('pendiente','parcial')");
  if (req.query.from) { where.push('ch.issue_date >= ?'); p.push(req.query.from); }
  if (req.query.to) { where.push('ch.issue_date <= ?'); p.push(req.query.to); }
  if (req.query.q) { where.push("(ch.concept || ' ' || COALESCE(ch.invoice_number,'') || ' ' || c.first_name || ' ' || COALESCE(c.last_name,'')) LIKE ?"); p.push(`%${req.query.q}%`); }
  return db.prepare(CHARGE_SQL + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY ch.issue_date DESC, ch.id DESC LIMIT 500').all(...p);
}));
app.post('/api/charges', wrap((req, res) => {
  const d = pickFields(req.body, F.charges);
  if (!d.client_id || !d.concept || d.amount == null) return bad(res, 'Cliente, concepto e importe obligatorios');
  d.issue_date = d.issue_date || today();
  d.due_date = d.due_date || new Date(new Date(d.issue_date).getTime() + 15 * 864e5).toISOString().slice(0, 10);
  d.created_by = req.user.id;
  const id = insert('charges', d);
  if (req.body.paid_now) { insert('payments', { charge_id: id, amount: d.amount, method: req.body.paid_method || 'tarjeta', created_by: req.user.id }); refreshChargeStatus(id); }
  log(req, 'nuevo cargo', 'charges', id);
  return { id };
}));
app.put('/api/charges/:id', wrap((req) => { update('charges', req.params.id, pickFields(req.body, F.charges)); refreshChargeStatus(req.params.id); return { ok: true }; }));
app.delete('/api/charges/:id', adminOnly, wrap((req) => { db.prepare('DELETE FROM charges WHERE id=?').run(req.params.id); return { ok: true }; }));
app.get('/api/charges/:id/payments', wrap((req) => db.prepare('SELECT p.*, u.name user_name FROM payments p LEFT JOIN users u ON u.id=p.created_by WHERE charge_id=? ORDER BY date').all(req.params.id)));
app.post('/api/charges/:id/payments', wrap((req, res) => {
  const amount = Number(req.body.amount);
  if (!(amount > 0)) return bad(res, 'Importe no válido');
  const id = insert('payments', { charge_id: req.params.id, amount, date: req.body.date || today(), method: req.body.method || 'transferencia', reference: req.body.reference || null, created_by: req.user.id });
  refreshChargeStatus(req.params.id);
  log(req, 'cobro', 'payments', id);
  return { id };
}));
app.delete('/api/payments/:id', adminOnly, wrap((req) => {
  const p = db.prepare('SELECT charge_id FROM payments WHERE id=?').get(req.params.id);
  db.prepare('DELETE FROM payments WHERE id=?').run(req.params.id);
  if (p) refreshChargeStatus(p.charge_id);
  return { ok: true };
}));

// ---------------- morosos ----------------
app.get('/api/debtors', wrap((req) => {
  const grace = Number(req.query.grace ?? 0);
  const limit = Number(getSetting('overdue_days') || 30);
  return debtorsQuery(grace).map((d) => ({ ...d, serious: d.days_overdue > limit }));
}));

// ---------------- incidencias ----------------
app.get('/api/incidents', wrap((req) => db.prepare(`
  SELECT i.*, c.first_name || ' ' || COALESCE(c.last_name,'') client_name, COALESCE(b.brand,'') || ' ' || COALESCE(b.model,'') || ' ' || COALESCE(b.registration,'') boat_name, u.name created_by_name
  FROM incidents i LEFT JOIN clients c ON c.id=i.client_id LEFT JOIN boats b ON b.id=i.boat_id LEFT JOIN users u ON u.id=i.created_by
  WHERE (? IS NULL OR i.status=?) AND (? IS NULL OR i.type=?) ORDER BY i.date DESC`).all(req.query.status || null, req.query.status || null, req.query.type || null, req.query.type || null)));
app.post('/api/incidents', wrap((req, res) => {
  const d = pickFields(req.body, F.incidents);
  if (!d.title || !d.type) return bad(res, 'Tipo y título obligatorios');
  d.created_by = req.user.id;
  if (!d.date) d.date = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const id = insert('incidents', d);
  log(req, 'incidencia', 'incidents', id);
  return { id };
}));
app.put('/api/incidents/:id', wrap((req) => { update('incidents', req.params.id, pickFields(req.body, F.incidents)); return { ok: true }; }));
app.delete('/api/incidents/:id', adminOnly, wrap((req) => { db.prepare('DELETE FROM incidents WHERE id=?').run(req.params.id); return { ok: true }; }));

// ---------------- cola de botadas ----------------
app.get('/api/launches', wrap((req) => {
  const date = req.query.date || today();
  return db.prepare(`
    SELECT l.*, c.first_name || ' ' || COALESCE(c.last_name,'') client_name, c.phone,
      COALESCE(b.brand,'') || ' ' || COALESCE(b.model,'') boat_name, b.registration, s.code space_code,
      COALESCE((SELECT SUM(ch.amount - COALESCE((SELECT SUM(amount) FROM payments p WHERE p.charge_id=ch.id),0))
        FROM charges ch WHERE ch.client_id=l.client_id AND ch.status IN ('pendiente','parcial') AND ch.due_date < date('now')),0) overdue
    FROM launch_requests l JOIN clients c ON c.id=l.client_id LEFT JOIN boats b ON b.id=l.boat_id LEFT JOIN spaces s ON s.id=b.space_id
    WHERE l.desired_date = ?
    ORDER BY CASE l.status WHEN 'en_agua' THEN 0 WHEN 'confirmada' THEN 1 WHEN 'pendiente' THEN 1 WHEN 'finalizada' THEN 3 ELSE 4 END,
             l.requested_at, l.id`).all(date);
}));
app.get('/api/launches/upcoming', wrap(() => db.prepare(`SELECT desired_date, COUNT(*) n FROM launch_requests WHERE desired_date >= date('now') AND status IN ('pendiente','confirmada') GROUP BY desired_date ORDER BY desired_date LIMIT 14`).all()));
app.post('/api/launches', wrap((req, res) => {
  const d = pickFields(req.body, F.launch_requests);
  if (!d.client_id || !d.desired_date) return bad(res, 'Cliente y fecha obligatorios');
  if (!d.boat_id) d.boat_id = db.prepare('SELECT id FROM boats WHERE client_id=? AND active=1 ORDER BY id LIMIT 1').get(d.client_id)?.id || null;
  d.created_by = req.user.id;
  d.requested_at = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const id = insert('launch_requests', d);
  log(req, 'solicitud botada', 'launch_requests', id);
  const overdue = clientDebt(d.client_id);
  return { id, warning: overdue > 0 ? `Atención: el cliente tiene ${overdue.toFixed(2)} € vencidos sin pagar` : null };
}));
app.put('/api/launches/:id', wrap((req, res) => {
  const d = pickFields(req.body, F.launch_requests);
  d.updated_at = new Date().toISOString().replace('T', ' ').slice(0, 19);
  if (d.status === 'en_agua') d.launched_at = d.updated_at.slice(0, 16);
  if (d.status === 'finalizada') d.returned_at = d.updated_at.slice(0, 16);
  update('launch_requests', req.params.id, d);
  // Penalización por incomparecencia
  if (d.status === 'no_presentado' && req.body.penalize) {
    const l = db.prepare('SELECT * FROM launch_requests WHERE id=?').get(req.params.id);
    const p = db.prepare("SELECT * FROM products WHERE code='NOSHOW'").get();
    if (p) insert('charges', { client_id: l.client_id, boat_id: l.boat_id, product_id: p.id, concept: `${p.name} (${l.desired_date})`, amount: p.price, issue_date: today(), due_date: today(), created_by: req.user.id });
  }
  return { ok: true };
}));
app.delete('/api/launches/:id', wrap((req) => { db.prepare('DELETE FROM launch_requests WHERE id=?').run(req.params.id); return { ok: true }; }));

// ---------------- panel y estadísticas ----------------
app.get('/api/dashboard', wrap(() => {
  const season = getSetting('season');
  const spaces = db.prepare(`SELECT COUNT(*) total, SUM(CASE WHEN EXISTS(SELECT 1 FROM boats b WHERE b.space_id=s.id AND b.active=1) OR s.status IN ('propia','taller') THEN 1 ELSE 0 END) used,
                             SUM(CASE WHEN s.status='bloqueada' THEN 1 ELSE 0 END) blocked FROM spaces s WHERE s.active=1`).get();
  const debtors = debtorsQuery(0);
  return {
    season,
    spaces,
    clients: db.prepare('SELECT COUNT(*) n FROM clients WHERE active=1').get().n,
    contracts: db.prepare('SELECT status, COUNT(*) n FROM contracts WHERE season=? GROUP BY status').all(season),
    billed: db.prepare("SELECT COALESCE(SUM(amount),0) v FROM charges WHERE status!='anulado' AND strftime('%Y',issue_date)=?").get(season).v,
    collected: db.prepare("SELECT COALESCE(SUM(p.amount),0) v FROM payments p WHERE strftime('%Y',p.date)=?").get(season).v,
    debt_total: debtors.reduce((s, d) => s + d.debt, 0),
    debtors: debtors.length,
    open_incidents: db.prepare("SELECT COUNT(*) n FROM incidents WHERE status!='cerrada'").get().n,
    launches_today: db.prepare("SELECT status, COUNT(*) n FROM launch_requests WHERE desired_date=date('now') GROUP BY status").all(),
    pending_signature: db.prepare("SELECT COUNT(*) n FROM contracts WHERE season=? AND status IN ('borrador','enviado')").get(season).n,
    uncharged_contracts: db.prepare("SELECT COUNT(*) n FROM contracts k WHERE season=? AND status='firmado' AND NOT EXISTS(SELECT 1 FROM charges ch WHERE ch.contract_id=k.id AND ch.status!='anulado')").get(season).n,
    recent: db.prepare(`SELECT a.*, u.name user_name FROM activity_log a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 12`).all(),
  };
}));

app.get('/api/stats', wrap((req) => {
  const y = String(req.query.season || getSetting('season'));
  return {
    season: y,
    billing_by_month: db.prepare(`SELECT strftime('%m',issue_date) m, SUM(amount) billed FROM charges WHERE status!='anulado' AND strftime('%Y',issue_date)=? GROUP BY m ORDER BY m`).all(y),
    collected_by_month: db.prepare(`SELECT strftime('%m',date) m, SUM(amount) collected FROM payments WHERE strftime('%Y',date)=? GROUP BY m ORDER BY m`).all(y),
    by_product: db.prepare(`SELECT COALESCE(p.name, i.description) name, COALESCE(p.category,'otro') category, COUNT(*) n, SUM(i.quantity*i.unit_price) total
        FROM contract_items i JOIN contracts k ON k.id=i.contract_id LEFT JOIN products p ON p.id=i.product_id
        WHERE k.season=? AND k.status!='cancelado' GROUP BY 1 ORDER BY total DESC`).all(y),
    extras: db.prepare(`SELECT COALESCE(p.name, ch.concept) name, COUNT(*) n, SUM(ch.amount) total FROM charges ch LEFT JOIN products p ON p.id=ch.product_id
        WHERE ch.contract_id IS NULL AND ch.status!='anulado' AND strftime('%Y',ch.issue_date)=? GROUP BY 1 ORDER BY total DESC`).all(y),
    launches_by_month: db.prepare(`SELECT strftime('%m',desired_date) m, SUM(status='finalizada' OR status='en_agua') done, SUM(status='no_presentado') noshow, SUM(status='cancelada') cancelled
        FROM launch_requests WHERE strftime('%Y',desired_date)=? GROUP BY m ORDER BY m`).all(y),
    launches_by_weekday: db.prepare(`SELECT CAST(strftime('%w',desired_date) AS INTEGER) wd, COUNT(*) n FROM launch_requests WHERE status IN ('finalizada','en_agua') AND strftime('%Y',desired_date)=? GROUP BY wd`).all(y),
    top_users: db.prepare(`SELECT c.id, c.first_name || ' ' || COALESCE(c.last_name,'') name, COUNT(*) n FROM launch_requests l JOIN clients c ON c.id=l.client_id
        WHERE l.status IN ('finalizada','en_agua') AND strftime('%Y',l.desired_date)=? GROUP BY c.id ORDER BY n DESC LIMIT 10`).all(y),
    occupancy_by_zone: db.prepare(`SELECT z.name, z.color, COUNT(s.id) total,
        SUM(CASE WHEN EXISTS(SELECT 1 FROM boats b WHERE b.space_id=s.id AND b.active=1) OR s.status IN ('propia','taller') THEN 1 ELSE 0 END) used
        FROM zones z LEFT JOIN spaces s ON s.zone_id=z.id AND s.active=1 GROUP BY z.id ORDER BY z.sort`).all(),
    incidents_by_type: db.prepare(`SELECT type, COUNT(*) n, COALESCE(SUM(cost),0) cost FROM incidents WHERE strftime('%Y',date)=? GROUP BY type`).all(y),
    brands: db.prepare(`SELECT COALESCE(brand,'Sin marca') brand, COUNT(*) n FROM boats WHERE active=1 GROUP BY 1 ORDER BY n DESC`).all(),
    payment_methods: db.prepare(`SELECT method, SUM(amount) total FROM payments WHERE strftime('%Y',date)=? GROUP BY method`).all(y),
  };
}));

// Exportación CSV (compatibilidad con Excel)
app.get('/api/export/:what.csv', (req, res) => {
  const Q = {
    clientes: `SELECT c.id, c.first_name nombre, c.last_name apellidos, c.dni, c.phone telefono, c.email, c.address direccion, c.emergency1 emergencia, b.brand marca, b.model modelo, b.registration matricula, b.hin bastidor, b.engine_number motor, s.code plaza
               FROM clients c LEFT JOIN boats b ON b.client_id=c.id AND b.active=1 LEFT JOIN spaces s ON s.id=b.space_id WHERE c.active=1 ORDER BY s.code`,
    cargos: `SELECT ch.invoice_number factura, ch.issue_date fecha, ch.due_date vencimiento, c.first_name || ' ' || COALESCE(c.last_name,'') cliente, ch.concept concepto, ch.amount importe,
               COALESCE((SELECT SUM(amount) FROM payments p WHERE p.charge_id=ch.id),0) pagado, ch.status estado FROM charges ch JOIN clients c ON c.id=ch.client_id ORDER BY ch.issue_date`,
    morosos: null,
  };
  let rows;
  if (req.params.what === 'morosos') rows = debtorsQuery(0);
  else if (Q[req.params.what]) rows = db.prepare(Q[req.params.what]).all();
  else return bad(res, 'No existe', 404);
  const cols = rows.length ? Object.keys(rows[0]) : [];
  const esc = (v) => (v == null ? '' : /[;"\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const csv = '﻿' + [cols.join(';'), ...rows.map((r) => cols.map((c) => esc(r[c])).join(';'))].join('\n');
  res.type('text/csv').setHeader('Content-Disposition', `attachment; filename="${req.params.what}.csv"`);
  res.send(csv);
});

// ---------------- frontend ----------------
const dist = path.resolve('../client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Marina seca API en http://localhost:${PORT}`));
