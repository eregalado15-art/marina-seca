// Contrato de pupilaje en PDF, siguiendo la plantilla en Word del cliente.
// Las cláusulas y horarios se editan desde Ajustes (texto con "## Título", "- viñeta" y **negrita**).
import PDFDocument from 'pdfkit';
import path from 'node:path';

const ASSETS = path.resolve('assets');
const BLUE = '#1d4ed8';
const GREY = '#555555';
const eur = (n) => (n == null ? '' : Number(n).toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + '€');
const fmtDate = (s) => (s ? new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

export function contractPdf({ contract: k, settings: S, products, blank }) {
  const doc = new PDFDocument({ size: 'A4', margins: { top: 50, bottom: 55, left: 50, right: 50 }, bufferPages: true, info: { Title: 'Contrato de pupilaje', Author: S.company_name } });
  const W = doc.page.width - 100;
  const L = 50;
  const c = k?.client || {};
  const b = k?.boat || {};
  const items = k?.items || [];
  const has = (p) => items.some((i) => i.product_id === p.id);
  const fill = (v) => (blank ? '' : v ?? '');
  const vars = {
    '{{EMPRESA}}': (S.company_name || '').toUpperCase(),
    '{{CIF}}': S.company_cif || '',
    '{{DOMICILIO}}': S.company_address || '',
    '{{EMAIL_EMPRESA}}': S.company_email || '',
  };
  const sub = (t) => Object.entries(vars).reduce((s, [a, v]) => s.split(a).join(v), t || '');

  const ensure = (h) => { if (doc.y + h > doc.page.height - doc.page.margins.bottom) doc.addPage(); };
  const heading = (t) => { ensure(40); doc.moveDown(0.6).font('Helvetica-Bold').fontSize(11).fillColor(BLUE).text(t, L, doc.y, { width: W }).fillColor('black').moveDown(0.3); };
  const box = (x, y, checked) => {
    doc.lineWidth(0.8).rect(x, y, 9, 9).stroke();
    if (checked) doc.moveTo(x + 2, y + 4.5).lineTo(x + 4, y + 7).lineTo(x + 7.5, y + 2).lineWidth(1.4).stroke().lineWidth(0.8);
  };
  // Campo "Etiqueta: valor" con línea para rellenar
  const field = (label, value, opts = {}) => {
    ensure(20);
    const y = doc.y;
    doc.font('Helvetica').fontSize(9.5).fillColor(GREY).text(label + ':', L, y, { continued: false, width: 170 });
    const x = L + (opts.labelW || 170);
    doc.font('Helvetica-Bold').fillColor('black').text(String(value ?? ''), x + 2, y, { width: W - (x - L) - 2 });
    const yy = Math.max(doc.y, y + 12);
    doc.moveTo(x, yy).lineTo(L + W, yy).lineWidth(0.4).strokeColor('#999').stroke().strokeColor('black');
    doc.y = yy + 5;
  };
  const checkLine = (checked, text, price) => {
    doc.font('Helvetica').fontSize(9.5);
    const h = doc.heightOfString(text + (price ? ' ' + price : ''), { width: W - 20 });
    ensure(h + 6);
    const y = doc.y;
    box(L + 2, y, checked);
    doc.fillColor('black').text(text, L + 18, y, { width: W - 18, continued: !!price });
    if (price) doc.font('Helvetica-Bold').text(' ' + price);
    doc.moveDown(0.35);
  };
  // Texto con **negrita**
  const rich = (t, x, width, size = 9.5) => {
    const parts = t.split(/(\*\*[^*]+\*\*)/).filter(Boolean);
    // pdfkit recorta el espacio inicial de los fragmentos encadenados: lo pasamos al fragmento anterior
    for (let i = 1; i < parts.length; i++) if (/^\s/.test(parts[i])) { parts[i - 1] = parts[i - 1].startsWith('**') ? parts[i - 1].slice(0, -2) + ' **' : parts[i - 1] + ' '; parts[i] = parts[i].trimStart(); }
    doc.fontSize(size);
    parts.forEach((p, i) => {
      const bold = p.startsWith('**');
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').text(bold ? p.slice(2, -2) : p, i === 0 ? x : undefined, i === 0 ? doc.y : undefined, { width, align: 'justify', continued: i < parts.length - 1 });
    });
  };
  const markdown = (md) => {
    for (const block of md.split(/\n\s*\n/)) {
      const t = block.trim();
      if (!t) continue;
      if (t === '{{HORARIOS}}') { markdown(S.contract_schedule || ''); continue; }
      if (t === '{{OTROS_PRECIOS}}') { priceTable(); continue; }
      if (t.startsWith('## ')) { ensure(50); doc.moveDown(0.5).font('Helvetica-Bold').fontSize(10).fillColor('black').text(sub(t.slice(3)), L, doc.y, { width: W }).moveDown(0.25); continue; }
      const lines = t.split('\n');
      if (lines.every((l) => l.startsWith('- '))) {
        for (const l of lines) { ensure(24); const y = doc.y; doc.font('Helvetica').fontSize(9.5).text('•', L + 6, y); doc.y = y; rich(sub(l.slice(2)), L + 18, W - 18); doc.moveDown(0.2); }
        continue;
      }
      ensure(24);
      rich(sub(lines.join(' ')), L, W);
      doc.moveDown(0.4);
    }
  };
  const priceTable = () => {
    const rows = products.filter((p) => p.category === 'puntual' || p.code === 'USUARIO_EXTRA');
    ensure(40);
    let y = doc.y + 4;
    const c1 = 210;
    doc.rect(L, y, W, 16).fill('#e8eefc').fillColor('black').font('Helvetica-Bold').fontSize(9).text('CONCEPTO', L + 6, y + 4).text('PRECIO', L + c1 + 6, y + 4);
    y += 16;
    for (const p of rows) {
      const price = `${eur(p.price)}${p.unit && p.unit !== 'unidad' ? '/' + p.unit : ''} ${p.vat_included ? 'IVA incluido' : 'IVA no incluido'}${p.description ? '. ' + p.description : ''}`;
      doc.font('Helvetica').fontSize(9);
      const h = Math.max(doc.heightOfString(p.name, { width: c1 - 12 }), doc.heightOfString(price, { width: W - c1 - 12 })) + 8;
      if (y + h > doc.page.height - doc.page.margins.bottom) { doc.addPage(); y = doc.y; }
      doc.rect(L, y, W, h).lineWidth(0.4).strokeColor('#bbb').stroke().strokeColor('black');
      doc.text(p.name, L + 6, y + 4, { width: c1 - 12 }).text(price, L + c1 + 6, y + 4, { width: W - c1 - 12 });
      y += h;
    }
    doc.y = y + 8; doc.x = L;
  };

  // ---------- Cabecera ----------
  try {
    if (S.logo) doc.image(Buffer.from(S.logo.split(',')[1], 'base64'), L + W - 150, 30, { fit: [150, 48], align: 'right' });
    else doc.image(path.join(ASSETS, 'logo-default.png'), L + W - 150, 30, { fit: [150, 48], align: 'right' });
  } catch { /* sin logo */ }
  doc.font('Helvetica').fontSize(9.5).text(`En ${S.contract_city || ''} en fecha ${blank ? '______________________' : fmtDate(k.signed_at || new Date())}`, L, 50, { width: W - 160 });
  if (!blank) doc.fontSize(8.5).fillColor(GREY).text(`Contrato nº ${k.number}${k.space_code ? ' · Plaza ' + k.space_code : ''}`, L, doc.y + 2).fillColor('black');
  doc.y = 92;
  doc.font('Helvetica-Bold').fontSize(14).text(`Contrato de pupilaje de embarcación en marina seca – temporada ${blank ? S.season : k.season}`, L, doc.y, { width: W, align: 'center' });

  heading('1. Depositario');
  for (const [a, v] of [['Razón social', S.company_name], ['CIF', S.company_cif], ['Dirección social', S.company_address], ['Dirección de la marina seca', S.marina_address]]) {
    doc.font('Helvetica').fontSize(9.5).fillColor(GREY).text(`${a}: `, L + 8, doc.y, { continued: true }).fillColor('black').font('Helvetica-Bold').text(v || '');
  }

  heading('2. Información del propietario');
  field('Nombre', fill(c.first_name));
  field('Apellidos', fill(c.last_name));
  field('DNI', fill(c.dni));
  field('Dirección', fill(c.address));
  field('Email', fill(c.email));
  field('Teléfono', fill(c.phone));
  field('Contacto 1 en caso de emergencia', fill(c.emergency1));
  field('Contacto 2 en caso de emergencia', fill(c.emergency2));

  heading('3. Información de embarcación y accesorios');
  field('Marca y modelo', fill([b.brand, b.model].filter(Boolean).join(' ')));
  field('Matrícula', fill(b.registration));
  field('HIN', fill(b.hin));
  field('Número de identificación motor', fill(b.engine_number));
  field('Horas de navegación a la fecha', fill(b.hours != null ? String(b.hours) : ''));
  field('Accesorios', fill(b.accessories));
  field('Observaciones', fill([b.notes, b.damages].filter(Boolean).join('. ')));
  field('Valor aproximado de mercado', fill(b.market_value ? eur(b.market_value) : ''));
  ensure(20);
  {
    const y = doc.y + 2;
    doc.font('Helvetica').fontSize(9.5).fillColor(GREY).text('Estado actual a la firma del contrato:', L, y).fillColor('black');
    box(L + 200, y, !blank && b.winter_state === 'invernada'); doc.text('Invernada', L + 214, y);
    box(L + 290, y, !blank && b.winter_state === 'desinvernada'); doc.text('Sin invernar', L + 304, y);
    doc.y = y + 18; doc.x = L;
  }
  ensure(170);
  doc.font('Helvetica').fontSize(9.5).fillColor(GREY).text('Inspección ocular. Daños observados (marcar sobre el dibujo):', L).fillColor('black');
  {
    const y = doc.y + 6;
    try {
      doc.image(path.join(ASSETS, 'image1.png'), L, y, { fit: [170, 70] });
      doc.image(path.join(ASSETS, 'image2.png'), L + 175, y, { fit: [170, 70] });
      doc.image(path.join(ASSETS, 'image3.png'), L + 360, y, { fit: [130, 140] });
    } catch { /* imágenes opcionales */ }
    if (!blank && b.damages) doc.font('Helvetica-Oblique').fontSize(9).text('Daños anotados: ' + b.damages, L, y + 90, { width: 340 });
    doc.y = y + 150; doc.x = L;
  }

  heading('4. Servicios contratados');
  rich(`**Pupilaje:** Servicio de almacenaje de LA EMBARCACIÓN. Incluye ${S.included_users || 2} usuarios autorizados por embarcación. Incluye la botadura y retirada 1 vez al día. Selección necesaria de una opción.`, L, W);
  doc.moveDown(0.4);
  const plans = products.filter((p) => p.category === 'plan');
  for (const p of plans) checkLine(!blank && has(p), `${p.name}. ${p.description || ''}`, `${eur(p.price)} ${p.vat_included ? 'IVA incluido' : '+ IVA'}`);
  const otherPlan = items.filter((i) => !i.product_id || (i.category !== 'plan' && i.category !== 'extra'));
  checkLine(!blank && otherPlan.length > 0, `Otro periodo / otros conceptos: ${!blank && otherPlan.length ? otherPlan.map((i) => `${i.description} (${eur(i.unit_price * i.quantity)})`).join(', ') : '_______________________________  Precio ________ IVA incluido'}`);
  doc.moveDown(0.3);
  rich('**Servicios adicionales:** Selección opcional.', L, W);
  doc.moveDown(0.4);
  for (const p of products.filter((p) => p.category === 'extra')) checkLine(!blank && has(p), `${p.name}. ${p.description || ''}`, `${eur(p.price)} ${p.vat_included ? 'IVA incluido' : '+ IVA'}, por ${p.unit}.`);
  if (!blank) {
    ensure(24);
    doc.moveDown(0.2).font('Helvetica-Bold').fontSize(10.5).text(`Total servicios contratados: ${eur(k.total)} IVA incluido`, L, doc.y, { width: W, align: 'right' });
    if (k.start_date || k.end_date) doc.font('Helvetica').fontSize(9).text(`Periodo: ${fmtDate(k.start_date)} – ${fmtDate(k.end_date)}`, { width: W, align: 'right' });
  }

  heading('5. Método de pago');
  {
    ensure(20);
    const y = doc.y; const pm = blank ? '' : k.payment_method || c.payment_method;
    [['transferencia', 'Transferencia'], ['tarjeta', 'Tarjeta'], ['domiciliacion', 'Domiciliación']].forEach(([v, t], i) => { box(L + i * 130, y, pm === v); doc.font('Helvetica').fontSize(9.5).text(t, L + 14 + i * 130, y); });
    doc.y = y + 16; doc.x = L;
    field('Número de cuenta', fill(c.iban), { labelW: 110 });
  }

  heading('6. Método de comunicación');
  doc.font('Helvetica').fontSize(9.5).text('Medio por el que desea que le informemos de cambios de horario, actividades, eventos, campañas y otra información de su interés. Nunca cederemos sus datos a terceros ni recibirá información promocional ajena a LA EMPRESA. Seleccione los medios de su interés:', L, doc.y, { width: W, align: 'justify' });
  doc.moveDown(0.4);
  checkLine(!blank && !!c.comm_email, 'Email');
  checkLine(!blank && !!c.comm_whatsapp, 'Grupo de WhatsApp');

  // ---------- Cláusulas ----------
  doc.addPage();
  doc.font('Helvetica-Bold').fontSize(12).text('CLÁUSULAS', L, doc.y, { width: W, align: 'center' }).moveDown(0.5);
  markdown(S.contract_clauses || '');

  ensure(120);
  doc.moveDown(0.6).font('Helvetica').fontSize(9.5).text('Y en prueba de conformidad, las partes firman el presente contrato por duplicado,', L, doc.y, { width: W });
  {
    const y = doc.y + 14;
    doc.text('Firma Usuario principal:', L, y).text(`Firma y sello ${S.company_name}:`, L + W / 2 + 10, y);
    doc.moveTo(L, y + 70).lineTo(L + W / 2 - 20, y + 70).stroke().moveTo(L + W / 2 + 10, y + 70).lineTo(L + W, y + 70).stroke();
    if (!blank) doc.fontSize(8.5).fillColor(GREY).text(`${c.first_name || ''} ${c.last_name || ''} · ${c.dni || ''}`, L, y + 74).fillColor('black');
    doc.y = y + 90; doc.x = L;
  }

  // ---------- Anexo I: usuarios autorizados ----------
  const extras = blank ? [{}] : (k.authorized.length ? k.authorized : []);
  for (const a of extras) {
    doc.addPage();
    doc.font('Helvetica-Bold').fontSize(12).text('ANEXO I AL CONTRATO DE PUPILAJE DE EMBARCACIÓN', L, doc.y, { width: W, align: 'center' }).moveDown(0.6);
    doc.font('Helvetica-Bold').fontSize(10).text('Usuario autorizado' + (a.extra ? ' (usuario extra)' : '') + ':').moveDown(0.3);
    doc.font('Helvetica').fontSize(9.5).text('El usuario principal es responsable del cumplimiento de las normas y de que el usuario autorizado cumpla la ley y esté en poder de las habilitaciones necesarias.', { width: W }).moveDown(0.6);
    field('Nombre y apellidos', a.name || '');
    field('DNI', a.dni || '');
    field('Dirección', '');
    field('Email', a.email || '');
    field('Teléfono', a.phone || '');
    field('Contacto 1 en caso de emergencia', '');
    field('Contacto 2 en caso de emergencia', '');
    field('Relación con el propietario de la embarcación', a.relation || '', { labelW: 230 });
    doc.moveDown(1.5).text('Firma usuario autorizado:', L).moveDown(4);
    doc.moveTo(L, doc.y).lineTo(L + 220, doc.y).stroke();
  }

  // ---------- Anexo II: domiciliación ----------
  if (blank || (k.payment_method || c.payment_method) === 'domiciliacion') {
    doc.addPage();
    doc.font('Helvetica-Bold').fontSize(12).text('ANEXO II AL CONTRATO DE PUPILAJE DE EMBARCACIÓN', L, doc.y, { width: W, align: 'center' }).moveDown(0.3);
    doc.fontSize(11).text('Domiciliación de pago', { width: W, align: 'center' });
    heading('Entidad de crédito');
    field('Banco', fill(c.bank), { labelW: 120 });
    heading('Cuenta cliente');
    field('Titular (nombre o razón social)', fill(`${c.first_name || ''} ${c.last_name || ''}`.trim()));
    field('Dirección', fill(c.address));
    field('NIF', fill(c.dni));
    field('Email', fill(c.email));
    field('Teléfono de contacto', fill(c.phone));
    field('IBAN', fill(c.iban));
    field('SWIFT', fill(c.swift));
    heading('Entidad beneficiaria');
    for (const [a, v] of [['Razón social', S.company_name], ['CIF', S.company_cif], ['Dirección social', S.company_address], ['Dirección de la marina seca', S.marina_address]])
      doc.font('Helvetica').fontSize(9.5).fillColor(GREY).text(`${a}: `, L + 8, doc.y, { continued: true }).fillColor('black').font('Helvetica-Bold').text(v || '');
    doc.moveDown(1).font('Helvetica').fontSize(9.5).text('Por la presente rogamos tomen en cuenta que a partir de esta fecha, autorizo a la entidad beneficiaria arriba indicada el cargo a mi cuenta corriente en su entidad de los recibos que se generen a mi cargo. En consecuencia de lo anterior, solicito devuelvan este documento firmado a mi persona como ordenante, y envíen copia informativa a la entidad beneficiaria arriba indicada.', L, doc.y, { width: W, align: 'justify' });
    doc.moveDown(1).text('Atentamente,').moveDown(4).text('…………………………').text('El cliente');
  }

  // Pie con numeración
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(i);
    const bottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.font('Helvetica').fontSize(7.5).fillColor('#888')
      .text(`${S.company_name} · Contrato de pupilaje${blank ? '' : ' nº ' + k.number} · Página ${i + 1} de ${range.count}`, L, doc.page.height - 35, { width: W, align: 'center' });
    doc.page.margins.bottom = bottom;
  }
  doc.end();
  return doc;
}
