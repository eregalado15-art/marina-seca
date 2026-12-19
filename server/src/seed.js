// Datos iniciales: ajustes, zonas, plazas, tarifas y usuario administrador.
// Con SEED_DEMO=1 añade clientes, contratos, pagos, incidencias y botaduras FICTICIOS para enseñar la app.
import { DEFAULT_PHASES } from '../../shared/schedule.js';
import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import path from 'node:path';
import { db, setSetting, getSetting, tx } from './db.js';
import { syncDocsComplete } from './docs.js';

// PDF mínimo de ejemplo para la documentación de la demo
function samplePdf(text) {
  const t = text.replace(/[()\\]/g, '');
  const content = `BT /F1 18 Tf 60 760 Td (${t}) Tj 0 -30 Td /F1 12 Tf (Documento de ejemplo - datos ficticios de demostracion) Tj ET`;
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}

const PRIVACY = [
  '## Responsable',
  '{{NOMBRE}} · {{UBICACION}} · {{TELEFONO}} · {{EMAIL}}',
  '## Qué datos tratamos y para qué',
  'Con el formulario de solicitud de botadura recogemos tu nombre, teléfono, la matrícula o plaza (si la indicas), el día y la hora que pides y tus comentarios. Los usamos solo para gestionar tu solicitud, comprobar que eres titular o persona autorizada de la embarcación y confirmártela por teléfono o WhatsApp.',
  '## Base legal',
  'La ejecución del contrato de pupilaje y tu propia solicitud.',
  '## Cuánto tiempo los guardamos',
  'Lo necesario para atender la solicitud y, después, el plazo que exijan las obligaciones legales.',
  '## Con quién los compartimos',
  'Con nadie, salvo obligación legal. El servicio está alojado en proveedores dentro de la Unión Europea o con garantías equivalentes.',
  '## Tus derechos',
  'Puedes pedir acceso, rectificación, supresión, oposición, limitación y portabilidad escribiendo a {{EMAIL}}. Si no estás conforme, puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).',
].join('\n\n');

const clauses = fs.readFileSync(new URL('./default-clauses.md', import.meta.url), 'utf8');

const DEFAULT_SETTINGS = {
  company_name: 'Motor Center Bcn SA',
  company_cif: 'A60841285',
  company_address: 'Calle Rocafort, 112, 08015, Barcelona',
  company_email: 'info@motorcenterbarcelona.com',
  marina_address: "Port de Sitges -Aiguadolç, Moll de Llevant, s/n Interior, 08870 Sitges",
  contract_city: "Port d'Aiguadolç, Sitges",
  season: String(new Date().getFullYear()),
  overdue_days: '30',
  launch_min_notice_hours: '4',
  // Portada pública (datos de ejemplo: cámbialos en Ajustes › Portada y horarios)
  public_name: 'Marina Seca Costa (demo)',
  public_location: 'Puerto deportivo, Moll de Llevant · dirección de ejemplo',
  public_phone: '+34 600 000 000',
  public_email: 'hola@marina-demo.example',
  public_maps_url: '',
  confirm_minutes: '30',
  launch_phases: JSON.stringify(DEFAULT_PHASES),
  public_privacy: PRIVACY,
  marina_lat: '41.2353',
  marina_lon: '1.8255',
  wx_wind_caution_kn: '12',
  wx_wind_nogo_kn: '20',
  wx_gust_nogo_kn: '25',
  wx_wave_caution_m: '0.8',
  wx_wave_nogo_m: '1.5',
  included_users: '2',
  contract_clauses: clauses,
  contract_schedule:
    '**Horario de las instalaciones** (sujeto a posibles cambios sin previo aviso que la empresa comunicaría al conjunto de usuarios):\n\n' +
    '- Invierno (30 de septiembre a 15 de abril): lunes a viernes, 10h a 16h.\n' +
    '- Verano (15 de abril a 30 de septiembre): martes a domingo, 10h a 18:30h. *Posible extensión a Semana Santa y/o 12 de octubre sujeto al clima.\n' +
    '- Junio: martes a domingo, 9h a 19:30h.\n' +
    '- Julio y agosto: lunes a domingo, 9h a 20:30h.\n' +
    '- Diciembre/enero: cerrado por descanso del personal.\n\n' +
    '**Horario de navegación** (sujeto a posibles cambios sin previo aviso que la empresa comunicaría al conjunto de usuarios):\n\n' +
    '- Invierno (30 de septiembre a 15 de abril): lunes a viernes, 10:30h a 15:30h.\n' +
    '- Verano (15 de abril a 30 de septiembre): martes a domingo, 10:30h a 18h.\n' +
    '- Junio: martes a domingo, 9:30h a 19h.\n' +
    '- Julio y agosto: lunes a domingo, 9:30h a 20:00h.',
};

const ZONES = [
  ['Marina seca descubierta', '#2563eb'],
  ['Indoor', '#7c3aed'],
  ['Plataforma lámina de agua', '#0891b2'],
];

const PRODUCTS = [
  // category, code, name, description, price, unit
  ['plan', 'ANUAL', 'Anual', 'De enero a diciembre del año en curso. Marina seca descubierta.', 2000, 'año'],
  ['plan', 'ANUAL_PLAT', 'Anual con plataforma en lámina de agua', 'Sujeto a disponibilidad. Plataforma de mayo a octubre, resto del año en marina seca. Disponibilidad plena de LA EMBARCACIÓN. Sin límite de botaduras ni usuarios. Compatible con servicio adicional de lavado y desalado. Medidas de seguridad por cuenta del usuario.', 2650, 'año'],
  ['plan', 'TEMPORADA', 'Temporada mayo-octubre', 'Marina seca descubierta. No se reserva plaza de un año para otro.', 1300, 'temporada'],
  ['plan', 'TEMP_PLAT', 'Temporada mayo-octubre con plataforma en lámina de agua', 'Sujeto a disponibilidad. Plataforma de mayo a octubre, resto del año en marina seca. Disponibilidad plena de LA EMBARCACIÓN. Sin límite de botaduras ni usuarios. Compatible con servicio adicional de lavado y desalado. Medidas de seguridad por cuenta del usuario.', 2000, 'temporada'],
  ['extra', 'TAQUILLA', 'Taquilla', 'Sujeto a disponibilidad. Horario de apertura de las instalaciones.', 350, 'temporada'],
  ['extra', 'LAVADO', 'Lavado exterior y desalado de motor', 'Diario tras navegar. Lavado exterior con jabón y lavado y engrasado de vano motor periódicos incluidos según necesidad. Productos químicos no incluidos.', 350, 'temporada'],
  ['extra', 'PACK', 'Paquete completo de servicios adicionales', 'Solo motos acuáticas Yamaha. Incluye lavado y desalado diario, desinvernaje e invernaje con productos, mantenimiento anual básico y 2 limpiezas profundas en invierno.', 1150, 'temporada'],
  ['extra', 'INDOOR', 'Plaza indoor', 'Almacenaje bajo cubierto.', 350, 'temporada'],
  ['extra', 'USUARIO_EXTRA', 'Usuario adicional', 'Usuario autorizado extra.', 200, 'temporada'],
  ['puntual', 'TRANSPORTE', 'Transporte de motos acuáticas', '60€/hora + 0,30€/km. IVA no incluido. Se calcula ida y vuelta desde la marina.', 60, 'hora'],
  ['puntual', 'NOSHOW', 'Penalización por incomparecencia', 'Botadura solicitada y no presentada / no anulada a tiempo.', 50, 'unidad'],
  ['puntual', 'LIMPIEZA', 'Limpieza y desalado regular por omisión', '', 30, 'unidad'],
  ['puntual', 'LIMPIEZA_PROF', 'Limpieza y desalado profundos por omisión', '', 60, 'unidad'],
  ['puntual', 'PUPILAJE_DIA', 'Pupilaje diario en caso de impago o expulsión', '', 10, 'día'],
  ['puntual', 'REPOSTAJE', 'Repostaje', '30€ IVA incluido + coste del combustible.', 30, 'unidad'],
  ['puntual', 'RESCATE', 'Rescate', 'Hasta 5 millas de distancia. 30€ cada milla adicional.', 250, 'unidad'],
  ['puntual', 'INVERNAJE', 'Invernaje / desinvernaje', 'Incluye productos.', 490, 'unidad'],
  ['puntual', 'MANTENIMIENTO', 'Mantenimiento anual básico', 'Aceite, filtro, bujías, inspección multipunto, prueba dinámica y de estanqueidad, mano de obra.', 450, 'unidad'],
];

export function seedBase() {
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) if (getSetting(k) === null) setSetting(k, v);

  if (!db.prepare('SELECT COUNT(*) n FROM zones').get().n) {
    const ins = db.prepare('INSERT INTO zones(name,color,sort) VALUES(?,?,?)');
    ZONES.forEach(([n, c], i) => ins.run(n, c, i));
  }
  if (!db.prepare('SELECT COUNT(*) n FROM spaces').get().n) {
    const z = db.prepare('SELECT id,name FROM zones ORDER BY sort').all();
    const ins = db.prepare('INSERT INTO spaces(zone_id,code) VALUES(?,?)');
    tx(() => {
      for (let i = 101; i <= 230; i++) ins.run(z[0].id, String(i));
      for (let i = 1; i <= 10; i++) ins.run(z[1].id, 'IN-' + String(i).padStart(2, '0'));
      for (let i = 1; i <= 12; i++) ins.run(z[2].id, 'PL-' + String(i).padStart(2, '0'));
    })();
  }
  if (!db.prepare('SELECT COUNT(*) n FROM products').get().n) {
    const ins = db.prepare('INSERT INTO products(category,code,name,description,price,unit,vat_included,sort) VALUES(?,?,?,?,?,?,?,?)');
    PRODUCTS.forEach((p, i) => ins.run(...p, p[1] === 'TRANSPORTE' ? 0 : 1, i));
  }
  // Administrador inicial. Si ADMIN_PASSWORD está definida, se aplica en CADA arranque
  // (crea o restablece el usuario ADMIN_EMAIL): sirve para recuperar el acceso.
  const email = (process.env.ADMIN_EMAIL || 'admin@marina.local').trim().toLowerCase();
  const envPass = (process.env.ADMIN_PASSWORD || '').trim();
  const existing = db.prepare('SELECT id FROM users WHERE email=?').get(email);
  if (envPass) {
    const hash = bcrypt.hashSync(envPass, 10);
    if (existing) db.prepare("UPDATE users SET password_hash=?, role='admin', active=1 WHERE id=?").run(hash, existing.id);
    else db.prepare('INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)').run('Administrador', email, hash, 'admin');
    console.log(`Administrador listo: ${email} (contraseña de ADMIN_PASSWORD)`);
  } else if (!db.prepare('SELECT COUNT(*) n FROM users').get().n) {
    db.prepare('INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)').run('Administrador', email, bcrypt.hashSync('admin1234', 10), 'admin');
    console.log(`Usuario admin creado: ${email} / admin1234  (cámbialo en Ajustes > Usuarios)`);
  }
}

// ---------- Datos de demostración (ficticios) ----------
const FIRST = ['Laura', 'Marc', 'Jordi', 'Ana', 'Pablo', 'Marta', 'Sergi', 'Elena', 'David', 'Núria', 'Carlos', 'Lucía', 'Javier', 'Clara', 'Óscar', 'Paula', 'Raúl', 'Irene', 'Hugo', 'Sara', 'Iván', 'Noelia', 'Álex', 'Berta', 'Toni', 'Rosa', 'Víctor', 'Eva', 'Pol', 'Inés', 'Gerard', 'Alba', 'Daniel', 'Carla', 'Adrián', 'Julia'];
const LAST = ['García Puig', 'Martínez Soler', 'Ferrer Vidal', 'López Roca', 'Sánchez Mas', 'Pérez Font', 'Romero Pons', 'Navarro Riba', 'Torres Bosch', 'Domínguez Serra', 'Vázquez Camps', 'Ramos Prat', 'Gil Costa', 'Serrano Vila', 'Molina Sala', 'Ortega Mir', 'Delgado Coll', 'Castro Pujol'];
const MODELS = [['Yamaha', 'SuperJet'], ['Yamaha', 'FX Cruiser HO'], ['Yamaha', 'FX SVHO'], ['Yamaha', 'GP HO'], ['Yamaha', 'VX Cruiser'], ['Yamaha', 'JetBlaster'], ['Sea-Doo', 'RXP-X 325'], ['Sea-Doo', 'GTX 170'], ['Kawasaki', 'Ultra 310LX']];

function rnd(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

export function seedDemo() {
  if (db.prepare('SELECT COUNT(*) n FROM clients').get().n) { console.log('Ya hay clientes; no se añaden datos demo.'); return; }
  const r = rnd(42);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const season = Number(getSetting('season'));
  const today = new Date();
  const iso = (d) => d.toISOString().slice(0, 10);
  const prods = Object.fromEntries(db.prepare('SELECT * FROM products').all().map((p) => [p.code, p]));
  const spaces = db.prepare('SELECT s.*, z.name zone FROM spaces s JOIN zones z ON z.id=s.zone_id ORDER BY s.id').all();
  const dry = spaces.filter((s) => s.zone.startsWith('Marina'));
  const plat = spaces.filter((s) => s.zone.startsWith('Plataforma'));
  const indoor = spaces.filter((s) => s.zone.startsWith('Indoor'));
  const staff = db.prepare("INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)");
  if (!db.prepare("SELECT 1 FROM users WHERE email='marinero@marina.local'").get())
    staff.run('Marinero (demo)', 'marinero@marina.local', bcrypt.hashSync(process.env.DEMO_STAFF_PASSWORD || 'marina1234', 10), 'staff');

  const insClient = db.prepare(`INSERT INTO clients(kind,first_name,last_name,dni,address,email,phone,emergency1,comm_email,comm_whatsapp,payment_method,iban) VALUES(@kind,@first_name,@last_name,@dni,@address,@email,@phone,@emergency1,1,@wa,@pm,@iban)`);
  const insBoat = db.prepare(`INSERT INTO boats(client_id,space_id,brand,model,registration,hin,engine_number,hours,accessories,winter_state,damages,market_value) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`);
  const insContract = db.prepare(`INSERT INTO contracts(number,client_id,boat_id,space_id,season,start_date,end_date,status,docs_complete,signed_at,payment_method,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,1)`);
  const insItem = db.prepare('INSERT INTO contract_items(contract_id,product_id,description,quantity,unit_price) VALUES(?,?,?,?,?)');
  const insCharge = db.prepare(`INSERT INTO charges(client_id,contract_id,product_id,boat_id,concept,amount,issue_date,due_date,invoice_number,invoiced,sent,status,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,1)`);
  const insPay = db.prepare('INSERT INTO payments(charge_id,amount,date,method,created_by) VALUES(?,?,?,?,1)');
  const insAuth = db.prepare(`INSERT INTO authorized_users(client_id,name,dni,phone,relation,signed_doc,license,valid_to,valid_from,status,created_at) VALUES(?,?,?,?,?,?,?,?,'${season}-01-01','activo',datetime('now'))`);

  let inv = 1, dryIdx = 0, platIdx = 0, inIdx = 0;
  tx(() => {
    for (let i = 0; i < 64; i++) {
      const fn = pick(FIRST), ln = pick(LAST);
      const dni = String(10000000 + Math.floor(r() * 89999999)) + 'TRWAGMYFPDXBNJZSQVHLCKE'[Math.floor(r() * 23)];
      const cid = insClient.run({
        kind: 'cliente', first_name: fn, last_name: ln, dni,
        address: `C/ del Mar ${1 + Math.floor(r() * 120)}, 08870 Sitges`,
        email: `${fn}.${ln.split(' ')[0]}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '') + '@ejemplo.com',
        phone: '6' + String(Math.floor(r() * 1e8)).padStart(8, '0'),
        emergency1: `${pick(FIRST)} 6${String(Math.floor(r() * 1e8)).padStart(8, '0')}`,
        wa: r() > 0.4 ? 1 : 0, pm: pick(['transferencia', 'domiciliacion', 'tarjeta']),
        iban: 'ES00 0000 0000 0000 0000 0000',
      }).lastInsertRowid;
      if (r() > 0.55) insAuth.run(cid, `${pick(FIRST)} ${ln.split(' ')[0]}`, String(20000000 + Math.floor(r() * 7e7)) + 'X', '6' + String(Math.floor(r() * 1e8)).padStart(8, '0'), pick(['Hijo/a', 'Pareja', 'Amigo/a', 'Hermano/a']), r() > 0.25 ? 1 : 0, pick(['PNB', 'PER', 'Licencia de navegación', 'Patrón de moto náutica B']), r() > 0.85 ? `${season}-09-30` : null);

      const planCode = pick(['ANUAL', 'ANUAL', 'ANUAL', 'TEMPORADA', 'TEMPORADA', 'ANUAL_PLAT', 'TEMP_PLAT']);
      const usePlat = planCode.includes('PLAT') && platIdx < plat.length;
      const space = usePlat ? plat[platIdx++] : dry[dryIdx++];
      const [brand, model] = pick(MODELS);
      const bid = insBoat.run(cid, space.id, brand, model, `7-BA-${Math.floor(r() * 99)}/${20 + Math.floor(r() * 6)}`,
        `${brand === 'Yamaha' ? 'US-YAMA' : 'XX-'}${Math.floor(r() * 9000 + 1000)}${pick(['A', 'B', 'C', 'K'])}${Math.floor(r() * 900 + 100)}`,
        `${Math.floor(r() * 900 + 100)}-${Math.floor(r() * 9e6 + 1e6)}`, Math.floor(r() * 300), pick(['Funda', 'Funda', 'Funda y remolque', '']),
        pick(['desinvernada', 'desinvernada', 'invernada']), r() > 0.8 ? 'Rozadura en casco lateral' : '', Math.floor(r() * 12 + 6) * 1000).lastInsertRowid;

      const signed = r() > 0.15;
      const start = planCode.startsWith('TEMP') ? `${season}-05-01` : `${season}-01-01`;
      const end = planCode.startsWith('TEMP') ? `${season}-10-31` : `${season}-12-31`;
      const signedAt = signed ? `${season}-0${1 + Math.floor(r() * 5)}-${String(1 + Math.floor(r() * 27)).padStart(2, '0')}` : null;
      const kid = insContract.run(`${season}-${String(i + 1).padStart(4, '0')}`, cid, bid, space.id, season, start, end, signed ? 'firmado' : 'borrador', signed ? 1 : 0, signedAt, 'transferencia').lastInsertRowid;
      const items = [prods[planCode]];
      if (r() > 0.7) items.push(prods.LAVADO);
      if (r() > 0.85) items.push(prods.TAQUILLA);
      if (brand === 'Yamaha' && r() > 0.8) items.push(prods.PACK);
      if (!usePlat && r() > 0.9 && inIdx < indoor.length) { items.push(prods.INDOOR); inIdx++; }
      let total = 0;
      for (const p of items) { insItem.run(kid, p.id, p.name, 1, p.price); total += p.price; }
      if (!signed) continue;
      const issue = signedAt;
      const due = iso(new Date(new Date(issue).getTime() + 15 * 864e5));
      const roll = r();
      const status = roll > 0.12 ? 'pagado' : roll > 0.06 ? 'parcial' : 'pendiente';
      const chid = insCharge.run(cid, kid, items[0].id, bid, `Contrato ${season} · ${items.map((x) => x.name).join(' + ')}`, total, issue, due, `F${season}-${String(inv++).padStart(4, '0')}`, 1, 1, status).lastInsertRowid;
      if (status === 'pagado') insPay.run(chid, total, iso(new Date(new Date(due).getTime() - r() * 10 * 864e5)), pick(['transferencia', 'domiciliacion', 'tarjeta']));
      if (status === 'parcial') insPay.run(chid, Math.round(total / 2), due, 'transferencia');
    }
    // Plazas propias del negocio (demo)
    for (let k = 0; k < 6; k++) db.prepare("UPDATE spaces SET status='propia', notes='Moto de demostración / alquiler' WHERE id=?").run(dry[dryIdx++].id);
    db.prepare("UPDATE spaces SET status='taller' WHERE id=?").run(dry[dryIdx++].id);

    // Servicios extra puntuales
    const clients = db.prepare('SELECT c.id, b.id boat_id FROM clients c JOIN boats b ON b.client_id=c.id').all();
    for (let k = 0; k < 40; k++) {
      const c = pick(clients); const p = pick([prods.REPOSTAJE, prods.REPOSTAJE, prods.LIMPIEZA, prods.TRANSPORTE, prods.INVERNAJE, prods.MANTENIMIENTO, prods.RESCATE]);
      const m = 1 + Math.floor(r() * 11);
      const d = `${season}-${String(m).padStart(2, '0')}-${String(1 + Math.floor(r() * 27)).padStart(2, '0')}`;
      if (new Date(d) > today) continue;
      const due = iso(new Date(new Date(d).getTime() + 15 * 864e5));
      const paid = r() > 0.2;
      const id = insCharge.run(c.id, null, p.id, c.boat_id, p.name, p.price, d, due, `F${season}-${String(inv++).padStart(4, '0')}`, 1, 1, paid ? 'pagado' : 'pendiente').lastInsertRowid;
      if (paid) insPay.run(id, p.price, due, pick(['tarjeta', 'transferencia']));
    }

    // Incidencias
    const insInc = db.prepare('INSERT INTO incidents(client_id,boat_id,date,type,title,description,cost,status,created_by) VALUES(?,?,?,?,?,?,?,?,1)');
    const INC = [
      ['accidente', 'Golpe contra pantalán al atracar', 'El cliente golpea la proa contra el pantalán. Sin heridos.', 0],
      ['dano', 'Arañazo en casco durante maniobra de grúa', 'Daño leve en lateral de babor. Se documenta con fotos.', 120],
      ['infraccion_leve', 'Navegación fuera de horario', 'Regresa a las 19:15 en temporada (cierre 18h).', null],
      ['infraccion_leve', 'Moto sin funda', 'La embarcación se deja sin la funda obligatoria.', null],
      ['averia', 'No arranca tras botadura', 'Batería descargada. Se remolca a rampa.', 60],
      ['accidente', 'Caída de acompañante al embarcar', 'Contusión leve, sin asistencia médica.', null],
      ['infraccion_grave', 'Uso por persona no autorizada', 'Intenta sacar la moto un tercero no autorizado.', null],
    ];
    for (const [type, title, desc, cost] of INC) {
      const c = pick(clients);
      const m = 5 + Math.floor(r() * 5);
      insInc.run(c.id, c.boat_id, `${season}-${String(m).padStart(2, '0')}-${String(1 + Math.floor(r() * 27)).padStart(2, '0')} 12:00`, type, title, desc, cost, pick(['abierta', 'cerrada', 'cerrada']));
    }

    // Botaduras: histórico de temporada + cola para hoy y mañana
    const insL = db.prepare('INSERT INTO launch_requests(client_id,boat_id,requested_by,requested_at,desired_date,desired_time,channel,status,launched_at,returned_at,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,1)');
    for (let k = 0; k < 420; k++) {
      const c = pick(clients);
      const m = 5 + Math.floor(r() * 6); const d = 1 + Math.floor(r() * 28);
      const date = `${season}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      if (new Date(date) >= today) continue;
      const st = r() > 0.08 ? 'finalizada' : r() > 0.5 ? 'no_presentado' : 'cancelada';
      const h = 10 + Math.floor(r() * 6);
      insL.run(c.id, c.boat_id, 'Titular', `${date} 0${7 + Math.floor(r() * 2)}:${String(Math.floor(r() * 59)).padStart(2, '0')}:00`, date, `${h}:00`, pick(['telefono', 'whatsapp', 'presencial']), st, st === 'finalizada' ? `${date} ${h}:05` : null, st === 'finalizada' ? `${date} ${h + 2}:30` : null);
    }
    const now = new Date();
    for (const offset of [0, 1]) {
      const date = iso(new Date(now.getTime() + offset * 864e5));
      for (let k = 0; k < (offset ? 4 : 7); k++) {
        const c = pick(clients);
        const req = new Date(now.getTime() - (10 - k) * 37 * 60000);
        insL.run(c.id, c.boat_id, 'Titular', req.toISOString().replace('T', ' ').slice(0, 19), date, `${10 + k}:${pick(['00', '30'])}`, pick(['telefono', 'whatsapp', 'presencial']), offset === 0 && k < 2 ? 'en_agua' : offset === 0 && k < 4 ? 'confirmada' : 'pendiente', offset === 0 && k < 2 ? req.toISOString().replace('T', ' ').slice(0, 16) : null, null);
      }
    }
    // Documentación de ejemplo (solo con almacenamiento en disco)
    if ((process.env.STORAGE || 'disk') === 'disk') {
      const dir = path.resolve(process.env.UPLOAD_DIR || 'data/uploads');
      const insDoc = db.prepare('INSERT INTO documents(owner_type,boat_id,client_id,authorized_id,type,title,filename,mime,size,storage_key,expires_at,uploaded_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,1)');
      const put = (owner, ids, type, label, exp) => {
        const buf = samplePdf(label);
        const key = `${owner}/${ids[0] || ids[2] || ids[1]}/demo-${type}-${Math.floor(r() * 1e9)}.pdf`;
        fs.mkdirSync(path.dirname(path.join(dir, key)), { recursive: true });
        fs.writeFileSync(path.join(dir, key), buf);
        insDoc.run(owner, ids[0], ids[1], ids[2], type, null, `${type}.pdf`, 'application/pdf', buf.length, key, exp);
      };
      const year = (n) => `${season + n}-${String(1 + Math.floor(r() * 12)).padStart(2, '0')}-15`;
      for (const b of db.prepare("SELECT b.id, b.client_id FROM boats b JOIN clients c ON c.id=b.client_id WHERE c.kind!='propia'").all()) {
        if (r() > 0.04) put('boat', [b.id, b.client_id, null], 'permiso_navegacion', 'Permiso de navegacion', year(r() > 0.05 ? 3 : -1));
        if (r() > 0.06) put('boat', [b.id, b.client_id, null], 'seguro', 'Poliza de seguro', r() > 0.15 ? year(1) : `${season}-12-${String(20 + Math.floor(r() * 9)).padStart(2, '0')}`);
        if (r() > 0.03) put('client', [null, b.client_id, null], 'dni_propietario', 'DNI del propietario', year(5));
        if (r() > 0.08) put('client', [null, b.client_id, null], 'licencia_propietario', 'Licencia de navegacion', year(8));
      }
      for (const a of db.prepare('SELECT id, client_id, signed_doc FROM authorized_users').all()) {
        if (r() > 0.07) put('authorized', [null, a.client_id, a.id], 'dni_autorizado', 'DNI del autorizado', year(4));
        if (r() > 0.12) put('authorized', [null, a.client_id, a.id], 'licencia_autorizado', 'Licencia del autorizado', year(6));
        if (a.signed_doc) put('authorized', [null, a.client_id, a.id], 'autorizacion_firmada', 'Autorizacion firmada', null);
      }
    }
  })();
  for (const b of db.prepare('SELECT id FROM boats').all()) syncDocsComplete(b.id);

  // Solicitudes del formulario web público, pendientes de validar (ficticias)
  const c1 = db.prepare('SELECT c.first_name, c.last_name, c.phone FROM clients c WHERE c.phone IS NOT NULL ORDER BY c.id LIMIT 1 OFFSET 3').get();
  const b2 = db.prepare('SELECT b.registration FROM boats b WHERE b.registration IS NOT NULL ORDER BY b.id LIMIT 1 OFFSET 8').get();
  const ts = (h) => new Date(Date.now() - h * 36e5).toISOString().replace('T', ' ').slice(0, 19);
  const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const insW = db.prepare('INSERT INTO web_launch_requests(name,phone,boat_ref,desired_date,desired_time,notes,created_at) VALUES(?,?,?,?,?,?,?)');
  if (c1) insW.run(`${c1.first_name} ${c1.last_name || ''}`.trim(), c1.phone, null, day(1), '11:00', 'Con el depósito lleno, por favor', ts(2));
  if (b2) insW.run('Jordi Ferrer', '600 111 222', b2.registration, day(1), '16:30', null, ts(1));
  insW.run('Visitante Prueba', '699 000 999', null, day(2), '10:00', '¿Se puede alquilar una moto?', ts(0.5));
  console.log('Datos demo (ficticios) creados.');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  seedBase();
  if (process.env.SEED_DEMO) seedDemo();
}
