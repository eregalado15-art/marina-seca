import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, eur, fdate, todayISO } from '../api.js';
import { useData, Badge, ErrorBox, Loading, Empty, useToast, Info } from '../ui.jsx';
import { ChargeForm, PaymentForm } from '../forms.jsx';
import { useAuth } from '../App.jsx';
import { t } from '../i18n.js';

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
  const cancel = async (c) => { if (window.confirm(t("¿Anular este cargo?"))) { await api.put(`/charges/${c.id}`, { status: 'anulado' }); reload(); toast(t("Cargo anulado")); } };
  return (
    <>
      <div className="page-head">
        <h1>{t("Cargos y cobros")}</h1>
        <a className="btn desktop-only" href="/api/export/cargos.csv">{t("Exportar CSV")}</a>
        <button className="btn primary" onClick={() => setModal({ t: 'new' })}>{t("+ Cargo / servicio extra")}</button> <Info k="cobros.new" />
      </div>
      <div className="toolbar">
        <div className="seg">
          {[['open', t("Pendientes")], ['pagado', t("Pagados")], ['anulado', t("Anulados")], ['', t("Todos")]].map(([k, l]) => (
            <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{l}</button>
          ))}
        </div>
        <input type="search" className="grow" placeholder={t("Cliente, concepto o nº factura…")} value={q} onChange={(e) => setQ(e.target.value)} /> <Info k="cobros.filter" />
      </div>
      <ErrorBox error={error} />
      {data && <p className="muted" style={{ marginTop: 0 }}>{data.length} {t("cargos · total")} {eur(total)} {pend > 0 && <>· <b style={{ color: 'var(--bad)' }}>{t("pendiente")} {eur(pend)}</b></>}<Info k="cobros.summary" /> <Info k="cobros.pay" /></p>}
      {!data ? <Loading /> : data.length === 0 ? <Empty>{t("No hay cargos.")}</Empty> : (
        <>
        <div className="list mobile-only">
          {data.map((c) => (
            <div key={c.id} className="item">
              <div className="main" onClick={() => nav(`/clientes/${c.client_id}`)}>
                <b>{c.client_name}</b>
                <small>{c.concept}</small>
                <small>{fdate(c.issue_date)} {t("· vence")} {fdate(c.due_date)}</small>
              </div>
              <div style={{ textAlign: 'right' }}>
                <b>{eur(c.amount - (c.status === 'parcial' ? c.paid : 0))}</b><br /><Badge s={c.status} />
              </div>
              {['pendiente', 'parcial'].includes(c.status) && <button className="btn small primary" onClick={() => setModal({ t: 'pay', charge: c })}>{t("Cobrar")}</button>}
            </div>
          ))}
        </div>
        <div className="table-wrap desktop-only">
          <table>
            <thead><tr><th>{t("Fecha")}</th><th>{t("Cliente · concepto")}</th><th className="num">{t("Importe")}</th><th className="num desktop-only">{t("Pagado")}</th><th className="desktop-only">{t("Vence")}</th><th className="desktop-only">{t("Facturado / enviado")} <Info k="cobros.invoiced" /></th><th>{t("Estado")}</th><th /></tr></thead>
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
                      <label className="check" style={{ display: 'inline-flex' }}><input type="checkbox" checked={!!c.invoiced} onChange={() => toggle(c, 'invoiced')} />{t("Fact.")}</label>{' '}
                      <label className="check" style={{ display: 'inline-flex' }}><input type="checkbox" checked={!!c.sent} onChange={() => toggle(c, 'sent')} />{t("Env.")}</label>
                    </td>
                    <td><Badge s={c.status} /></td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {['pendiente', 'parcial'].includes(c.status) && <button className="btn small primary" onClick={() => setModal({ t: 'pay', charge: c })}>{t("Cobrar")}</button>}{' '}
                      {user.role === 'admin' && c.status !== 'anulado' && c.status !== 'pagado' && <button className="btn small desktop-only" onClick={() => cancel(c)}>{t("Anular")}</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      )}
      {modal?.t === 'new' && <ChargeForm onClose={() => setModal(null)} onSaved={() => { setModal(null); reload(); toast(t("Cargo añadido")); }} />}
      {modal?.t === 'pay' && <PaymentForm charge={modal.charge} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload(); toast(t("Cobro registrado")); }} />}
    </>
  );
}
