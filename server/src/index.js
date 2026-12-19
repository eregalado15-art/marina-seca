import express from 'express';
import cookieParser from 'cookie-parser';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { db, getSetting, setSetting, tx } from './db.js';
import { seedBase, seedDemo } from './seed.js';
import { contractPdf } from './pdf.js';
import { helpPdf } from './helpdoc.js';
import multer from 'multer';
import nodemailer from 'nodemailer';
import { parsePhases, normalizePhases, nowAt, openState, checkRequest, TZ } from '../../shared/schedule.js';
import { storage } from './storage.js';
import { getWeather, clearWeatherCache, searchPlaces, placeName, thresholds } from './weather.js';
import { DOC_TYPES, DOC_TYPE, boatCompliance, authorizedCompliance, complianceReport, syncDocsComplete, syncClientBoats } from './docs.js';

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
  authorized_users: ['client_id', 'boat_id', 'name', 'dni', 'phone', 'email', 'address', 'relation', 'license', 'valid_from', 'valid_to', 'signed_doc', 'status', 'extra', 'notes'],
  zones: ['name', 'color', 'sort'],
  spaces: ['zone_id', 'code', 'label', 'status', 'notes', 'active'],
  products: ['category', 'code', 'name', 'description', 'price', 'unit', 'vat_included', 'zone_id', 'active', 'sort'],
  contracts: ['number', 'client_id', 'boat_id', 'space_id', 'season', 'start_date', 'end_date', 'status', 'docs_complete', 'signed_at', 'payment_method', 'billing_notes'],
  charges: ['client_id', 'contract_id', 'product_id', 'boat_id', 'concept', 'amount', 'issue_date', 'due_date', 'invoice_number', 'invoiced', 'sent', 'status', 'notes'],
  incidents: ['client_id', 'boat_id', 'date', 'type', 'title', 'description', 'cost', 'status', 'notified'],
  launch_requests: ['client_id', 'boat_id', 'authorized_id', 'requested_by', 'desired_date', 'desired_time', 'channel', 'status', 'notes'],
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

// ---------------- autorizaciones a terceros ----------------
// Estado calculado: vigente | pendiente_firma | caducada | futura | revocada
const AUTH_STATE_SQL = `CASE
    WHEN a.status = 'revocado' THEN 'revocada'
    WHEN a.valid_to IS NOT NULL AND a.valid_to < date('now') THEN 'caducada'
    WHEN a.valid_from IS NOT NULL AND a.valid_from > date('now') THEN 'futura'
    WHEN COALESCE(a.signed_doc,0) = 0 THEN 'pendiente_firma'
    ELSE 'vigente' END`;
const AUTH_SQL = `SELECT a.*, ${AUTH_STATE_SQL} state,
    c.first_name || ' ' || COALESCE(c.last_name,'') client_name, c.phone client_phone,
    COALESCE(b.brand,'') || ' ' || COALESCE(b.model,'') || CASE WHEN b.registration IS NOT NULL THEN ' · ' || b.registration ELSE '' END boat_name,
    (SELECT COUNT(*) FROM launch_requests l WHERE l.authorized_id=a.id AND l.status IN ('finalizada','en_agua')) launches
  FROM authorized_users a JOIN clients c ON c.id=a.client_id LEFT JOIN boats b ON b.id=a.boat_id`;
const authState = (id) => db.prepare(AUTH_SQL + ' WHERE a.id=?').get(id);
const AUTH_STATE_LABEL = { pendiente_firma: 'sin la autorización firmada', caducada: 'con la autorización caducada', futura: 'con una autorización que aún no ha empezado', revocada: 'con la autorización revocada' };

// ---------------- autenticación ----------------
const COOKIE = 'marina_sess';
// Bloqueo tras intentos fallidos: LOCK.max fallos seguidos (por email y por IP) bloquean el acceso LOCK.minutes minutos.
const LOCK = { max: 5, minutes: 15 };
const fails = new Map(); // clave -> { n, until }
const lockKeys = (req, email) => [`e:${email}`, `i:${req.ip}`];
const lockedFor = (keys) => Math.max(0, ...keys.map((k) => (fails.get(k)?.until || 0) - Date.now()));
function addFail(keys) {
  // keys[0] = email (bloquea a los 5 fallos), keys[1] = IP (a los 20: en una oficina varios comparten IP)
  let left = LOCK.max;
  keys.forEach((k, i) => {
    const max = i === 0 ? LOCK.max : LOCK.max * 4;
    const prev = fails.get(k);
    const f = prev && !(prev.until > 0 && prev.until < Date.now()) ? prev : { n: 0 };
    f.n += 1;
    if (f.n >= max) { f.until = Date.now() + LOCK.minutes * 60e3; f.n = 0; }
    fails.set(k, f);
    left = Math.min(left, f.until > Date.now() ? 0 : i === 0 ? max - f.n : LOCK.max);
  });
  if (fails.size > 10000) fails.clear();
  return left;
}
const lockMsg = (ms) => `Acceso bloqueado por demasiados intentos fallidos. Vuelve a intentarlo dentro de ${Math.max(1, Math.ceil(ms / 60e3))} min o recupera tu contraseña.`;

app.post('/api/auth/login', wrap((req, res) => {
  const { email, password } = req.body || {};
  const mail = String(email || '').trim().toLowerCase();
  const keys = lockKeys(req, mail);
  const locked = lockedFor(keys);
  if (locked) return res.status(429).json({ error: lockMsg(locked), locked: true, attempts_left: 0 });
  const u = db.prepare('SELECT * FROM users WHERE email=? AND active=1').get(mail);
  if (!u || !(bcrypt.compareSync(String(password || ''), u.password_hash) || bcrypt.compareSync(String(password || '').trim(), u.password_hash))) {
    const left = addFail(keys);
    if (!left) return res.status(429).json({ error: lockMsg(LOCK.minutes * 60e3), locked: true, attempts_left: 0 });
    return res.status(401).json({ error: left === 1 ? 'Email o contraseña incorrectos. Te queda 1 intento antes del bloqueo temporal.' : left <= 3 ? `Email o contraseña incorrectos. Te quedan ${left} intentos antes del bloqueo temporal.` : 'Email o contraseña incorrectos', attempts_left: left });
  }
  keys.forEach((k) => fails.delete(k));
  const token = crypto.randomBytes(32).toString('hex');
  const exp = new Date(Date.now() + 30 * 864e5).toISOString();
  db.prepare('INSERT INTO sessions(token,user_id,expires_at) VALUES(?,?,?)').run(token, u.id, exp);
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 30 * 864e5 });
  return { id: u.id, name: u.name, email: u.email, role: u.role };
}));
// ---- recuperación de contraseña ----
// Con SMTP_URL configurado se envía un enlace por email. Sin correo configurado, la petición
// aparece a los administradores en Ajustes › Usuarios, que generan el enlace y lo pasan por WhatsApp.
const mailer = process.env.SMTP_URL ? nodemailer.createTransport(process.env.SMTP_URL) : null;
const sha = (x) => crypto.createHash('sha256').update(x).digest('hex');
const baseUrl = (req) => process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
function newResetLink(req, userId, hours) {
  const token = crypto.randomBytes(24).toString('base64url');
  db.prepare("UPDATE password_resets SET used_at=datetime('now') WHERE user_id=? AND token_hash IS NOT NULL AND used_at IS NULL").run(userId);
  db.prepare('INSERT INTO password_resets(user_id,token_hash,expires_at,handled) VALUES(?,?,?,1)').run(userId, sha(token), new Date(Date.now() + hours * 36e5).toISOString());
  return `${baseUrl(req)}/restablecer?token=${token}`;
}
const forgotHits = new Map();
app.get('/api/auth/recovery-mode', (req, res) => res.json({ email: !!mailer, lock_max: LOCK.max, lock_minutes: LOCK.minutes }));
app.post('/api/auth/forgot', wrap((req, res) => {
  const now = Date.now();
  const hits = (forgotHits.get(req.ip) || []).filter((x) => now - x < 36e5);
  if (hits.length >= 5) return bad(res, 'Demasiadas peticiones. Vuelve a intentarlo más tarde.', 429);
  hits.push(now); forgotHits.set(req.ip, hits); if (forgotHits.size > 5000) forgotHits.clear();
  const u = db.prepare('SELECT id,name,email FROM users WHERE email=? AND active=1').get(String(req.body?.email || '').trim().toLowerCase());
  // Misma respuesta exista o no el usuario, para no revelar qué emails tienen cuenta
  if (!u) return { ok: true, via: mailer ? 'email' : 'admin' };
  if (mailer) {
    const link = newResetLink(req, u.id, 1);
    const en = req.body?.lang === 'en';
    mailer.sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_FROM || 'no-reply@localhost', to: u.email,
      subject: en ? 'Reset your password' : 'Restablecer tu contraseña',
      text: en ? `Hi ${u.name},\n\nUse this link within 1 hour to choose a new password:\n${link}\n\nIf you did not ask for it, ignore this email.`
        : `Hola ${u.name}:\n\nUsa este enlace en la próxima hora para elegir una contraseña nueva:\n${link}\n\nSi no lo has pedido tú, ignora este correo.`,
    }).catch((e) => console.error('Email de recuperación:', e.message));
  } else if (!db.prepare('SELECT id FROM password_resets WHERE user_id=? AND handled=0').get(u.id)) {
    db.prepare('INSERT INTO password_resets(user_id) VALUES(?)').run(u.id);
  }
  return { ok: true, via: mailer ? 'email' : 'admin' };
}));
app.post('/api/auth/reset', wrap((req, res) => {
  const r = db.prepare('SELECT * FROM password_resets WHERE token_hash=? AND used_at IS NULL').get(sha(String(req.body?.token || '')));
  if (!r || r.expires_at < new Date().toISOString()) return bad(res, 'El enlace no es válido o ha caducado. Pide uno nuevo.');
  const pw = String(req.body?.password || '');
  if (pw.length < 8) return bad(res, 'La nueva contraseña debe tener al menos 8 caracteres');
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(bcrypt.hashSync(pw, 10), r.user_id);
  db.prepare("UPDATE password_resets SET used_at=datetime('now'), handled=1 WHERE user_id=? AND used_at IS NULL").run(r.user_id);
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(r.user_id);
  const u = db.prepare('SELECT email FROM users WHERE id=?').get(r.user_id);
  for (const [k] of fails) if (k === `e:${u.email}`) fails.delete(k);
  return { ok: true };
}));

app.post('/api/auth/logout', wrap((req, res) => {
  db.prepare('DELETE FROM sessions WHERE token=?').run(req.cookies[COOKIE] || '');
  res.clearCookie(COOKIE);
  return { ok: true };
}));

// ---------------- solicitud pública de botadura (sin login) ----------------
// Formulario de la pantalla de acceso. Lo que llega aquí NO entra directamente en la cola:
// queda "pendiente de validar" hasta que el personal lo asigna a un cliente (el contrato
// exige que quien pida la botadura sea el titular, o un autorizado, y esté al corriente de pago).
const PUB_LIMIT = { perIp: 5, windowMs: 60 * 60 * 1000, maxOpen: 300, maxDaysAhead: 60 };
const pubHits = new Map(); // ip -> [timestamps]
const ipHash = (ip) => crypto.createHash('sha256').update('marina:' + ip).digest('hex').slice(0, 16);
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const addDaysISO = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

const IS_DEMO = !!process.env.SEED_DEMO || process.env.DEMO_MODE === '1';
const phases = () => parsePhases(getSetting('launch_phases'));
const noticeH = () => Math.max(0, Number(getSetting('launch_min_notice_hours')) || 0);
app.get('/api/public/info', (req, res) => {
  const now = nowAt(TZ);
  res.json({
    name: getSetting('public_name') || getSetting('company_name') || 'Marina seca',
    company_name: getSetting('company_name') || 'Marina seca',
    location: getSetting('public_location') || '',
    phone: getSetting('public_phone') || '',
    email: getSetting('public_email') || '',
    maps_url: getSetting('public_maps_url') || '',
    has_privacy: !!(getSetting('public_privacy') || '').trim(),
    phases: phases(),
    notice_hours: noticeH(),
    confirm_minutes: Number(getSetting('confirm_minutes')) || 30,
    max_days_ahead: PUB_LIMIT.maxDaysAhead,
    tz: TZ, now, state: openState(phases(), now),
    demo: IS_DEMO,
  });
});
app.get('/api/public/privacy', (req, res) => {
  const v = { NOMBRE: getSetting('public_name') || getSetting('company_name') || '', UBICACION: getSetting('public_location') || '', TELEFONO: getSetting('public_phone') || '', EMAIL: getSetting('public_email') || getSetting('company_email') || '', EMPRESA: getSetting('company_name') || '', CIF: getSetting('company_cif') || '' };
  res.json({ name: v.NOMBRE, text: String(getSetting('public_privacy') || '').replace(/\{\{(\w+)\}\}/g, (m, k) => v[k] ?? m) });
});
app.post('/api/public/launch-request', wrap((req, res) => {
  const b = req.body || {};
  // Anti-spam 1: campo trampa invisible y tiempo mínimo de relleno. A un bot se le responde "ok" sin guardar nada.
  if (clean(b.website, 200) || (Number(b.elapsed_ms) > 0 && Number(b.elapsed_ms) < 2500)) return { ok: true };
  // Anti-spam 2: límite por IP.
  const now = Date.now();
  const hits = (pubHits.get(req.ip) || []).filter((t) => now - t < PUB_LIMIT.windowMs);
  if (hits.length >= PUB_LIMIT.perIp) return bad(res, 'Has enviado demasiadas solicitudes. Vuelve a intentarlo más tarde o llama a la marina.', 429);
  if (pubHits.size > 5000) pubHits.clear();

  const name = clean(b.name, 80);
  const phone = clean(b.phone, 25);
  const boat_ref = clean(b.boat_ref, 40);
  const notes = clean(b.notes, 300);
  const desired_date = clean(b.desired_date, 10);
  const desired_time = clean(b.desired_time, 5);
  if (name.length < 3) return bad(res, 'Indica tu nombre y apellidos');
  if (phone.replace(/\D/g, '').length < 9) return bad(res, 'Indica un teléfono de contacto válido para que podamos confirmarte la botadura');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desired_date)) return bad(res, 'Elige el día');
  if (desired_date < addDaysISO(-1) || desired_date > addDaysISO(PUB_LIMIT.maxDaysAhead)) return bad(res, `El día debe estar entre hoy y los próximos ${PUB_LIMIT.maxDaysAhead} días`);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(desired_time)) return bad(res, 'Elige la hora');
  const outOfHours = checkRequest(desired_date, desired_time, phases(), nowAt(TZ), noticeH());
  if (outOfHours) return bad(res, outOfHours);
  if (db.prepare("SELECT COUNT(*) n FROM web_launch_requests WHERE status='nueva'").get().n >= PUB_LIMIT.maxOpen) return bad(res, 'Ahora mismo no podemos recibir más solicitudes por la web. Llama a la marina, por favor.', 503);

  hits.push(now); pubHits.set(req.ip, hits);
  const digits = phone.replace(/\D/g, '').slice(-9);
  const dup = db.prepare("SELECT id FROM web_launch_requests WHERE status='nueva' AND desired_date=? AND substr(replace(replace(replace(phone,' ',''),'-',''),'+',''),-9)=?").get(desired_date, digits);
  if (dup) {
    db.prepare('UPDATE web_launch_requests SET name=?, boat_ref=?, desired_time=?, notes=? WHERE id=?').run(name, boat_ref || null, desired_time, notes || null, dup.id);
    return { ok: true, id: dup.id, updated: true };
  }
  const id = insert('web_launch_requests', { name, phone, boat_ref: boat_ref || null, desired_date, desired_time, notes: notes || null, ip_hash: ipHash(req.ip), created_at: new Date().toISOString().replace('T', ' ').slice(0, 19) });
  log(req, 'solicitud web de botadura', 'web_launch_requests', id);
  return { ok: true, id };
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
app.get('/api/password-requests', adminOnly, wrap(() => db.prepare(`SELECT r.id, r.user_id, r.created_at, u.name, u.email FROM password_resets r JOIN users u ON u.id=r.user_id WHERE r.handled=0 ORDER BY r.created_at`).all()));
app.post('/api/users/:id/reset-link', adminOnly, wrap((req, res) => {
  if (!db.prepare('SELECT id FROM users WHERE id=?').get(req.params.id)) return bad(res, 'No encontrado', 404);
  db.prepare('UPDATE password_resets SET handled=1 WHERE user_id=? AND handled=0').run(req.params.id);
  log(req, 'enlace de contraseña', 'users', +req.params.id);
  return { link: newResetLink(req, +req.params.id, 24), hours: 24 };
}));
app.post('/api/password-requests/:id/dismiss', adminOnly, wrap((req) => { db.prepare('UPDATE password_resets SET handled=1 WHERE id=?').run(req.params.id); return { ok: true }; }));
app.put('/api/users/:id', adminOnly, wrap((req) => {
  const d = pickFields(req.body, ['name', 'email', 'role', 'active']);
  if (req.body.password) d.password_hash = bcrypt.hashSync(req.body.password, 10);
  if (req.body.password) db.prepare('UPDATE password_resets SET handled=1 WHERE user_id=? AND handled=0').run(req.params.id);
  update('users', req.params.id, d);
  if (d.active === 0) db.prepare('DELETE FROM sessions WHERE user_id=?').run(req.params.id);
  return { ok: true };
}));

// ---------------- ajustes ----------------
const SETTINGS_KEYS = ['company_name', 'company_cif', 'company_address', 'company_email', 'marina_address', 'contract_city', 'season', 'overdue_days', 'launch_min_notice_hours', 'included_users', 'contract_clauses', 'contract_schedule', 'marina_lat', 'marina_lon', 'wx_wind_caution_kn', 'wx_wind_nogo_kn', 'wx_gust_nogo_kn', 'wx_wave_caution_m', 'wx_wave_nogo_m', 'weather_api_key', 'public_name', 'public_location', 'public_phone', 'public_email', 'public_maps_url', 'public_privacy', 'confirm_minutes', 'launch_phases'];
app.get('/api/settings', wrap((req) => Object.fromEntries(SETTINGS_KEYS.map((k) => [k, k === 'weather_api_key' && req.user.role !== 'admin' ? (getSetting(k) ? '••••' : '') : getSetting(k)]).concat([['has_logo', !!getSetting('logo')]]))));
// Horario de botaduras (fases), antelación y plazo de confirmación: los puede cambiar todo el personal
app.put('/api/schedule', wrap((req, res) => {
  const b = req.body || {};
  if (b.launch_phases !== undefined) {
    const list = normalizePhases(Array.isArray(b.launch_phases) ? b.launch_phases : null);
    if (!list || !list.length) return bad(res, 'Revisa las fases: cada una necesita al menos un periodo de fechas y una hora de cierre posterior a la de apertura');
    setSetting('launch_phases', JSON.stringify(list));
  }
  if (b.launch_min_notice_hours !== undefined) setSetting('launch_min_notice_hours', String(Math.min(72, Math.max(0, Number(b.launch_min_notice_hours) || 0))));
  if (b.confirm_minutes !== undefined) setSetting('confirm_minutes', String(Math.min(600, Math.max(5, Number(b.confirm_minutes) || 30))));
  log(req, 'horario de botaduras', 'settings');
  return { ok: true };
}));
app.put('/api/settings', adminOnly, wrap((req) => {
  if (req.body.launch_phases !== undefined) {
    const list = normalizePhases(typeof req.body.launch_phases === 'string' ? (() => { try { return JSON.parse(req.body.launch_phases); } catch { return null; } })() : req.body.launch_phases);
    req.body.launch_phases = list && list.length ? JSON.stringify(list) : undefined;
  }
  for (const k of SETTINGS_KEYS) if (req.body[k] !== undefined) setSetting(k, String(req.body[k]));
  if (req.body.logo !== undefined) setSetting('logo', req.body.logo || '');
  clearWeatherCache();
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
  c.boats = db.prepare('SELECT b.*, s.code space_code FROM boats b LEFT JOIN spaces s ON s.id=b.space_id WHERE b.client_id=? ORDER BY b.active DESC, b.id').all(id).map((b) => ({ ...b, docs: boatCompliance(b) }));
  c.authorized = db.prepare(AUTH_SQL + ' WHERE a.client_id=? ORDER BY a.status, a.id').all(id).map((a) => ({ ...a, docs: authorizedCompliance(a.id) }));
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

app.get('/api/authorized', wrap((req) => {
  const q = `%${(req.query.q || '').trim()}%`;
  const rows = db.prepare(AUTH_SQL + ` WHERE (a.name || ' ' || COALESCE(a.dni,'') || ' ' || COALESCE(a.phone,'') || ' ' || c.first_name || ' ' || COALESCE(c.last_name,'') || ' ' || COALESCE(b.registration,'')) LIKE ?
    ORDER BY c.first_name, c.last_name, a.id`).all(q);
  const withDocs = rows.map((r) => ({ ...r, docs: authorizedCompliance(r.id) }));
  if (req.query.state === 'sin_documentos') return withDocs.filter((r) => r.state !== 'revocada' && (r.docs.missing.length || r.docs.expired.length));
  return req.query.state ? withDocs.filter((r) => r.state === req.query.state) : withDocs;
}));
app.get('/api/authorized/:id', wrap((req, res) => authState(req.params.id) || bad(res, 'No encontrado', 404)));
// Alta de autorizado. Si supera los usuarios incluidos en el plan, se marca como extra y se genera el cargo de "Usuario adicional".
app.post('/api/authorized', wrap((req, res) => {
  const d = pickFields(req.body, F.authorized_users);
  if (!d.client_id || !d.name) return bad(res, 'Cliente y nombre obligatorios');
  d.status = d.status || 'activo';
  d.valid_from = d.valid_from || today();
  d.created_at = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const included = Number(getSetting('included_users') || 2);
  const result = tx(() => {
    const id = insert('authorized_users', d);
    // El titular cuenta como uno de los usuarios incluidos
    const active = db.prepare("SELECT COUNT(*) n FROM authorized_users WHERE client_id=? AND status!='revocado' AND (valid_to IS NULL OR valid_to >= date('now'))").get(d.client_id).n;
    let charged = null;
    const isExtra = req.body.extra !== undefined ? !!req.body.extra : active + 1 > included;
    if (isExtra) {
      db.prepare('UPDATE authorized_users SET extra=1 WHERE id=?').run(id);
      const p = db.prepare("SELECT * FROM products WHERE code='USUARIO_EXTRA' AND active=1").get();
      if (p && req.body.charge !== false) {
        const chId = insert('charges', { client_id: d.client_id, boat_id: d.boat_id || null, product_id: p.id, concept: `${p.name}: ${d.name}`, amount: p.price, issue_date: today(), due_date: new Date(Date.now() + 15 * 864e5).toISOString().slice(0, 10), created_by: req.user.id });
        db.prepare('UPDATE authorized_users SET charge_id=? WHERE id=?').run(chId, id);
        charged = p.price;
      }
    }
    return { id, extra: isExtra, charged };
  })();
  log(req, 'autoriza a tercero', 'authorized_users', result.id);
  return result;
}));
app.put('/api/authorized/:id', wrap((req) => {
  update('authorized_users', req.params.id, pickFields(req.body, F.authorized_users));
  log(req, req.body.status === 'revocado' ? 'revoca autorización' : 'edita autorización', 'authorized_users', +req.params.id);
  return { ok: true };
}));
app.delete('/api/authorized/:id', adminOnly, wrap((req) => { db.prepare('DELETE FROM authorized_users WHERE id=?').run(req.params.id); return { ok: true }; }));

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
  k.authorized = db.prepare(AUTH_SQL + " WHERE a.client_id=? AND a.status!='revocado' AND (a.boat_id IS NULL OR a.boat_id=?) ORDER BY a.id").all(k.client_id, k.boat_id || 0);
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
app.get('/api/help.pdf', (req, res) => {
  const l = getSetting('logo');
  const logo = l ? Buffer.from(l.split(',')[1] || '', 'base64') : path.resolve('assets/logo-default.png');
  const lang = req.query.lang === 'en' ? 'en' : 'es';
  res.type('application/pdf').setHeader('Content-Disposition', `attachment; filename="${lang === 'en' ? 'dry-marina-manual' : 'manual-marina-seca'}.pdf"`);
  helpPdf(res, { company: getSetting('company_name'), logo, lang });
});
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

// ---------------- cola de botaduras ----------------
app.get('/api/launches', wrap((req) => {
  const date = req.query.date || today();
  return db.prepare(`
    SELECT l.*, c.first_name || ' ' || COALESCE(c.last_name,'') client_name, c.phone,
      COALESCE(b.brand,'') || ' ' || COALESCE(b.model,'') boat_name, b.registration, s.code space_code,
      au.name authorized_name, au.dni authorized_dni, (SELECT ${AUTH_STATE_SQL} FROM authorized_users a WHERE a.id=l.authorized_id) authorized_state,
      COALESCE((SELECT SUM(ch.amount - COALESCE((SELECT SUM(amount) FROM payments p WHERE p.charge_id=ch.id),0))
        FROM charges ch WHERE ch.client_id=l.client_id AND ch.status IN ('pendiente','parcial') AND ch.due_date < date('now')),0) overdue
    FROM launch_requests l JOIN clients c ON c.id=l.client_id LEFT JOIN boats b ON b.id=l.boat_id LEFT JOIN spaces s ON s.id=b.space_id
    LEFT JOIN authorized_users au ON au.id=l.authorized_id
    WHERE l.desired_date = ?
    ORDER BY CASE l.status WHEN 'en_agua' THEN 0 WHEN 'confirmada' THEN 1 WHEN 'pendiente' THEN 1 WHEN 'finalizada' THEN 3 ELSE 4 END,
             l.requested_at, l.id`).all(date);
}));
app.get('/api/launches/upcoming', wrap(() => db.prepare(`SELECT desired_date, COUNT(*) n FROM launch_requests WHERE desired_date >= date('now') AND status IN ('pendiente','confirmada') GROUP BY desired_date ORDER BY desired_date LIMIT 14`).all()));
app.post('/api/launches', wrap((req, res) => {
  const d = pickFields(req.body, F.launch_requests);
  if (!d.client_id || !d.desired_date) return bad(res, 'Cliente y fecha obligatorios');
  if (d.authorized_id) {
    const a = db.prepare('SELECT client_id, name FROM authorized_users WHERE id=?').get(d.authorized_id);
    if (!a || a.client_id !== Number(d.client_id)) return bad(res, 'Esa persona no está autorizada por este cliente');
    d.requested_by = a.name;
  }
  if (!d.boat_id) d.boat_id = db.prepare('SELECT id FROM boats WHERE client_id=? AND active=1 ORDER BY id LIMIT 1').get(d.client_id)?.id || null;
  d.created_by = req.user.id;
  d.requested_at = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const id = insert('launch_requests', d);
  log(req, 'solicitud botadura', 'launch_requests', id);
  return { id, warning: launchWarning(d) };
}));
function launchWarning(d) {
  const overdue = clientDebt(d.client_id);
  const warnings = [];
  if (overdue > 0) warnings.push(`el titular tiene ${overdue.toFixed(2)} € vencidos sin pagar`);
  if (d.authorized_id) {
    const a = authState(d.authorized_id);
    if (a.state !== 'vigente') warnings.push(`${a.name} está ${AUTH_STATE_LABEL[a.state]}`);
    const dc = authorizedCompliance(a.id);
    if (dc.missing.length || dc.expired.length) warnings.push(`a ${a.name} le falta documentación: ${[...dc.missing, ...dc.expired.map((x) => x + ' caducado')].join(', ')}`);
    if (a.boat_id && d.boat_id && a.boat_id !== Number(d.boat_id)) warnings.push(`${a.name} no está autorizado para esta embarcación`);
  }
  return warnings.length ? 'Atención: ' + warnings.join(' y ') : null;
}

// ---------------- solicitudes web pendientes de validar ----------------
const normRef = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const phone9 = (v) => String(v || '').replace(/\D/g, '').slice(-9);
function webMatches(w) {
  const out = new Map();
  const add = (key, m) => { if (!out.has(key)) out.set(key, m); else out.get(key).why.push(...m.why); };
  const p = phone9(w.phone);
  if (p.length === 9) {
    for (const c of db.prepare('SELECT id, first_name, last_name, phone FROM clients WHERE active=1 AND phone IS NOT NULL').all())
      if (phone9(c.phone) === p) add(`c${c.id}`, { client_id: c.id, client_name: `${c.first_name} ${c.last_name || ''}`.trim(), authorized_id: null, why: ['teléfono'] });
    for (const a of db.prepare(`SELECT a.id, a.name, a.phone, a.client_id, c.first_name || ' ' || COALESCE(c.last_name,'') client_name FROM authorized_users a JOIN clients c ON c.id=a.client_id WHERE a.phone IS NOT NULL AND COALESCE(a.status,'activo')!='revocado'`).all())
      if (phone9(a.phone) === p) add(`a${a.id}`, { client_id: a.client_id, client_name: a.client_name.trim(), authorized_id: a.id, authorized_name: a.name, why: ['teléfono del autorizado'] });
  }
  const ref = normRef(w.boat_ref);
  if (ref.length >= 3) {
    for (const b of db.prepare(`SELECT b.id, b.client_id, b.registration, s.code, c.first_name || ' ' || COALESCE(c.last_name,'') client_name FROM boats b JOIN clients c ON c.id=b.client_id LEFT JOIN spaces s ON s.id=b.space_id WHERE b.active=1`).all())
      if (normRef(b.registration) === ref || normRef(b.code) === ref) add(`c${b.client_id}`, { client_id: b.client_id, client_name: b.client_name.trim(), authorized_id: null, boat_id: b.id, why: [normRef(b.code) === ref ? 'plaza' : 'matrícula'] });
  }
  const words = w.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/\s+/).filter((x) => x.length > 2);
  if (words.length >= 2) {
    const norm = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    for (const c of db.prepare('SELECT id, first_name, last_name FROM clients WHERE active=1').all()) {
      const full = norm(`${c.first_name} ${c.last_name || ''}`);
      if (words.filter((x) => full.includes(x)).length >= 2) add(`c${c.id}`, { client_id: c.id, client_name: `${c.first_name} ${c.last_name || ''}`.trim(), authorized_id: null, why: ['nombre'] });
    }
    for (const a of db.prepare(`SELECT a.id, a.name, a.client_id, c.first_name || ' ' || COALESCE(c.last_name,'') client_name FROM authorized_users a JOIN clients c ON c.id=a.client_id WHERE COALESCE(a.status,'activo')!='revocado'`).all())
      if (words.filter((x) => norm(a.name).includes(x)).length >= 2) add(`a${a.id}`, { client_id: a.client_id, client_name: a.client_name.trim(), authorized_id: a.id, authorized_name: a.name, why: ['nombre del autorizado'] });
  }
  const all = [...out.values()].sort((x, y) => y.why.length - x.why.length);
  // Si hay coincidencia por teléfono, matrícula o plaza, las que solo coinciden por nombre sobran
  const strong = all.filter((m) => m.why.some((w) => !w.startsWith('nombre')));
  return (strong.length ? strong : all).slice(0, 3);
}
app.get('/api/web-requests', wrap((req) => {
  const status = ['nueva', 'aceptada', 'rechazada'].includes(req.query.status) ? req.query.status : 'nueva';
  const rows = db.prepare(`SELECT w.*, u.name handled_by_name FROM web_launch_requests w LEFT JOIN users u ON u.id=w.handled_by WHERE w.status=? ORDER BY ${status === 'nueva' ? 'w.created_at' : 'w.handled_at DESC'} LIMIT 200`).all(status);
  return rows.map(({ ip_hash, ...w }) => (status === 'nueva' ? { ...w, matches: webMatches(w) } : w));
}));
app.post('/api/web-requests/:id/accept', wrap((req, res) => {
  const w = db.prepare('SELECT * FROM web_launch_requests WHERE id=?').get(req.params.id);
  if (!w) return bad(res, 'Solicitud no encontrada', 404);
  if (w.status !== 'nueva') return bad(res, 'Esta solicitud ya se ha tramitado');
  const d = pickFields(req.body, ['client_id', 'boat_id', 'authorized_id']);
  if (!d.client_id) return bad(res, 'Elige el cliente titular');
  if (d.authorized_id) {
    const a = db.prepare('SELECT client_id, name FROM authorized_users WHERE id=?').get(d.authorized_id);
    if (!a || a.client_id !== Number(d.client_id)) return bad(res, 'Esa persona no está autorizada por este cliente');
  }
  if (!d.boat_id) d.boat_id = db.prepare('SELECT id FROM boats WHERE client_id=? AND active=1 ORDER BY id LIMIT 1').get(d.client_id)?.id || null;
  const launch = {
    ...d, desired_date: w.desired_date, desired_time: w.desired_time, channel: 'web',
    requested_by: w.name, requested_at: w.created_at, // conserva su turno: cuenta la hora en que la pidió por la web
    notes: [`Pedida por la web: ${w.name} · ${w.phone}${w.boat_ref ? ' · ' + w.boat_ref : ''}`, w.notes].filter(Boolean).join(' — '),
    created_by: req.user.id,
  };
  const id = tx(() => {
    const lid = insert('launch_requests', launch);
    db.prepare("UPDATE web_launch_requests SET status='aceptada', launch_id=?, handled_by=?, handled_at=datetime('now') WHERE id=?").run(lid, req.user.id, w.id);
    return lid;
  })();
  log(req, 'valida solicitud web', 'launch_requests', id);
  return { id, warning: launchWarning(launch) };
}));
app.post('/api/web-requests/:id/reject', wrap((req, res) => {
  const r = db.prepare("UPDATE web_launch_requests SET status='rechazada', reject_reason=?, handled_by=?, handled_at=datetime('now') WHERE id=? AND status='nueva'").run(clean(req.body?.reason, 200) || null, req.user.id, req.params.id);
  if (!r.changes) return bad(res, 'Esta solicitud ya se ha tramitado');
  log(req, 'rechaza solicitud web', 'web_launch_requests', Number(req.params.id));
  return { ok: true };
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

// ---------------- documentación (archivos) ----------------
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });
const DOC_SQL = `SELECT d.*, u.name uploaded_by_name FROM documents d LEFT JOIN users u ON u.id=d.uploaded_by`;
app.get('/api/doc-types', wrap(() => ({ types: DOC_TYPES, storage: storage.mode, persistent: storage.mode === 's3' || !!process.env.UPLOAD_DIR })));
app.get('/api/documents', wrap((req) => {
  const w = [], p = [];
  for (const k of ['boat_id', 'client_id', 'authorized_id']) if (req.query[k]) { w.push(`d.${k}=?`); p.push(req.query[k]); }
  if (req.query.owner_type) { w.push('d.owner_type=?'); p.push(req.query.owner_type); }
  return db.prepare(DOC_SQL + (w.length ? ' WHERE ' + w.join(' AND ') : '') + ' ORDER BY d.created_at DESC').all(...p).map((d) => ({ ...d, type_label: DOC_TYPE[d.type]?.label || d.type }));
}));
app.get('/api/documents/compliance', wrap((req) => {
  const rows = complianceReport();
  return req.query.all ? rows : rows.filter((r) => !r.ok || r.expiring.length);
}));
app.post('/api/documents', upload.single('file'), async (req, res) => {
  try {
    const f = req.file;
    const t = DOC_TYPE[req.body.type];
    if (!f) return bad(res, 'Falta el archivo');
    if (!t) return bad(res, 'Tipo de documento no válido');
    if (!/^(image\/(jpeg|png|webp|gif|heic|heif)|application\/pdf)$/.test(f.mimetype)) return bad(res, 'Solo se admiten PDF o imágenes (JPG, PNG, WEBP, HEIC)');
    const d = { owner_type: t.scope, type: t.key, title: req.body.title || null, number: req.body.number || null, expires_at: req.body.expires_at || null, notes: req.body.notes || null, uploaded_by: req.user.id };
    if (t.scope === 'boat') {
      const b = db.prepare('SELECT id, client_id FROM boats WHERE id=?').get(req.body.boat_id);
      if (!b) return bad(res, 'Embarcación no encontrada');
      Object.assign(d, { boat_id: b.id, client_id: b.client_id });
    } else if (t.scope === 'client') {
      if (!db.prepare('SELECT 1 FROM clients WHERE id=?').get(req.body.client_id)) return bad(res, 'Cliente no encontrado');
      d.client_id = Number(req.body.client_id);
    } else {
      const a = db.prepare('SELECT id, client_id FROM authorized_users WHERE id=?').get(req.body.authorized_id);
      if (!a) return bad(res, 'Autorizado no encontrado');
      Object.assign(d, { authorized_id: a.id, client_id: a.client_id });
    }
    const ext = (path.extname(f.originalname) || (f.mimetype === 'application/pdf' ? '.pdf' : '.jpg')).toLowerCase().replace(/[^.a-z0-9]/g, '');
    d.storage_key = `${t.scope}/${d.boat_id || d.authorized_id || d.client_id}/${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    d.filename = f.originalname.replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 120);
    d.mime = f.mimetype;
    d.size = f.size;
    await storage.put(d.storage_key, f.buffer, f.mimetype);
    const id = insert('documents', d);
    if (t.key === 'autorizacion_firmada') db.prepare('UPDATE authorized_users SET signed_doc=1 WHERE id=?').run(d.authorized_id);
    if (d.boat_id) syncDocsComplete(d.boat_id); else if (t.scope === 'client') syncClientBoats(d.client_id);
    log(req, `sube ${t.label}`, 'documents', id);
    res.json({ id });
  } catch (e) { console.error(e); bad(res, e.message, 500); }
});
app.get('/api/documents/:id/file', async (req, res) => {
  try {
    const d = db.prepare('SELECT * FROM documents WHERE id=?').get(req.params.id);
    if (!d) return bad(res, 'No encontrado', 404);
    const buf = await storage.get(d.storage_key);
    res.type(d.mime || 'application/octet-stream');
    res.setHeader('Content-Disposition', `${req.query.download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(d.filename)}`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(buf);
  } catch (e) { bad(res, 'El archivo ya no está disponible en el almacenamiento', 404); }
});
app.put('/api/documents/:id', wrap((req) => {
  update('documents', req.params.id, pickFields(req.body, ['title', 'number', 'expires_at', 'notes']));
  const d = db.prepare('SELECT * FROM documents WHERE id=?').get(req.params.id);
  if (d?.boat_id) syncDocsComplete(d.boat_id); else if (d?.owner_type === 'client') syncClientBoats(d.client_id);
  return { ok: true };
}));
app.delete('/api/documents/:id', async (req, res) => {
  try {
    const d = db.prepare('SELECT * FROM documents WHERE id=?').get(req.params.id);
    if (!d) return bad(res, 'No encontrado', 404);
    db.prepare('DELETE FROM documents WHERE id=?').run(d.id);
    await storage.del(d.storage_key).catch(() => {});
    if (d.boat_id) syncDocsComplete(d.boat_id); else if (d.owner_type === 'client') syncClientBoats(d.client_id);
    log(req, 'borra documento', 'documents', d.id);
    res.json({ ok: true });
  } catch (e) { bad(res, e.message, 500); }
});

// ---------------- estado del mar ----------------
// Sin clave comercial, el navegador de cada usuario consulta Open-Meteo directamente (así no se comparte
// el límite por IP del servidor). Con clave, se usa el proxy del servidor para no exponerla.
app.get('/api/weather-config', wrap(() => ({
  via_server: !!(process.env.OPEN_METEO_API_KEY || getSetting('weather_api_key')),
  thresholds: thresholds(),
  marina: { lat: Number(getSetting('marina_lat')), lon: Number(getSetting('marina_lon')) },
})));
app.get('/api/weather', async (req, res) => {
  try {
    const lat = req.query.lat ?? getSetting('marina_lat');
    const lon = req.query.lon ?? getSetting('marina_lon');
    res.json(await getWeather(lat, lon));
  } catch (e) { bad(res, e.message, 502); }
});

app.get('/api/places', async (req, res) => {
  try { res.json(await searchPlaces(req.query.q)); } catch (e) { bad(res, e.message, 502); }
});
app.get('/api/place-name', async (req, res) => res.json(await placeName(req.query.lat, req.query.lon)));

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
    docs_issues: complianceReport().filter((r) => !r.ok).length,
    web_pending: db.prepare("SELECT COUNT(*) n FROM web_launch_requests WHERE status='nueva'").get().n,
    auth_pending: db.prepare(`SELECT COUNT(*) n FROM authorized_users a WHERE ${AUTH_STATE_SQL} IN ('pendiente_firma','caducada')`).get().n,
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
