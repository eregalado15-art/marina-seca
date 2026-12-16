import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, eur, fdate, todayISO } from '../api.js';
import { useData, Badge, ErrorBox, Loading, Empty, useToast, Info } from '../ui.jsx';
import { ChargeForm, PaymentForm } from '../forms.jsx';
import { useAuth } from '../App.jsx';

export default function Billing() {
  const nav = useNavigate();
  const toast = useToast();
  const user = useAuth();
  const [status, setStatus] = useState('open');
  const [q, setQ] = useState('');
  const [modal, setModal] = useState(null);
  const query = status === 'open' ? 'open=1' : status ? `status=${status}` : '';
  const { data, error, reload } = useData(() => api.get(`/charges?${query}&q=${encodeURIComponent(q)}`), [query, q]);
  const today = todayISO();
  const total = (data || []).reduce((s, c) => s + c.amount, 0);
  const pend = (data || []).filter((c) => ['pendiente', 'parcial'].includes(c.status)).reduce((s, c) => s + c.amount - c.paid, 0);
  const toggle = async (c, k) => { await api.put(`/charges/${c.id}`, { [k]: c[k] ? 0 : 1 }); reload(); };
  const cancel = async (c) => { if (window.confirm('¿Anular este cargo?')) { await api.put(`/charges/${c.id}`, { status: 'anulado' }); reload(); toast('Cargo anulado'); } };
  return (
    <>
      <div className="page-head">
        <h1>Cargos y cobros</h1>
        <a className="btn desktop-only" href="/api/export/cargos.csv">Exportar CSV</a>
        <button className="btn primary" onClick={() => setModal({ t: 'new' })}>+ Cargo / servicio extra</button> <Info k="cobros.new" />
      </div>
      <div className="toolbar">
        <div className="seg">
          {[['open', 'Pendientes'], ['pagado', 'Pagados'], ['anulado', 'Anulados'], ['', 'Todos']].map(([k, l]) => (
            <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{l}</button>
          ))}
        </div>
        <input type="search" className="grow" placeholder="Cliente, concepto o nº factura…" value={q} onChange={(e) => setQ(e.target.value)} /> <Info k="cobros.filter" />
      </div>
      <ErrorBox error={error} />
      {data && <p className="muted" style={{ marginTop: 0 }}>{data.length} cargos · total {eur(total)} {pend > 0 && <>· <b style={{ color: 'var(--bad)' }}>pendiente {eur(pend)}</b></>}<Info k="cobros.summary" /> <Info k="cobros.pay" /></p>}
      {!data ? <Loading /> : data.length === 0 ? <Empty>No hay cargos.</Empty> : (
        <>
        <div className="list mobile-only">
          {data.map((c) => (
            <div key={c.id} className="item">
              <div className="main" onClick={() => nav(`/clientes/${c.client_id}`)}>
                <b>{c.client_name}</b>
                <small>{c.concept}</small>
                <small>{fdate(c.issue_date)} · vence {fdate(c.due_date)}</small>
              </div>
              <div style={{ textAlign: 'right' }}>
                <b>{eur(c.amount - (c.status === 'parcial' ? c.paid : 0))}</b><br /><Badge s={c.status} />
              </div>
              {['pendiente', 'parcial'].includes(c.status) && <button className="btn small primary" onClick={() => setModal({ t: 'pay', charge: c })}>Cobrar</button>}
            </div>
          ))}
        </div>
        <div className="table-wrap desktop-only">
          <table>
            <thead><tr><th>Fecha</th><th>Cliente · concepto</th><th className="num">Importe</th><th className="num desktop-only">Pagado</th><th className="desktop-only">Vence</th><th className="desktop-only">Facturado / enviado <Info k="cobros.invoiced" /></th><th>Estado</th><th /></tr></thead>
            <tbody>
              {data.map((c) => {
                const late = ['pendiente', 'parcial'].includes(c.status) && c.due_date < today;
                return (
                  <tr key={c.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{fdate(c.issue_date)}<br /><small>{c.invoice_number}</small></td>
                    <td><a href="#" onClick={(e) => { e.preventDefault(); nav(`/clientes/${c.client_id}`); }}><b>{c.client_name}</b></a><br /><small>{c.concept}</small></td>
                    <td className="num">{eur(c.amount)}</td>
                    <td className="num desktop-only">{eur(c.paid)}</td>
                    <td className="desktop-only" style={{ color: late ? 'var(--bad)' : undefined, whiteSpace: 'nowrap' }}>{fdate(c.due_date)}{late && ' ⚠'}</td>
                    <td className="desktop-only">
                      <label className="check" style={{ display: 'inline-flex' }}><input type="checkbox" checked={!!c.invoiced} onChange={() => toggle(c, 'invoiced')} />Fact.</label>{' '}
                      <label className="check" style={{ display: 'inline-flex' }}><input type="checkbox" checked={!!c.sent} onChange={() => toggle(c, 'sent')} />Env.</label>
                    </td>
                    <td><Badge s={c.status} /></td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {['pendiente', 'parcial'].includes(c.status) && <button className="btn small primary" onClick={() => setModal({ t: 'pay', charge: c })}>Cobrar</button>}{' '}
                      {user.role === 'admin' && c.status !== 'anulado' && c.status !== 'pagado' && <button className="btn small desktop-only" onClick={() => cancel(c)}>Anular</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      )}
      {modal?.t === 'new' && <ChargeForm onClose={() => setModal(null)} onSaved={() => { setModal(null); reload(); toast('Cargo añadido'); }} />}
      {modal?.t === 'pay' && <PaymentForm charge={modal.charge} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload(); toast('Cobro registrado'); }} />}
    </>
  );
}
