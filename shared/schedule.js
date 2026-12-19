// Horario de botaduras por temporadas (fases). Lo usan la portada pública, el panel de Ajustes
// y el servidor (que valida que la hora pedida esté dentro del horario).
//
// Una fase: { name, periods: [['06-01','09-15'], …], open: '09:00', close: '20:00', days: [1..7] }
//  · periods: tramos «mes-día» a «mes-día», ambos incluidos; un tramo puede cruzar el año ('11-01' a '03-31').
//  · days: días de la semana con botaduras, 1 = lunes … 7 = domingo.
//  · Si dos fases coinciden en una fecha, manda la primera de la lista.
// Las horas son las de la marina (zona horaria TZ), no las del móvil de quien pide.

export const TZ = 'Europe/Madrid';
export const STEP_MIN = 30; // franjas de media hora

// Horario de navegación del contrato 2026 (las fases más concretas van primero: manda la primera que coincide)
export const DEFAULT_PHASES = [
  { name: 'Julio y agosto', periods: [['07-01', '08-31']], open: '09:30', close: '20:00', days: [1, 2, 3, 4, 5, 6, 7] },
  { name: 'Junio', periods: [['06-01', '06-30']], open: '09:30', close: '19:00', days: [2, 3, 4, 5, 6, 7] },
  { name: 'Verano', periods: [['04-15', '09-29']], open: '10:30', close: '18:00', days: [2, 3, 4, 5, 6, 7] },
  { name: 'Invierno', periods: [['09-30', '11-30'], ['02-01', '04-14']], open: '10:30', close: '15:30', days: [1, 2, 3, 4, 5] },
  { name: 'Diciembre y enero: cerrado por descanso del personal', periods: [['12-01', '01-31']], open: '10:00', close: '16:00', days: [] },
];

const HM = /^([01]\d|2[0-3]):([0-5]\d)$/;
const MD = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const toMin = (hm) => { const m = HM.exec(hm || ''); return m ? +m[1] * 60 + +m[2] : null; };
export const toHM = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const dayNum = (iso) => Math.round(Date.parse(iso + 'T00:00:00Z') / 864e5);
export const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const isoWeekday = (iso) => { const d = new Date(iso + 'T12:00:00Z').getUTCDay(); return d === 0 ? 7 : d; };

// Limpia lo que llega del panel (o de un JSON guardado) y deja solo fases válidas
export function normalizePhases(list) {
  if (!Array.isArray(list)) return null;
  const out = [];
  for (const p of list.slice(0, 12)) {
    if (!p || typeof p !== 'object') continue;
    const periods = (Array.isArray(p.periods) ? p.periods : []).filter((r) => Array.isArray(r) && MD.test(r[0]) && MD.test(r[1])).slice(0, 6).map((r) => [r[0], r[1]]);
    const days = [...new Set((Array.isArray(p.days) ? p.days : []).map(Number).filter((d) => d >= 1 && d <= 7))].sort();
    const open = toMin(p.open), close = toMin(p.close);
    if (!periods.length || open == null || close == null || close <= open) continue;
    out.push({ name: String(p.name || '').trim().slice(0, 60) || `Fase ${out.length + 1}`, periods, open: toHM(open), close: toHM(close), days });
  }
  return out;
}

export function parsePhases(json) {
  try { const p = normalizePhases(JSON.parse(json)); if (p && p.length) return p; } catch { /* JSON no válido */ }
  return DEFAULT_PHASES;
}

const inPeriod = (md, [a, b]) => (a <= b ? md >= a && md <= b : md >= a || md <= b);
export const phaseIndexOn = (iso, phases) => phases.findIndex((p) => p.periods.some((r) => inPeriod(iso.slice(5), r)));
export const phaseOn = (iso, phases) => phases[phaseIndexOn(iso, phases)] || null;

// Horario de un día concreto: null si ese día no hay botaduras
export function dayHours(iso, phases) {
  const p = phaseOn(iso, phases);
  if (!p || !p.days.includes(isoWeekday(iso))) return null;
  return { phase: p, open: p.open, close: p.close };
}

// Fecha y hora actuales en la marina
export function nowAt(tz = TZ, d = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

// Franjas de un día. La última empieza media hora antes del cierre.
// ok = se puede pedir (dentro de horario y con la antelación mínima respecto a «now»).
export function slotsFor(iso, phases, now, noticeH = 0) {
  const h = dayHours(iso, phases);
  if (!h) return [];
  const earliest = dayNum(now.date) * 1440 + toMin(now.time) + Math.round(Number(noticeH || 0) * 60);
  const out = [];
  for (let m = toMin(h.open); m <= toMin(h.close) - STEP_MIN; m += STEP_MIN) {
    out.push({ time: toHM(m), ok: dayNum(iso) * 1440 + m >= earliest });
  }
  return out;
}

// Días (desde hoy) en los que aún queda alguna franja libre
export function openDays(phases, now, noticeH, maxDays = 60) {
  const out = [];
  for (let i = 0; i <= maxDays; i++) {
    const iso = addDays(now.date, i);
    if (slotsFor(iso, phases, now, noticeH).some((s) => s.ok)) out.push(iso);
  }
  return out;
}

// ¿Está abierta ahora la marina? y, si no, ¿cuándo abre?
export function openState(phases, now) {
  const today = dayHours(now.date, phases);
  const m = toMin(now.time);
  if (today && m >= toMin(today.open) && m < toMin(today.close)) return { open: true, today, closesAt: today.close };
  for (let i = 0; i <= 366; i++) {
    const iso = addDays(now.date, i);
    const h = dayHours(iso, phases);
    if (h && (i > 0 || m < toMin(h.open))) return { open: false, today, nextOpen: { date: iso, time: h.open, phase: h.phase } };
  }
  return { open: false, today, nextOpen: null };
}

// Valida una petición: devuelve null si vale o el motivo (en español) si no
export function checkRequest(iso, time, phases, now, noticeH) {
  const h = dayHours(iso, phases);
  if (!h) return 'Ese día no hay botaduras. Elige otro día dentro del horario de temporada.';
  const s = slotsFor(iso, phases, now, noticeH).find((x) => x.time === time);
  if (!s) return 'La hora elegida está fuera del horario de botaduras de ese día.';
  if (!s.ok) return 'La hora elegida no respeta la antelación mínima. Elige una hora más tarde.';
  return null;
}
