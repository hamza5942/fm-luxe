import { useEffect, useState, type FormEvent } from 'react';
import type { PurchaseRecord, PurchaseReturnRecord } from '@fm-ims/shared';
import { ArrowLeftRight } from 'lucide-react';

const money = (value: number) => `PKR ${new Intl.NumberFormat('en-PK').format(value)}`;

export function PurchaseReturnsPage({ products, onAction, onSaved }: {
  products: string[][];
  onAction: (message: string) => void;
  onSaved: () => void;
}) {
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [returns, setReturns] = useState<PurchaseReturnRecord[]>([]);
  const [purchaseId, setPurchaseId] = useState('');
  const [debitNoteRef, setDebitNoteRef] = useState('');
  const [reason, setReason] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [credits, setCredits] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const refreshReturns = () => window.fmIms.listPurchaseReturns().then(setReturns).catch(() => setReturns([]));
  useEffect(() => {
    void window.fmIms.listPurchases().then(setPurchases).catch(() => setPurchases([]));
    void refreshReturns();
  }, []);

  const statusByUid = new Map(products.map(row => [row[0], row[6]]));
  const purchaseChoices = [...new Map(purchases.map(item => [item.purchaseId, item])).values()];
  const eligible = purchases.filter(item => item.purchaseId === purchaseId && statusByUid.get(item.itemUid) === 'IN STOCK');
  const total = selected.reduce((sum, uid) => sum + (Number(credits[uid]) || 0), 0);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!purchaseId || !selected.length || !reason.trim() || saving) {
      onAction('Choose an original purchase, at least one in-stock pair, and a reason.');
      return;
    }
    setSaving(true);
    try {
      const result = await window.fmIms.createPurchaseReturn({
        clientTxnId: crypto.randomUUID(), purchaseId, debitNoteRef: debitNoteRef.trim() || null, reason: reason.trim(),
        items: selected.map(itemUid => ({ itemUid, debitValuePkr: Number(credits[itemUid]) || 0, reason: reason.trim() })),
      });
      onAction(`Purchase return saved · ${result.itemCount} item${result.itemCount === 1 ? '' : 's'} · ${money(result.totalCreditPkr)}`);
      setPurchaseId(''); setDebitNoteRef(''); setReason(''); setSelected([]); setCredits({});
      onSaved();
      void window.fmIms.listPurchases().then(setPurchases).catch(() => undefined);
      void refreshReturns();
    } catch (error) {
      onAction(error instanceof Error ? error.message : 'Unable to save purchase return.');
    } finally { setSaving(false); }
  };

  return <div className="purchases-shell purchase-returns-shell">
    <form className="purchase-form" onSubmit={event => void submit(event)}>
      <section className="purchase-section">
        <div className="purchase-section-heading"><div><span>01</span><div><h2>Supplier return</h2><p>Select the original purchase and the pairs to return.</p></div></div></div>
        <div className="purchase-fields purchase-return-fields">
          <label className="purchase-field"><span>Original purchase<i aria-hidden="true">*</i></span><select value={purchaseId} onChange={event => { setPurchaseId(event.target.value); setSelected([]); setCredits({}); }} required><option value="">Choose supplier and invoice</option>{purchaseChoices.map(item => <option key={item.purchaseId} value={item.purchaseId}>{item.supplier} · {item.invoiceRef}</option>)}</select></label>
          <label className="purchase-field"><span>Debit note reference</span><input value={debitNoteRef} onChange={event => setDebitNoteRef(event.target.value)} placeholder="Optional reference" /></label>
          <label className="purchase-field"><span>Return reason<i aria-hidden="true">*</i></span><textarea value={reason} onChange={event => setReason(event.target.value)} placeholder="Describe why these pairs are being returned" required /></label>
        </div>
      </section>
      <section className="purchase-section purchase-return-items-section">
        <div className="purchase-section-heading"><div><span>02</span><div><h2>Items to return</h2><p>Only pairs currently in stock can be selected.</p></div></div><span className="purchase-return-count">{selected.length} selected</span></div>
        <div className="purchase-return-items">
          {!purchaseId ? <div className="purchase-return-empty">Choose a purchase to view its items.</div> : eligible.length === 0 ? <div className="purchase-return-empty">No in-stock pairs are available in this purchase.</div> : eligible.map(item => <label className={`purchase-return-item ${selected.includes(item.itemUid) ? 'selected' : ''}`} key={item.itemUid}>
            <input type="checkbox" checked={selected.includes(item.itemUid)} onChange={() => {
              setSelected(current => current.includes(item.itemUid) ? current.filter(uid => uid !== item.itemUid) : [...current, item.itemUid]);
              setCredits(current => ({ ...current, [item.itemUid]: current[item.itemUid] ?? String(item.unitCostPkr) }));
            }} />
            <span className="purchase-return-item-info"><b>{item.brand} {item.model}</b><small>{item.itemUid} · Size {item.size} · Grade {item.conditionGrade}</small></span>
            <span className="purchase-return-item-credit"><small>Debit (PKR)</small><input aria-label={`Debit value for ${item.itemUid}`} type="number" min="0" value={credits[item.itemUid] ?? String(item.unitCostPkr)} disabled={!selected.includes(item.itemUid)} onChange={event => setCredits(current => ({ ...current, [item.itemUid]: event.target.value }))} /></span>
          </label>)}
        </div>
        <div className="purchase-total-row"><span>Supplier credit total</span><b>{money(total)}</b></div>
      </section>
      <footer className="purchase-submit-row"><span>Returned pairs leave available inventory.</span><button type="submit" className="purchase-submit-button" disabled={saving || !purchaseId || selected.length === 0}>{saving ? 'Saving return…' : 'Submit supplier return'}<ArrowLeftRight size={15} /></button></footer>
    </form>
    <section className="purchase-history"><div className="purchase-history-heading"><div><h2>Recorded purchase returns</h2><span>{returns.length} item{returns.length === 1 ? '' : 's'}</span></div></div>
      <div className="table-wrap"><table><thead><tr><th>ITEM UID</th><th>SUPPLIER / DEBIT NOTE</th><th>BRAND & MODEL</th><th>SIZE</th><th>REASON</th><th>CREDIT</th></tr></thead><tbody>{returns.map(item => <tr key={`${item.returnId}-${item.itemUid}`}><td><b>{item.itemUid}</b></td><td>{item.supplier}<small className="subcell">{item.debitNoteRef ?? 'No note'}</small></td><td>{item.brand} {item.model}</td><td>{item.size}</td><td>{item.reason}</td><td>{money(item.debitValuePkr)}</td></tr>)}</tbody></table></div>
      {returns.length === 0 && <div className="empty-state">No supplier returns recorded yet.</div>}
    </section>
  </div>;
}
