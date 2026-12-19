// Banner del modo demostración: explica que los datos son ficticios y cómo usar las notas ⓘ.
// Sale la primera vez; «Entendido» lo oculta en ese dispositivo.
import { useState } from 'react';
import { t } from './i18n.js';
import { openNotesIndex } from './info.jsx';

const KEY = 'marina_demo_banner_ok';

export function DemoBanner() {
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } });
  if (hidden) return null;
  const ok = () => { try { localStorage.setItem(KEY, '1'); } catch { /* sin almacenamiento */ } setHidden(true); };
  return (
    <div className="demo-banner" role="note">
      <div>
        <b>🧪 {t('Modo demostración')}</b>
        <p>{t('Todos los datos son ficticios. Los iconos ⓘ explican qué es cada parte de la pantalla; en «Notas» tienes el índice y pasas de una nota a otra con un clic.')}</p>
      </div>
      <div className="demo-actions">
        <button type="button" className="btn" onClick={openNotesIndex}><span className="info-i" aria-hidden="true">i</span> {t('Ver notas')}</button>
        <button type="button" className="btn primary" onClick={ok}>{t('Entendido')}</button>
      </div>
    </div>
  );
}
