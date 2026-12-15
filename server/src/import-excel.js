// Importa el Excel actual de la marina (hoja "BBDD", una fila por CASILLA) a la base de datos.
//
//   node src/import-excel.js ruta/al/EXCEL.xlsx [--season 2026] [--sheet BBDD] [--zone "Marina seca descubierta"] [--dry-run]
//
// Crea plazas, clientes, embarcaciones, usuarios autorizados, contratos con sus líneas
// (plan + indoor, lavado, taquilla, plataforma, pack completo) y, si la fila dice
// FACTURADO / FAC.PAGADA = SI, el cargo y el pago correspondientes.
// Es seguro repetirlo: las plazas existentes se reutilizan y los clientes se detectan por DNI o nombre.
import ExcelJS from 'exceljs';
import { db, getSetting, tx } from './db.js';
import { seedBase } from './seed.js';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--') && !/^\d{4}$/.test(a));
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const DRY = args.includes('--dry-run');
if (!file) { console.error('Uso: node src/import-excel.js EXCEL.xlsx [--season 2026] [--sheet BBDD] [--dry-run]'); process.exit(1); }

seedBase();
const season = Number(opt('season', getSetting('season')));
const sheetName = opt('sheet', 'BBDD');
const zoneName = opt('zone', 'Marina seca descubierta');

const val = (c) => {
  let v = c?.value;
  if (v && typeof v === 'object') v = v.result ?? v.text ?? (v.richText ? v.richText.map((r) => r.text).join('') : null);
  if (v === undefined || v === null) return null;
  if (typeof v === 'string') { v = v.trim(); if (v.startsWith('=')) v = v.slice(1); }
  return v === '' ? null : v;
};
const yes = (v) => /^s[ií]/i.test(String(v || ''));
const num = (v) => (v == null || v === '' || isNaN(Number(v)) ? 0 : Number(v));
const cap = (s) => (s == null ? null : String(s).trim().toLowerCase().replace(/(^|[\s(\-/])\p{L}/gu, (m) => m.toUpperCase()));
const NA = /^(no aplica|no tiene|libre)$/i;
const clean = (v) => (v == null || NA.test(String(v).trim()) ? null : String(v).trim());

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(file);
const ws = wb.getWorksheet(sheetName);
if (!ws) { console.error(`No existe la hoja "${sheetName}". Hojas: ${wb.worksheets.map((w) => w.name).join(', ')}`); process.exit(1); }

// Cabeceras por nombre (tolerante a espacios y mayúsculas)
const head = {};
ws.getRow(1).eachCell((c, i) => { const h = String(val(c) || '').trim().toUpperCase(); if (h && !(h in head)) head[h] = i; });
const col = (row, name) => (head[name] ? val(row.getCell(head[name])) : null);

const products = Object.fromEntries(db.prepare('SELECT * FROM products').all().map((p) => [p.code, p]));
const planFor = (plan, tarifa) => {
  const t = `${plan || ''} ${tarifa || ''}`.toUpperCase();
  const plat = t.includes('PLATAFORMA');
  if (t.includes('ANUAL')) return plat ? products.ANUAL_PLAT : products.ANUAL;
  if (t.includes('TEMPOR')) return plat ? products.TEMP_PLAT : products.TEMPORADA;
  return null;
};

let zone = db.prepare('SELECT * FROM zones WHERE name=?').get(zoneName);
const stats = { rows: 0, libres: 0, propias: 0, clientes: 0, clientesReutilizados: 0, barcos: 0, contratos: 0, cargos: 0, pagos: 0, avisos: [] };

const run = tx(() => {
  if (!zone) zone = { id: db.prepare('INSERT INTO zones(name) VALUES(?)').run(zoneName).lastInsertRowid };
  let ownClient = db.prepare("SELECT id FROM clients WHERE kind='propia' ORDER BY id LIMIT 1").get();
  const getOwn = () => (ownClient ||= { id: db.prepare("INSERT INTO clients(kind,first_name) VALUES('propia',?)").run(getSetting('company_name') || 'Propia').lastInsertRowid }).id;

  ws.eachRow((row, r) => {
    if (r === 1) return;
    const casilla = col(row, 'CASILLA');
    if (casilla == null || isNaN(Number(casilla))) return;
    stats.rows++;
    const code = String(Number(casilla));
    const decl = String(col(row, 'DECLARACION') || '').toUpperCase();
    let space = db.prepare('SELECT * FROM spaces WHERE code=?').get(code);
    if (!space) space = { id: db.prepare('INSERT INTO spaces(zone_id,code) VALUES(?,?)').run(zone.id, code).lastInsertRowid };

    const nombre = clean(col(row, 'NOMBRE'));
    if (decl === 'LIBRE' || !nombre) { db.prepare("UPDATE spaces SET status='disponible' WHERE id=?").run(space.id); stats.libres++; return; }
    if (decl === 'TALLER') db.prepare("UPDATE spaces SET status='taller' WHERE id=?").run(space.id);

    const propia = decl === 'PROPIA';
    let clientId;
    if (propia) {
      clientId = getOwn();
      db.prepare("UPDATE spaces SET status='propia', notes=? WHERE id=?").run(nombre, space.id);
      stats.propias++;
    } else {
      const dni = clean(col(row, 'DNI'));
      const apellidos = clean(col(row, 'APELLIDOS'));
      const existing = dni
        ? db.prepare('SELECT id FROM clients WHERE UPPER(dni)=UPPER(?)').get(dni)
        : db.prepare('SELECT id FROM clients WHERE UPPER(first_name)=UPPER(?) AND COALESCE(UPPER(last_name),\'\')=COALESCE(UPPER(?),\'\')').get(nombre, apellidos);
      if (existing) { clientId = existing.id; stats.clientesReutilizados++; }
      else {
        const email = clean(col(row, 'EMAIL'));
        clientId = db.prepare(`INSERT INTO clients(kind,first_name,last_name,dni,email,phone,emergency1,comm_email,comm_whatsapp,notes)
          VALUES(?,?,?,?,?,?,?,?,?,?)`).run(
          /^[A-HJ-NP-SUVW]\d{7}/i.test(dni || '') ? 'empresa' : 'cliente', cap(nombre), cap(apellidos), dni,
          email ? email.toLowerCase() : null, clean(col(row, 'TELEFONO')) && String(col(row, 'TELEFONO')).replace(/\.0$/, ''),
          clean(col(row, 'EMERGENCIA')), email ? 1 : 0, yes(col(row, 'WHATSAPP')) ? 1 : 0,
          `Importado del Excel (casilla ${code}, ${decl || 'sin declaración'})`,
        ).lastInsertRowid;
        stats.clientes++;
        const aut = clean(col(row, 'TAQUILLA 2'));
        if (aut) for (const a of aut.split(/[\/,]/).map((x) => x.trim()).filter(Boolean)) {
          const m = a.match(/^(.*?)\s+([A-Z]{0,2}\d{6,8}[A-Z]?)$/i);
          db.prepare("INSERT INTO authorized_users(client_id,name,dni,signed_doc,status,valid_from,notes,created_at) VALUES(?,?,?,?,'activo',?,'Importado del Excel',datetime('now'))").run(clientId, cap(m ? m[1] : a), m ? m[2] : null, yes(col(row, 'AUTORIZADOS COMPLETADO CORRECTAMENTE')) ? 1 : 0, `${season}-01-01`);
        }
      }
    }

    // Embarcación
    const estado = String(col(row, 'ESTADO') || '').toUpperCase();
    const occupied = db.prepare('SELECT id FROM boats WHERE space_id=? AND active=1').get(space.id);
    const boatId = db.prepare(`INSERT INTO boats(client_id,space_id,brand,model,registration,hin,engine_number,accessories,winter_state,damages,notes)
      VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(
      clientId, occupied ? null : space.id, cap(clean(col(row, 'MARCA'))), clean(col(row, 'MODELO')), clean(col(row, 'MATRICULA')),
      clean(col(row, 'BASTIDOR')), clean(col(row, 'MOTOR')), clean(col(row, 'ACCESORIOS')),
      estado.startsWith('INVERN') ? 'invernada' : estado.includes('DESI') ? 'desinvernada' : 'no_aplica',
      /^no$/i.test(String(col(row, 'DAÑOS') || '')) ? null : clean(col(row, 'DAÑOS')), propia ? nombre : null,
    ).lastInsertRowid;
    if (occupied) stats.avisos.push(`Casilla ${code}: ya estaba ocupada; la embarcación se importa sin plaza`);
    stats.barcos++;
    if (propia) return;

    // Contrato de la temporada
    const plan = planFor(col(row, 'PLAN'), col(row, 'TARIFA'));
    const planPrice = num(col(row, '€PLAN'));
    const items = [];
    if (plan || planPrice) items.push({ p: plan, d: plan ? plan.name : String(col(row, 'PLAN') || 'Pupilaje'), price: planPrice || plan?.price || 0 });
    for (const [h, code2] of [['INDOOR', 'INDOOR'], ['LAVADO', 'LAVADO'], ['TAQUILLA', 'TAQUILLA'], ['COMPLETO', 'PACK']]) {
      if (yes(col(row, h))) items.push({ p: products[code2], d: products[code2]?.name || h, price: num(col(row, '€' + h)) });
    }
    if (yes(col(row, 'PLATAFORMA')) && num(col(row, '€PLATAFORMA'))) items.push({ p: null, d: 'Plataforma en lámina de agua', price: num(col(row, '€PLATAFORMA')) });
    if (!items.length) return;
    const signed = yes(col(row, 'FIRMADO'));
    const temp = /TEMPOR/i.test(`${col(row, 'PLAN')} ${col(row, 'TARIFA')}`);
    const n = db.prepare('SELECT COUNT(*) n FROM contracts WHERE season=?').get(season).n + 1;
    const kid = db.prepare(`INSERT INTO contracts(number,client_id,boat_id,space_id,season,start_date,end_date,status,docs_complete,billing_notes,signed_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(`${season}-${String(n).padStart(4, '0')}`, clientId, boatId, space.id, season,
      temp ? `${season}-05-01` : `${season}-01-01`, temp ? `${season}-10-31` : `${season}-12-31`, signed ? 'firmado' : 'borrador',
      yes(col(row, 'DOC.COMPLETA')) ? 1 : 0, clean(col(row, 'OBSERVACIONES FACTURACION')), signed ? `${season}-01-01` : null).lastInsertRowid;
    for (const it of items) db.prepare('INSERT INTO contract_items(contract_id,product_id,description,quantity,unit_price) VALUES(?,?,?,1,?)').run(kid, it.p?.id || null, it.d, it.price);
    stats.contratos++;

    // Si el Excel tiene un TOTAL distinto (descuentos), se respeta en el cargo
    const sum = items.reduce((s, i) => s + i.price, 0);
    const total = num(col(row, 'TOTAL')) || sum;
    if (Math.abs(total - sum) > 0.01) db.prepare('INSERT INTO contract_items(contract_id,description,quantity,unit_price) VALUES(?,?,1,?)').run(kid, 'Ajuste / descuento (según Excel)', total - sum);
    if (yes(col(row, 'FACTRUADO')) || yes(col(row, 'FACTURADO'))) {
      const chId = db.prepare(`INSERT INTO charges(client_id,contract_id,boat_id,concept,amount,issue_date,due_date,invoiced,sent,status)
        VALUES(?,?,?,?,?,?,?,1,?,'pendiente')`).run(clientId, kid, boatId, `Contrato ${season} · ${items.map((i) => i.d).join(' + ')}`, total,
        `${season}-01-15`, `${season}-01-30`, yes(col(row, 'FAC.ENVIADA')) ? 1 : 0).lastInsertRowid;
      stats.cargos++;
      if (yes(col(row, 'FAC.PAGADA'))) {
        db.prepare("INSERT INTO payments(charge_id,amount,date,method,reference) VALUES(?,?,?,'transferencia','Importado del Excel')").run(chId, total, `${season}-01-30`);
        db.prepare("UPDATE charges SET status='pagado' WHERE id=?").run(chId);
        stats.pagos++;
      }
    }
  });
  if (DRY) throw Object.assign(new Error('dry-run'), { dry: true });
});

try { run(); } catch (e) { if (!e.dry) throw e; console.log('Simulación (--dry-run): no se ha guardado nada.'); }
console.log(`Filas: ${stats.rows} · libres: ${stats.libres} · propias: ${stats.propias} · clientes nuevos: ${stats.clientes} (reutilizados ${stats.clientesReutilizados}) · embarcaciones: ${stats.barcos} · contratos: ${stats.contratos} · cargos: ${stats.cargos} · pagos: ${stats.pagos}`);
if (stats.avisos.length) console.log('Avisos:\n - ' + stats.avisos.join('\n - '));
