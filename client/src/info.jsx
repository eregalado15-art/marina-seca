// Notas informativas «i». Los textos salen de shared/help.js (la misma fuente que la Ayuda y el PDF).
//  · Info: el icono. Ordenador: se abre al pasar el ratón (y se fija con un clic). Móvil: al tocar.
//  · NotesLayer (una sola en la app): muestra la nota abierta con «‹ anterior · siguiente ›»,
//    y el índice de notas de la pantalla. En el móvil sale como hoja inferior que deja ver el formulario.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { helpFor } from '../../shared/help.js';
import { t, lang } from './i18n.js';

// ---- estado compartido: qué nota está abierta ----
let store = { k: null, el: null, hover: false, index: false };
const subs = new Set();
const set = (patch) => { store = { ...store, ...patch }; subs.forEach((f) => f()); };
const useNotes = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => store);
export const openNote = (k, el, hover = false) => set({ k, el, hover, index: false });
export const closeNotes = () => set({ k: null, el: null, hover: false, index: false });
export const openNotesIndex = () => set({ k: null, el: null, hover: false, index: true });
let hoverT = null;

const tips = () => helpFor(lang).tips;
const hoverable = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const isMobile = () => window.matchMedia('(max-width: 700px)').matches;
// Notas visibles en la pantalla actual, en orden de lectura
const visibleNotes = () => [...document.querySelectorAll('[data-help]')].filter((el) => tips()[el.dataset.help] && el.getClientRects().length);

export default function Info({ k, light }) {
  const s = useNotes();
  const ref = useRef(null);
  const tip = tips()[k];
  if (!tip) return null;
  const open = s.k === k && s.el && s.el === ref.current;
  const toggle = () => (open && !s.hover ? closeNotes() : openNote(k, ref.current, false));
  return (
    <span ref={ref} className={`info-i ${light ? 'light' : ''}`} role="button" tabIndex={0} data-help={k}
      aria-label={t('Ayuda: {0}', tip.title)} aria-expanded={!!open}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle(); }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); toggle(); } }}
      onMouseEnter={() => { if (!hoverable()) return; clearTimeout(hoverT); if (!store.k || store.hover) openNote(k, ref.current, true); }}
      onMouseLeave={() => { if (hoverable() && store.hover) hoverT = setTimeout(closeNotes, 220); }}>i</span>
  );
}

// Lleva el elemento a la vista. En el móvil, a la mitad superior (la inferior la ocupa la hoja).
function bringIntoView(el) {
  const r = el.getBoundingClientRect();
  const vh = window.innerHeight;
  if (isMobile()) {
    if (r.top < 70 || r.bottom > vh * 0.5) window.scrollBy({ top: r.top - vh * 0.22, behavior: 'smooth' });
  } else if (r.top < 0 || r.bottom > vh) {
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}

export function NotesLayer({ showButton }) {
  const s = useNotes();
  const nav = useNavigate();
  const [, redraw] = useState(0);
  const mobile = isMobile();
  const active = !!(s.k || s.index);

  // Recolocar al desplazar o girar la pantalla; cerrar con Esc o tocando fuera
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const re = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => redraw((x) => x + 1)); };
    const esc = (e) => { if (e.key === 'Escape') closeNotes(); };
    const outside = (e) => {
      // composedPath: el botón pulsado puede haberse desmontado ya (al pasar del índice a una nota)
      if (e.composedPath().some((n) => n.matches?.('.info-pop, .info-i, .notes-btn, .notes-sheet, .demo-banner'))) return;
      closeNotes();
    };
    const ev = mobile ? 'click' : 'pointerdown'; // en el móvil, desplazar la página no cierra la nota
    window.addEventListener('scroll', re, true);
    window.addEventListener('resize', re);
    document.addEventListener('keydown', esc);
    document.addEventListener(ev, outside);
    document.body.classList.toggle('notes-sheet-open', mobile);
    return () => {
      window.removeEventListener('scroll', re, true); window.removeEventListener('resize', re);
      document.removeEventListener('keydown', esc); document.removeEventListener(ev, outside);
      document.body.classList.remove('notes-sheet-open'); cancelAnimationFrame(raf);
    };
  }, [active, mobile]);

  // Si la pantalla cambia y el icono desaparece, se cierra la nota
  useEffect(() => { if (s.el && !document.body.contains(s.el)) closeNotes(); });

  const list = active ? visibleNotes() : [];
  const go = (el) => { bringIntoView(el); openNote(el.dataset.help, el, false); };

  let pop = null;
  if (s.k && s.el && document.body.contains(s.el)) {
    const tip = tips()[s.k];
    const i = list.indexOf(s.el);
    const pager = list.length > 1 && i >= 0 && (
      <div className="notes-pager">
        <button type="button" onClick={() => go(list[(i - 1 + list.length) % list.length])} aria-label={t('Nota anterior')}>‹</button>
        <button type="button" className="notes-count" onClick={openNotesIndex} title={t('Índice de notas')}>{t('Nota {0} de {1}', i + 1, list.length)}</button>
        <button type="button" onClick={() => go(list[(i + 1) % list.length])} aria-label={t('Nota siguiente')}>›</button>
      </div>
    );
    const body = (
      <>
        <div className="notes-head">{pager || <span />}<button type="button" className="notes-x" onClick={closeNotes} aria-label={t('Cerrar')}>✕</button></div>
        <b>{tip.title}</b>
        <p><span>{t('Qué es')}</span>{tip.what}</p>
        {tip.means && <p><span>{t('Qué significa')}</span>{tip.means}</p>}
        {tip.use && <p><span>{t('Para qué sirve')}</span>{tip.use}</p>}
        {!s.k.startsWith('acceso.') && !s.k.startsWith('portada.') && <a href={`/ayuda#h-${s.k}`} onClick={(e) => { e.preventDefault(); closeNotes(); nav(`/ayuda#h-${s.k}`); }}>{t('Ver en la ayuda: {0} →', tip.sectionTitle)}</a>}
      </>
    );
    if (mobile) {
      pop = <div className="info-pop notes-sheet" role="dialog" aria-label={tip.title}>{body}</div>;
    } else {
      const r = s.el.getBoundingClientRect();
      const W = Math.min(340, window.innerWidth - 16);
      const left = Math.max(8, Math.min(r.left + r.width / 2 - W / 2, window.innerWidth - W - 8));
      const below = r.bottom + 8, roomBelow = window.innerHeight - below;
      const style = roomBelow > 260 || r.top < 260 ? { left, width: W, top: below } : { left, width: W, bottom: window.innerHeight - r.top + 8 };
      pop = (
        <div className="info-pop" role="dialog" aria-label={tip.title} style={style}
          onMouseEnter={() => clearTimeout(hoverT)} onMouseLeave={() => { if (store.hover) hoverT = setTimeout(closeNotes, 220); }}
          onPointerDown={() => { if (store.hover) set({ hover: false }); }}>{body}</div>
      );
    }
  } else if (s.index) {
    pop = (
      <div className="info-pop notes-sheet notes-index" role="dialog" aria-label={t('Índice de notas')}>
        <div className="notes-head"><b>{t('Notas de esta pantalla')} · {list.length}</b><button type="button" className="notes-x" onClick={closeNotes} aria-label={t('Cerrar')}>✕</button></div>
        {list.length ? (
          <ol>{list.map((el, n) => <li key={n}><button type="button" onClick={() => go(el)}>{tips()[el.dataset.help].title}</button></li>)}</ol>
        ) : <p>{t('Esta pantalla no tiene notas.')}</p>}
      </div>
    );
  }

  return createPortal(
    <>
      {showButton && !active && (
        <button type="button" className="notes-btn" onClick={openNotesIndex} aria-label={t('Índice de notas')}>
          <span className="info-i" aria-hidden="true">i</span>{t('Notas')}
        </button>
      )}
      {pop}
    </>, document.body);
}
