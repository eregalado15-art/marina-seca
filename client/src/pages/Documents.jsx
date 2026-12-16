import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useData, ErrorBox, Loading, Empty, Badge, Stat, Info } from '../ui.jsx';
import { DocStatus } from '../docs.jsx';
import { t } from '../i18n.js';

export default function Documents() {
  const nav = useNavigate();
  const [filter, setFilter] = useState('problemas');
  const types = useData(() => api.get('/doc-types'));
  const { data, error } = useData(() => api.get('/documents/compliance?all=1'));
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Loading />;
  const bad = data.filter((r) => !r.ok);
  const expiring = data.filter((r) => r.ok && r.expiring.length);
  const list = filter === 'problemas' ? bad : filter === 'caducan' ? expiring : data;
  return (
    <>
      <div className="page-head"><h1>{t("Documentación")}</h1></div>
      {types.data && !types.data.persistent && (
        <div className="warn-box">{t("Esta instalación guarda los archivos en un disco temporal: en la demo gratuita se borran al reiniciar. En producción hay que configurar un disco persistente (UPLOAD_DIR) o un almacenamiento S3/R2 (STORAGE=s3).")}</div>
      )}
      <div className="stats">
        <Stat label={t("Con documentación completa")} info="documentacion.ok" value={data.length - bad.length} tone="good" onClick={() => setFilter('todos')} />
        <Stat label={t("Falta o está caducada")} info="documentacion.bad" value={bad.length} tone={bad.length ? 'bad' : ''} onClick={() => setFilter('problemas')} />
        <Stat label={t("Caduca en 30 días")} info="documentacion.soon" value={expiring.length} onClick={() => setFilter('caducan')} />
      </div>
      <div className="toolbar">
        <div className="seg">
          {[['problemas', t("Con problemas")], ['caducan', t("Caducan pronto")], ['todos', t("Todo")]].map(([k, l]) => <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>)}
        </div>
      </div>
      {list.length === 0 ? <Empty>{t("Nada pendiente. 👌")}</Empty> : (
        <div className="list">
          {list.map((r) => (
            <div key={r.kind + r.id} className="auth-card click" style={{ cursor: 'pointer' }} onClick={() => nav(`/clientes/${r.client_id}`)}>
              <div className="main">
                <b>{r.kind === 'boat' ? '🚤' : '👤'} {r.name} {r.space_code && <small className="muted">{t("· plaza")} {r.space_code}</small>}</b>
                <small className="muted">{r.kind === 'boat' ? t("Embarcación de") : t("Autorizado por")} {r.client_name}</small>
              </div>
              <div style={{ minWidth: 220 }}>{r.ok && !r.expiring.length ? <Badge s="good">{t("Completa")}</Badge> : <DocStatus docs={r} />}</div>
            </div>
          ))}
        </div>
      )}
      {types.data && (
        <p className="muted" style={{ fontSize: '.85rem', marginTop: 16 }}>
          {t("Obligatorios:")} {types.data.types.filter((x) => x.required).map((x) => x.label).join(', ')}{t(". Cuando una embarcación tiene todo en regla, su contrato se marca como «documentación completa».")}
        </p>
      )}
    </>
  );
}
