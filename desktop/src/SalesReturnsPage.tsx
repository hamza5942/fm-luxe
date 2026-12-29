import { useEffect, useState, type FormEvent } from 'react';
import type { SalesReturnRecord } from '@fm-ims/shared';
import { ArrowLeftRight } from 'lucide-react';

const money = (value: number) => `PKR ${new Intl.NumberFormat('en-PK').format(value)}`;
type ReturnCandidate = { source: 'COUNTER' | 'ONLINE'; itemUid: string; pricePkr: number; referenceNo: string; orderNo: string | null };

export function SalesReturnsPage({ products, onAction, onSaved }: {
  products: string[][];
  onAction: (message: string) => void;
  onSaved: () => void;
}) {
  const [returns, setReturns] = useState<SalesReturnRecord[]>([]);
  const [returnableUids, setReturnableUids] = useState<Set<string>>(new Set());
  const [candidatesByUid, setCandidatesByUid] = useState<Map<string, ReturnCandidate>>(new Map());
  const [candidatesLoading, setCandidatesLoading] = useState(true);
  const [candidateNotice, setCandidateNotice] = useState('');
  const [itemUid, setItemUid] = useState('');
  const [resolution, setResolution] = useState<'CASH' | 'CREDIT' | 'EXCHANGE' | 'RETURN_TO_STOCK'>('RETURN_TO_STOCK');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const refreshReturns = () => window.fmIms.listSalesReturns().then(setReturns).catch(() => setReturns([]));
  useEffect(() => {
    void refreshReturns();
    if (typeof window.fmIms.listSalesReturnCandidates !== 'function') {
      setReturnableUids(new Set());
      setCandidatesLoading(false);
      onAction('Restart FM IMS to load completed counter-sale return options. Online orders are returned from Online Orders.');
      return;
    }
    void (async () => {
      let sync: Awaited<ReturnType<typeof window.fmIms.syncQueue>> | null = null;
      try { sync = await window.fmIms.syncQueue(); } catch { /* Candidate lookup still works when sync is unavailable. */ }
      try {
        const items = await window.fmIms.listSalesReturnCandidates();
        setReturnableUids(new Set(items.map(item => item.itemUid)));
        setCandidatesByUid(new Map(items.map(item => [item.itemUid, item])));
        if (items.length) setCandidateNotice('');
        else if (sync?.conflicts.length) setCandidateNotice(`A counter sale has a sync conflict: ${sync.conflicts[0].detail}`);
        else if (sync?.pending) setCandidateNotice(`${sync.pending} counter sale(s) are still waiting to sync. Check the connection and try again.`);
        else setCandidateNotice('No completed counter sales are recorded in the connected database yet.');
      } catch (error) {
        setReturnableUids(new Set());
        setCandidatesByUid(new Map());
        setCandidateNotice(error instanceof Error ? error.message : 'Could not load completed counter-sale return options.');
      } finally { setCandidatesLoading(false); }
    })();
  }, []);
  const soldItems = products.filter(row => row[6] === 'SOLD' && returnableUids.has(row[0]));

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!itemUid || !reason.trim() || saving) { onAction('Select a sold item and enter a return reason.'); return; }
    setSaving(true);
    try {
      const request = { clientTxnId: crypto.randomUUID(), itemUid, resolution, amountPkr: Number(amount) || 0, reason: reason.trim() };
      const candidate = candidatesByUid.get(itemUid);
      const result = candidate?.source === 'ONLINE' && candidate.orderNo
        ? await window.fmIms.createOnlineSalesReturn({ ...request, orderNo: candidate.orderNo })
        : await window.fmIms.createSalesReturn(request);
      onAction(`Sales return recorded · ${itemUid} · ${money(result.amountPkr)}`);
      setItemUid(''); setResolution('RETURN_TO_STOCK'); setAmount(''); setReason('');
      onSaved();
      void refreshReturns();
    } catch (error) { onAction(error instanceof Error ? error.message : 'Unable to save sales return.'); }
    finally { setSaving(false); }
  };

  return <div className="purchases-shell sales-returns-shell">
    <form className="purchase-form" onSubmit={event => void submit(event)}>
      <section className="purchase-section">
        <div className="purchase-section-heading"><div><span>01</span><div><h2>Customer return</h2><p>Select a sold pair and choose the settlement.</p></div></div></div>
        <div className="purchase-fields sales-return-fields">
          <label className="purchase-field"><span>Sold item<i aria-hidden="true">*</i></span><select value={itemUid} onChange={event => { const uid = event.target.value; setItemUid(uid); const row = soldItems.find(item => item[0] === uid); setAmount(row?.[8] ?? ''); }} required disabled={candidatesLoading}><option value="">{candidatesLoading ? 'Checking completed counter sales…' : soldItems.length ? 'Choose a completed counter sale item' : 'No returnable counter sale items'}</option>{soldItems.map(row => <option key={row[0]} value={row[0]}>{row[0]} · {row[2]} · Size {row[4]}</option>)}</select></label>
          {!candidatesLoading && soldItems.length === 0 && <p className="purchase-return-empty" role="status">{candidateNotice || 'No completed counter sale items are available. Online orders are returned from Online Orders.'}</p>}
          <label className="purchase-field"><span>Resolution</span><select value={resolution} onChange={event => setResolution(event.target.value as typeof resolution)}><option value="RETURN_TO_STOCK">Return to stock</option><option value="CASH">Cash refund</option><option value="CREDIT">Store credit</option><option value="EXCHANGE">Exchange</option></select></label>
          <label className="purchase-field"><span>Refund / credit amount (PKR)</span><input type="number" min="0" value={amount} onChange={event => setAmount(event.target.value)} placeholder="0" /></label>
          <label className="purchase-field sales-return-reason"><span>Return reason<i aria-hidden="true">*</i></span><textarea value={reason} onChange={event => setReason(event.target.value)} placeholder="Describe the reason for this return" required /></label>
        </div>
      </section>
      <section className="purchase-section sales-return-summary">
        <div className="purchase-section-heading"><div><span>02</span><div><h2>Return summary</h2><p>Review the selected item before confirming.</p></div></div></div>
        {itemUid ? <div className="sales-return-summary-card"><span>Selected item</span><b>{soldItems.find(row => row[0] === itemUid)?.[2] ?? itemUid}</b><small>{itemUid} · Size {soldItems.find(row => row[0] === itemUid)?.[4] ?? '—'}</small><div><span>Resolution</span><b>{resolution.replaceAll('_', ' ')}</b></div><div><span>Refund / credit</span><b>{money(Number(amount) || 0)}</b></div></div> : <div className="purchase-return-empty">Select a sold item to review the return details.</div>}
      </section>
      <footer className="purchase-submit-row"><span>Confirming a return makes the pair available in stock.</span><button type="submit" className="purchase-submit-button" disabled={saving || !itemUid}>{saving ? 'Saving return…' : 'Confirm sales return'}<ArrowLeftRight size={15} /></button></footer>
    </form>
    <section className="purchase-history"><div className="purchase-history-heading"><div><h2>Recorded sales returns</h2><span>{returns.length} returned item{returns.length === 1 ? '' : 's'}</span></div></div>
      <div className="table-wrap"><table><thead><tr><th>ITEM UID</th><th>RECEIPT</th><th>BRAND & MODEL</th><th>SIZE</th><th>RESOLUTION</th><th>AMOUNT</th></tr></thead><tbody>{returns.map(item => <tr key={item.returnId}><td><b>{item.itemUid}</b></td><td>{item.receiptNumber}</td><td>{item.brand} {item.model}</td><td>{item.size}</td><td>{item.resolution.replaceAll('_', ' ')}</td><td>{money(item.amountPkr)}</td></tr>)}</tbody></table></div>
      {returns.length === 0 && <div className="empty-state">No sales returns recorded yet.</div>}
    </section>
  </div>;
}
