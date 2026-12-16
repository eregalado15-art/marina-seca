// PDF de formación: une todos los apartados de la ayuda (shared/help.js) con sus capturas.
import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { helpFor } from '../../shared/help.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const SHOT_DIRS = [path.resolve(here, '../../client/public/help'), path.resolve(here, '../../client/dist/help')];
const shotPath = (f, lang) => SHOT_DIRS.flatMap((d) => (lang === 'en' ? [path.join(d, 'en', f), path.join(d, f)] : [path.join(d, f)])).find((p) => fs.existsSync(p));

const NAVY = '#0f2d52', ACCENT = '#e8590c', GREY = '#5b6b80';
// Helvetica (WinAnsi) no tiene emojis ni algunos símbolos: se sustituyen o se quitan
const clean = (t) => String(t ?? '')
  .replace(/→/g, '>').replace(/ⓘ/g, '(i)').replace(/★/g, '*').replace(/⚠/g, '!').replace(/✓|✅/g, '')
  .replace(/[^\u0000-ɏ€–—‘’“”…•›‹·]/gu, '').replace(/\s{2,}/g, ' ').trim();

const L10N = {
  es: { what: 'Qué es', means: 'Qué significa', use: 'Para qué sirve', index: 'Índice', page: 'Página', inApp: 'En la app', fict: 'Las capturas usan datos ficticios de demostración.', shotNote: 'Los números de la captura corresponden a los apartados de debajo.', locale: 'es-ES' },
  en: { what: 'What it is', means: 'What it means', use: 'What it is for', index: 'Contents', page: 'Page', inApp: 'In the app', fict: 'Screenshots use fictitious demo data.', shotNote: 'The numbers on the screenshot match the items below.', locale: 'en-GB' },
};

export function helpPdf(res, { company = '', logo = null, lang = 'es' } = {}) {
  const { sections: HELP_SECTIONS, title: HELP_TITLE, subtitle: HELP_SUBTITLE } = helpFor(lang);
  const T = L10N[lang] || L10N.es;
  const doc = new PDFDocument({ size: 'A4', margins: { top: 56, bottom: 60, left: 56, right: 56 }, bufferPages: true, info: { Title: `${HELP_TITLE} · ${HELP_SUBTITLE}` } });
  doc.pipe(res);
  const L = 56, W = doc.page.width - 112, BOTTOM = doc.page.height - 60;
  const ensure = (h) => { if (doc.y + h > BOTTOM) doc.addPage(); };

  // Portada
  doc.rect(0, 0, doc.page.width, doc.page.height).fill(NAVY);
  if (logo) { try { doc.image(logo, L, 90, { fit: [180, 70] }); } catch { /* logo no válido */ } }
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(30).text(clean(HELP_TITLE), L, 260, { width: W });
  doc.moveDown(0.3).font('Helvetica').fontSize(16).fillColor('#9cc7f0').text(clean(HELP_SUBTITLE), { width: W });
  if (company) doc.moveDown(1.5).fontSize(13).fillColor('#ffffff').text(clean(company), { width: W });
  doc.moveDown(0.3).fontSize(11).fillColor('#9cc7f0').text(new Date().toLocaleDateString(T.locale, { day: 'numeric', month: 'long', year: 'numeric' }), { width: W });
  doc.fontSize(9).fillColor('#9cc7f0').text(T.fict, L, doc.page.height - 100, { width: W });

  // Índice (se rellena al final, cuando se conocen las páginas)
  doc.addPage();
  const indexPage = doc.bufferedPageRange().count - 1;
  const pages = [];

  HELP_SECTIONS.forEach((s, si) => {
    doc.addPage();
    pages.push(doc.bufferedPageRange().count);
    // Cabecera del apartado
    doc.rect(L, doc.y, W, 34).fill(NAVY);
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(16).text(`${si + 1}. ${clean(s.title)}`, L + 12, doc.y + 9, { width: W - 24 });
    doc.y += 14;
    if (s.route && !s.route.includes(':')) doc.font('Helvetica').fontSize(9).fillColor(GREY).text(`${T.inApp}: ${s.route}`, L, doc.y, { width: W });
    doc.moveDown(0.6);
    for (const p of s.intro) { ensure(40); doc.font('Helvetica').fontSize(10.5).fillColor('black').text(clean(p), L, doc.y, { width: W, align: 'justify', lineGap: 2 }); doc.moveDown(0.5); }

    // Captura
    const img = s.shot && shotPath(s.shot.file, lang);
    if (img) {
      const maxH = s.shot.mobile ? 380 : 300;
      const iw = s.shot.mobile ? 190 : W;
      ensure(maxH + 30);
      const y = doc.y + 4;
      const x = s.shot.mobile ? L + (W - iw) / 2 : L;
      doc.image(img, x, y, { fit: [iw, maxH], align: 'center' });
      // altura real de la imagen ajustada
      const { height: ih, width: iw0 } = doc.openImage(img);
      const scale = Math.min(iw / iw0, maxH / ih);
      doc.y = y + ih * scale + 4;
      doc.font('Helvetica-Oblique').fontSize(8).fillColor(GREY).text(T.shotNote, L, doc.y, { width: W, align: 'center' });
      doc.moveDown(0.8);
    }

    // Elementos numerados
    s.items.forEach((it, i) => {
      ensure(70);
      const y = doc.y;
      doc.circle(L + 9, y + 7, 9).fill(ACCENT);
      doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(9).text(String(i + 1), L, y + 3, { width: 18, align: 'center' });
      doc.fillColor('black').font('Helvetica-Bold').fontSize(11).text(clean(it.title), L + 26, y + 1, { width: W - 26 });
      doc.moveDown(0.15);
      for (const [lab, val] of [[T.what, it.what], [T.means, it.means], [T.use, it.use]]) {
        if (!val) continue;
        ensure(24);
        doc.font('Helvetica-Bold').fontSize(9.5).fillColor(GREY).text(`${lab}: `, L + 26, doc.y, { continued: true, width: W - 26 })
          .font('Helvetica').fillColor('black').text(clean(val), { width: W - 26, lineGap: 1 });
      }
      doc.moveDown(0.6);
    });

    // Paso a paso
    for (const st of s.steps || []) {
      ensure(60);
      doc.moveDown(0.3).font('Helvetica-Bold').fontSize(11).fillColor('#0a7a32').text(clean(st.title), L, doc.y, { width: W });
      doc.moveDown(0.2);
      st.list.forEach((x, i) => { ensure(20); doc.font('Helvetica').fontSize(10).fillColor('black').text(`${i + 1}.  ${clean(x)}`, L + 10, doc.y, { width: W - 10 }); doc.moveDown(0.15); });
      doc.moveDown(0.4);
    }
    // Consejos
    for (const t of s.tips || []) {
      ensure(36);
      const y = doc.y;
      const h = doc.heightOfString(clean(t), { width: W - 24 }) + 12;
      doc.roundedRect(L, y, W, h, 6).fill('#fff6e0');
      doc.fillColor('#7a5200').font('Helvetica').fontSize(9.5).text(clean(t), L + 12, y + 6, { width: W - 24 });
      doc.y = y + h + 6;
    }
  });

  // Índice
  doc.switchToPage(indexPage);
  doc.y = 56;
  doc.font('Helvetica-Bold').fontSize(20).fillColor(NAVY).text(T.index, L, doc.y);
  doc.moveDown(0.8);
  HELP_SECTIONS.forEach((s, si) => {
    const y = doc.y;
    doc.font('Helvetica').fontSize(12).fillColor('black').text(`${si + 1}.  ${clean(s.title)}`, L, y, { width: W - 40, link: null });
    doc.text(String(pages[si]), L + W - 40, y, { width: 40, align: 'right' });
    doc.moveTo(L, doc.y + 3).lineTo(L + W, doc.y + 3).strokeColor('#e3e8ef').lineWidth(0.5).stroke();
    doc.moveDown(0.6);
  });

  // Pies de página
  const range = doc.bufferedPageRange();
  for (let i = 1; i < range.count; i++) {
    doc.switchToPage(i);
    const by = doc.page.height - 40;
    doc.page.margins.bottom = 0;
    doc.font('Helvetica').fontSize(8).fillColor(GREY)
      .text(`${clean(HELP_TITLE)} · ${clean(company || HELP_SUBTITLE)}`, L, by, { width: W / 2, lineBreak: false })
      .text(`${T.page} ${i + 1}`, L + W / 2, by, { width: W / 2, align: 'right', lineBreak: false });
  }
  doc.end();
}
