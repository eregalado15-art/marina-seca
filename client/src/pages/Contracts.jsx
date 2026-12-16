import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, eur, fdate } from '../api.js';
import { useData, Badge, ErrorBox, Loading, Empty, useToast, Info } from '../ui.jsx';
import { ContractEditor } from '../forms.jsx';

export default function Contracts() {
  const nav = useNavigate();
  const toast = useToast();
  const settings = useData(() => api.get('/settings'));
  const [season, setSeason] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [modal, setModal] = useState(null);
  const s = season || settings.data?.season || '';
  const { data, error, reload } = useData(() => (s ? api.get(`/contracts?season=${s}`) : Promise.resolve(null)), [s]);
  const list = (data || []).filter((k) => (!status || k.status === status || (status === 'sinfacturar' && k.status === 'firmado' && !k.charged)) &&
    (!q || `${k.client_name} ${k.number} ${k.space_code || ''} ${k.boat_name}`.toLowerCase().includes(q.toLowerCase())));
  const charge = async (k) => { try { await api.post(`/contracts/${k.id}/charge`, {}); toast('Cargo generado'); reload(); } catch (e) { toast(e.message, 'err'); } };
  const cnt = (st) => (data || []).filter((k) => k.status === st).length;
  return (
    <>
      <div className="page-head">
        <h1>Contratos <Info k="contratos.pdf" /></h1>
        <a className="btn" href="/api/contract-template.pdf" target="_blank" rel="noreferrer">Contrato en blanco (PDF)</a>
        <button className="btn primary" onClick={() => setModal({})}>+ Nuevo contrato</button>
      </div>
      <div className="toolbar">
        <select value={s} onChange={(e) => setSeason(e.target.value)} style={{ width: 120 }} aria-label="Temporada">
          {[0, 1, 2].map((i) => { const y = Number(settings.data?.season || new Date().getFullYear()) - i + 1; return <option key={y} value={y}>{y}</option>; })}
        </select>
        <Info k="contratos.season" />
        <div className="seg">
          {[['', 'Todos'], ['borrador', `Borrador (${cnt('borrador')})`], ['enviado', `Enviados (${cnt('enviado')})`], ['firmado', `Firmados (${cnt('firmado')})`], ['sinfacturar', 'Firmados sin facturar']].map(([k, l]) => (
            <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{l}</button>
          ))}
        </div>
        <input type="search" className="grow" placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} /> <Info k="contratos.status" />
      </div>
      <ErrorBox error={error} />
      {!data ? <Loading /> : list.length === 0 ? <Empty>No hay contratos.</Empty> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Nº</th><th>Cliente</th><th className="desktop-only">Servicios</th><th>Plaza</th><th className="num">Total <Info k="contratos.total" /></th><th className="num desktop-only">Cobrado</th><th>Estado</th><th /></tr></thead>
            <tbody>
              {list.map((k) => (
                <tr key={k.id}>
                  <td>{k.number}</td>
                  <td><a href={`/clientes/${k.client_id}`} onClick={(e) => { e.preventDefault(); nav(`/clientes/${k.client_id}`); }}><b>{k.client_name}</b></a><br /><small>{k.boat_name}</small></td>
                  <td className="desktop-only"><small>{k.items}</small></td>
                  <td>{k.space_code || '—'}</td>
                  <td className="num">{eur(k.total)}</td>
                  <td className="num desktop-only">{eur(k.paid)}</td>
                  <td><Badge s={k.status} /> {k.docs_complete ? '' : <small title="Documentación incompleta">📎✗</small>}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <a className="btn small" href={`/api/contracts/${k.id}/pdf`} target="_blank" rel="noreferrer">PDF</a>{' '}
                    <button className="btn small" onClick={async () => setModal({ contract: await api.get(`/contracts/${k.id}`) })}>Editar</button>{' '}
                    {k.status === 'firmado' && !k.charged && <button className="btn small primary" onClick={() => charge(k)}>Facturar</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted" style={{ fontSize: '.85rem' }}>Mostrando {list.length} contratos · {fdate(new Date().toISOString())}</p>
      {modal && <ContractEditor contract={modal.contract} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload(); toast('Contrato guardado'); }} />}
    </>
  );
}
