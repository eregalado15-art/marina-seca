// Ayuda y formación: todo el contenido sale de shared/help.js (igual que el PDF y los iconos «i»)
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { helpFor } from '../../../shared/help.js';
import { t, lang } from '../i18n.js';

export default function Help() {
  const { sections: HELP_SECTIONS, title: HELP_TITLE } = helpFor(lang);
  const loc = useLocation();
  useEffect(() => {
    const id = decodeURIComponent(loc.hash.slice(1));
    if (id) setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }, [loc.hash]);
  const go = (id) => (e) => { e.preventDefault(); history.replaceState(null, '', `#${id}`); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  return (
    <div className="help">
      <div className="page-head">
        <h1>{t("Ayuda ·")} {HELP_TITLE}</h1>
        <a className="btn primary" href={`/api/help.pdf?lang=${lang}`} download>{t("⬇ Descargar PDF de formación")}</a>
      </div>
      <p className="muted" style={{ marginTop: 0 }}>
        {t("Explicación de cada pantalla de la aplicación. Los números de las capturas corresponden a los apartados numerados de debajo. El mismo texto aparece al pasar el ratón (o tocar) sobre cada icono")} <span className="info-i" aria-hidden="true">i</span> {t("de la app.")}
      </p>
      <nav className="help-index card">
        {HELP_SECTIONS.map((s) => <a key={s.id} href={`#${s.id}`} onClick={go(s.id)}><span>{s.icon}</span>{s.title}</a>)}
      </nav>
      {HELP_SECTIONS.map((s, si) => (
        <section key={s.id} id={s.id} className="help-section card">
          <h2><span className="help-num">{si + 1}</span>{s.icon} {s.title}</h2>
          {s.route && !s.route.includes(':') && <p className="muted help-route">{t("En la app:")} <a href={s.route}>{s.route}</a></p>}
          {s.intro.map((p, i) => <p key={i}>{p}</p>)}
          {s.shot && (
            <figure className={`help-shot ${s.shot.mobile ? 'mobile' : ''}`}>
              <img src={`/help/${lang === 'en' ? 'en/' : ''}${s.shot.file}`} alt={t("Captura: {0}", s.title)} loading="lazy" />
              <figcaption>{s.title}{t(". Datos ficticios de demostración.")}</figcaption>
            </figure>
          )}
          <ol className="help-items">
            {s.items.map((it) => (
              <li key={it.key} id={`h-${it.key}`}>
                <b>{it.title}</b>
                <dl>
                  <dt>{t("Qué es")}</dt><dd>{it.what}</dd>
                  {it.means && <><dt>{t("Qué significa")}</dt><dd>{it.means}</dd></>}
                  {it.use && <><dt>{t("Para qué sirve")}</dt><dd>{it.use}</dd></>}
                </dl>
              </li>
            ))}
          </ol>
          {s.steps?.map((st) => (
            <div key={st.title} className="help-steps">
              <h3>✅ {st.title}</h3>
              <ol>{st.list.map((x, i) => <li key={i}>{x}</li>)}</ol>
            </div>
          ))}
          {s.tips?.length > 0 && <div className="help-tips">{s.tips.map((x, i) => <p key={i}>💡 {x}</p>)}</div>}
        </section>
      ))}
    </div>
  );
}
