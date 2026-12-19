import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const DB_PATH = process.env.DB_PATH || path.resolve('data/marina.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff' CHECK (role IN ('admin','staff')),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS password_resets (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT,
  expires_at TEXT,
  used_at TEXT,
  handled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

-- Zonas: agrupan plazas (marina seca descubierta, indoor, plataforma en lámina de agua...)
CREATE TABLE IF NOT EXISTS zones (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT DEFAULT '#2563eb',
  sort INTEGER DEFAULT 0
);

-- Plazas / casillas configurables
CREATE TABLE IF NOT EXISTS spaces (
  id INTEGER PRIMARY KEY,
  zone_id INTEGER REFERENCES zones(id) ON DELETE SET NULL,
  code TEXT NOT NULL UNIQUE,
  label TEXT,
  status TEXT NOT NULL DEFAULT 'disponible' CHECK (status IN ('disponible','bloqueada','propia','taller')),
  notes TEXT,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'cliente' CHECK (kind IN ('cliente','empresa','propia')),
  first_name TEXT NOT NULL,
  last_name TEXT,
  dni TEXT,
  address TEXT,
  email TEXT,
  phone TEXT,
  emergency1 TEXT,
  emergency2 TEXT,
  comm_email INTEGER DEFAULT 1,
  comm_whatsapp INTEGER DEFAULT 0,
  payment_method TEXT DEFAULT 'transferencia',
  bank TEXT,
  iban TEXT,
  swift TEXT,
  notes TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS authorized_users (
  id INTEGER PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  dni TEXT,
  phone TEXT,
  email TEXT,
  relation TEXT,
  extra INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS boats (
  id INTEGER PRIMARY KEY,
  client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  space_id INTEGER REFERENCES spaces(id) ON DELETE SET NULL,
  brand TEXT,
  model TEXT,
  registration TEXT,
  hin TEXT,
  engine_number TEXT,
  hours REAL,
  accessories TEXT,
  winter_state TEXT DEFAULT 'desinvernada' CHECK (winter_state IN ('invernada','desinvernada','no_aplica')),
  damages TEXT,
  market_value REAL,
  notes TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Catálogo de productos y servicios (tarifas)
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('plan','extra','puntual')),
  code TEXT,
  name TEXT NOT NULL,
  description TEXT,
  price REAL NOT NULL DEFAULT 0,
  unit TEXT DEFAULT 'temporada',
  vat_included INTEGER DEFAULT 1,
  zone_id INTEGER REFERENCES zones(id) ON DELETE SET NULL,
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS contracts (
  id INTEGER PRIMARY KEY,
  number TEXT UNIQUE,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  boat_id INTEGER REFERENCES boats(id) ON DELETE SET NULL,
  space_id INTEGER REFERENCES spaces(id) ON DELETE SET NULL,
  season INTEGER NOT NULL,
  start_date TEXT,
  end_date TEXT,
  status TEXT NOT NULL DEFAULT 'borrador' CHECK (status IN ('borrador','enviado','firmado','cancelado','finalizado')),
  docs_complete INTEGER DEFAULT 0,
  signed_at TEXT,
  payment_method TEXT DEFAULT 'transferencia',
  billing_notes TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS contract_items (
  id INTEGER PRIMARY KEY,
  contract_id INTEGER NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  quantity REAL NOT NULL DEFAULT 1,
  unit_price REAL NOT NULL DEFAULT 0
);

-- Cargos / facturas (cuota de contrato, servicios extra puntuales, penalizaciones...)
CREATE TABLE IF NOT EXISTS charges (
  id INTEGER PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  contract_id INTEGER REFERENCES contracts(id) ON DELETE SET NULL,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  boat_id INTEGER REFERENCES boats(id) ON DELETE SET NULL,
  concept TEXT NOT NULL,
  amount REAL NOT NULL,
  issue_date TEXT NOT NULL DEFAULT (date('now')),
  due_date TEXT,
  invoice_number TEXT,
  invoiced INTEGER DEFAULT 0,
  sent INTEGER DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente','parcial','pagado','anulado')),
  notes TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY,
  charge_id INTEGER NOT NULL REFERENCES charges(id) ON DELETE CASCADE,
  amount REAL NOT NULL,
  date TEXT NOT NULL DEFAULT (date('now')),
  method TEXT DEFAULT 'transferencia',
  reference TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Accidentes, daños, infracciones e incidencias
CREATE TABLE IF NOT EXISTS incidents (
  id INTEGER PRIMARY KEY,
  client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  boat_id INTEGER REFERENCES boats(id) ON DELETE SET NULL,
  date TEXT NOT NULL DEFAULT (datetime('now')),
  type TEXT NOT NULL CHECK (type IN ('accidente','dano','infraccion_leve','infraccion_grave','averia','otro')),
  title TEXT NOT NULL,
  description TEXT,
  cost REAL,
  status TEXT NOT NULL DEFAULT 'abierta' CHECK (status IN ('abierta','en_curso','cerrada')),
  notified INTEGER DEFAULT 0,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Cola de solicitudes de botadura (uso de la embarcación), por orden de petición
CREATE TABLE IF NOT EXISTS launch_requests (
  id INTEGER PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  boat_id INTEGER REFERENCES boats(id) ON DELETE SET NULL,
  requested_by TEXT,
  requested_at TEXT NOT NULL DEFAULT (datetime('now')),
  desired_date TEXT NOT NULL,
  desired_time TEXT,
  channel TEXT DEFAULT 'telefono',
  status TEXT NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente','confirmada','en_agua','finalizada','cancelada','no_presentado')),
  launched_at TEXT,
  returned_at TEXT,
  notes TEXT,
  created_by INTEGER REFERENCES users(id),
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS activity_log (
  id INTEGER PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_charges_client ON charges(client_id);
CREATE INDEX IF NOT EXISTS idx_payments_charge ON payments(charge_id);
CREATE INDEX IF NOT EXISTS idx_launch_date ON launch_requests(desired_date, requested_at);
CREATE INDEX IF NOT EXISTS idx_boats_client ON boats(client_id);
`);

db.exec(`
-- Documentación: archivos de embarcaciones, propietarios y autorizados
CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY,
  owner_type TEXT NOT NULL CHECK (owner_type IN ('boat','client','authorized')),
  boat_id INTEGER REFERENCES boats(id) ON DELETE CASCADE,
  client_id INTEGER REFERENCES clients(id) ON DELETE CASCADE,
  authorized_id INTEGER REFERENCES authorized_users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT,
  number TEXT,
  filename TEXT NOT NULL,
  mime TEXT,
  size INTEGER,
  storage_key TEXT NOT NULL,
  expires_at TEXT,
  notes TEXT,
  uploaded_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_docs_boat ON documents(boat_id);
CREATE INDEX IF NOT EXISTS idx_docs_client ON documents(client_id);
CREATE INDEX IF NOT EXISTS idx_docs_auth ON documents(authorized_id);

-- Solicitudes de botadura enviadas desde el formulario público (sin login).
-- Quedan pendientes de validar: el personal las asigna a un cliente y pasan a la cola.
CREATE TABLE IF NOT EXISTS web_launch_requests (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT,
  boat_ref TEXT,
  desired_date TEXT NOT NULL,
  desired_time TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  ip_hash TEXT,
  status TEXT NOT NULL DEFAULT 'nueva' CHECK (status IN ('nueva','aceptada','rechazada')),
  launch_id INTEGER REFERENCES launch_requests(id) ON DELETE SET NULL,
  handled_by INTEGER REFERENCES users(id),
  handled_at TEXT,
  reject_reason TEXT
);
CREATE INDEX IF NOT EXISTS idx_webreq_status ON web_launch_requests(status, created_at);
`);

// ---------- Migraciones ligeras (columnas añadidas después de la v0.1) ----------
const addColumn = (table, col, def) => {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
};
// Autorizaciones a terceros: personas autorizadas por el titular a usar su embarcación
addColumn('authorized_users', 'boat_id', 'INTEGER REFERENCES boats(id) ON DELETE SET NULL'); // null = todas sus embarcaciones
addColumn('authorized_users', 'address', 'TEXT');
addColumn('authorized_users', 'license', 'TEXT');             // titulación náutica
addColumn('authorized_users', 'valid_from', 'TEXT');
addColumn('authorized_users', 'valid_to', 'TEXT');            // null = periodo indefinido
addColumn('authorized_users', 'signed_doc', 'INTEGER DEFAULT 0'); // autorización firmada + copia DNI entregadas
addColumn('authorized_users', 'status', "TEXT DEFAULT 'activo'"); // activo | revocado
addColumn('authorized_users', 'notes', 'TEXT');
addColumn('authorized_users', 'charge_id', 'INTEGER REFERENCES charges(id) ON DELETE SET NULL');
addColumn('authorized_users', 'created_at', 'TEXT');
addColumn('launch_requests', 'authorized_id', 'INTEGER REFERENCES authorized_users(id) ON DELETE SET NULL');

export const getSetting = (key, def = null) => {
  const r = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return r ? r.value : def;
};
export const setSetting = (key, value) =>
  db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, value);

export const tx = (fn) => db.transaction(fn);
