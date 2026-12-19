// Genera las capturas numeradas de la ayuda (datos ficticios de la demo)
// Uso: node scripts/helpshots.mjs [es|en]   (con la demo en :3111 y el simulador meteo en :3200)
import { createRequire } from 'module';
const require = createRequire(new URL('../client/', import.meta.url));
const { chromium } = require('playwright');
const LANG = process.argv[2] === 'en' ? 'en' : 'es';
const { helpFor } = await import('../shared/help.js');
const HELP_SECTIONS = helpFor(LANG).sections;
const BASE = 'http://localhost:3111', OUT = new URL(`../client/public/help/${LANG === 'en' ? 'en/' : ''}`, import.meta.url).pathname;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function ctxFor(mobile) {
  const ctx = await b.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 860 }, deviceScaleFactor: mobile ? 2 : 1.25, hasTouch: mobile,
    geolocation: { latitude: 41.2353, longitude: 1.8255 }, permissions: ['geolocation'], locale: LANG === 'en' ? 'en-GB' : 'es-ES', timezoneId: 'Europe/Madrid' });
  await ctx.addInitScript((l) => localStorage.setItem('marina_lang', l), LANG);
  await ctx.route(/open-meteo\.com|nominatim/, async (route) => {
    const u = new URL(route.request().url());
    const map = { 'api.open-meteo.com': '/v1/forecast', 'marine-api.open-meteo.com': '/v1/marine', 'geocoding-api.open-meteo.com': '/v1/search', 'nominatim.openstreetmap.org': '/reverse' };
    const r = await fetch('http://localhost:3200' + map[u.hostname] + u.search);
    route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: await r.text() });
  });
  // Sin el banner de demo ni el botón flotante de notas en las capturas
  await ctx.addInitScript(() => {
    try { localStorage.setItem('marina_demo_banner_ok', '1'); } catch { /* */ }
    document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '.notes-btn{display:none!important}'; document.head.appendChild(st); });
  });
  return ctx;
}
async function mark(p, items) {
  return p.evaluate((keys) => {
    document.querySelectorAll('.help-mark').forEach((e) => e.remove());
    const found = [];
    keys.forEach((k, i) => {
      const el = [...document.querySelectorAll(`[data-help="${k}"]`)].find((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
      if (!el) return;
      const r = el.getBoundingClientRect();
      const m = document.createElement('div');
      m.className = 'help-mark'; m.textContent = String(i + 1);
      Object.assign(m.style, { position: 'absolute', left: `${r.left + window.scrollX + r.width / 2 - 13}px`, top: `${r.top + window.scrollY - 30}px`, width: '26px', height: '26px', borderRadius: '50%',
        background: '#e8590c', color: '#fff', font: '700 14px system-ui', display: 'grid', placeItems: 'center', border: '2px solid #fff', boxShadow: '0 2px 6px rgba(0,0,0,.4)', zIndex: 9999 });
      document.body.appendChild(m); found.push(i + 1);
    });
    return found;
  }, items.map((x) => x.key));
}
const login = async (p) => {
  await p.goto(BASE + '/acceso');
  await p.fill('input[type=email]', 'admin@marina.local'); await p.fill('.pw-wrap input', 'admin1234');
  await p.click('form button.primary'); await p.waitForSelector('.stats');
};
const desk = await ctxFor(false); const dp = await desk.newPage();
const errs = []; dp.on('pageerror', (e) => errs.push(e.message));
await login(dp);
const clients = await dp.evaluate(() => fetch('/api/clients').then((r) => r.json()));
const fichaId = (clients.find((c) => c.overdue > 0) || clients[0]).id;
for (const s of HELP_SECTIONS) {
  if (!s.shot) continue;
  let p = dp, ctx;
  if (s.shot.mobile) { ctx = await ctxFor(true); p = await ctx.newPage(); await p.goto(BASE + s.route); await p.waitForTimeout(2500); }
  else { await p.goto(BASE + s.route.replace(':id', fichaId)); await p.waitForTimeout(s.id === 'mar' || s.id === 'inicio' ? 3500 : 2000); }
  if (s.id === 'acceso') { /* marca también la pestaña de acceso */ }
  await p.evaluate(() => window.scrollTo(0, 0));
  const found = await mark(p, s.items);
  const h = await p.evaluate(() => document.documentElement.scrollHeight);
  const vp = p.viewportSize();
  await p.screenshot({ path: OUT + s.shot.file, type: 'jpeg', quality: 80, fullPage: !s.shot.mobile, clip: s.shot.mobile ? undefined : { x: 0, y: 0, width: vp.width, height: Math.min(h, 1500) } });
  console.log(s.id, 'marcas', found.join(','), '/', s.items.length);
  if (ctx) await ctx.close();
}
console.log('errores', errs);
await b.close();
