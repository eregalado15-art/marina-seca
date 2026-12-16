// Icono «i» informativo. Los textos salen de shared/help.js (la misma fuente que la Ayuda y el PDF).
// Ordenador: se abre al pasar el ratón. Móvil: al tocar. Se cierra tocando fuera, con Esc o al desplazar.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { helpFor } from '../../shared/help.js';
import { t, lang } from './i18n.js';
const TIPS = helpFor(lang).tips;

export default function Info({ k, light }) {
  const tip = TIPS[k];
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const hoverT = useRef(null);
  const nav = useNavigate();
  const place = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const W = Math.min(320, window.innerWidth - 16);
    const left = Math.max(8, Math.min(r.left + r.width / 2 - W / 2, window.innerWidth - W - 8));
    const below = r.bottom + 8, above = r.top - 8;
    setPos({ left, width: W, top: window.innerHeight - below > 240 || above < 240 ? below : null, bottom: window.innerHeight - below > 240 || above < 240 ? null : window.innerHeight - above });
  };
  const show = () => { place(); setOpen(true); };
  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (e.type === 'keydown' && e.key !== 'Escape') return; if (e.type === 'pointerdown' && (ref.current?.contains(e.target) || e.target.closest?.('.info-pop'))) return; setOpen(false); };
    const onScroll = () => setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    window.addEventListener('scroll', onScroll, true);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); window.removeEventListener('scroll', onScroll, true); };
  }, [open]);
  if (!tip) return null;
  const hoverable = () => window.matchMedia('(hover: hover)').matches;
  return (
    <>
      <span ref={ref} className={`info-i ${light ? 'light' : ''}`} role="button" tabIndex={0} data-help={k}
        aria-label={t('Ayuda: {0}', tip.title)} aria-expanded={open}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); open ? setOpen(false) : show(); }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); open ? setOpen(false) : show(); } }}
        onMouseEnter={() => { if (hoverable()) { clearTimeout(hoverT.current); show(); } }}
        onMouseLeave={() => { if (hoverable()) hoverT.current = setTimeout(() => setOpen(false), 180); }}>i</span>
      {open && pos && createPortal(
        <div className="info-pop" role="tooltip" style={{ left: pos.left, width: pos.width, top: pos.top ?? undefined, bottom: pos.bottom ?? undefined }}
          onMouseEnter={() => clearTimeout(hoverT.current)} onMouseLeave={() => { if (hoverable()) setOpen(false); }}
          onClick={(e) => e.stopPropagation()}>
          <b>{tip.title}</b>
          <p><span>{t('Qué es')}</span>{tip.what}</p>
          {tip.means && <p><span>{t('Qué significa')}</span>{tip.means}</p>}
          {tip.use && <p><span>{t('Para qué sirve')}</span>{tip.use}</p>}
          {!k.startsWith('acceso.') && <a href={`/ayuda#h-${k}`} onClick={(e) => { e.preventDefault(); setOpen(false); nav(`/ayuda#h-${k}`); }}>{t('Ver en la ayuda: {0} →', tip.sectionTitle)}</a>}
        </div>, document.body)}
    </>
  );
}
