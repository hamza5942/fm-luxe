import { useEffect, useState } from 'react';
import { Download, Eye, Printer, X } from 'lucide-react';
import type { PurchaseVoucher } from '@fm-ims/shared';

const pkr = (value: number) => `PKR ${Number(value || 0).toLocaleString('en-PK')}`;

export function PurchaseVoucherHistory({ onAction }: { onAction: (message: string) => void }) {
  const [records, setRecords] = useState<PurchaseVoucher[]>([]);
  const [selected, setSelected] = useState<PurchaseVoucher | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => { void window.fmIms.listPurchaseVouchers().then(setRecords).catch(error => onAction(error instanceof Error ? error.message : 'Could not load purchase vouchers.')); };
  useEffect(() => {
    load();
    const refresh = () => load();
    window.addEventListener('fm-purchase-created', refresh);
    return () => window.removeEventListener('fm-purchase-created', refresh);
  }, []);
  const open = async (record: PurchaseVoucher) => {
    setBusy(true);
    try { setSelected(await window.fmIms.getPurchaseVoucher(record.purchase_no)); }
    catch (error) { onAction(error instanceof Error ? error.message : 'Could not load purchase details.'); }
    finally { setBusy(false); }
  };
  const print = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const result = await window.fmIms.printPurchaseVoucher(selected.purchase_no, 'A4');
      onAction(result.warning ?? (result.mode === 'silent' ? 'Purchase voucher sent to printer.' : 'Purchase voucher print preview opened.'));
    } catch (error) { onAction(error instanceof Error ? error.message : 'Could not print purchase voucher.'); }
    finally { setBusy(false); }
  };
  const printRecord = async (record: PurchaseVoucher) => {
    setBusy(true);
    try {
      const result = await window.fmIms.printPurchaseVoucher(record.purchase_no, 'A4');
      onAction(result.warning ?? (result.mode === 'silent' ? `Purchase record ${record.purchase_no} sent to printer.` : 'A4 purchase record preview opened.'));
    } catch (error) { onAction(error instanceof Error ? error.message : 'Could not print purchase record.'); }
    finally { setBusy(false); }
  };
  const exportPdf = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const result = await window.fmIms.exportPurchasePdf(selected.purchase_no);
      onAction(result.saved ? `Purchase voucher PDF saved: ${result.filePath}` : 'PDF export cancelled.');
    } catch (error) { onAction(error instanceof Error ? error.message : 'Could not export purchase PDF.'); }
    finally { setBusy(false); }
  };
  return <section className="purchase-history"><div className="purchase-history-heading"><div><h2>Purchase Vouchers / GRNs</h2><span>{records.length} purchase{records.length === 1 ? '' : 's'}</span></div></div>
    <div className="purchase-voucher-table-wrap"><table className="purchase-voucher-table"><thead><tr><th>RECEIVING RECORD</th><th>DATE</th><th>SUPPLIER</th><th>PAIRS</th><th>TOTAL COST</th><th>PAYMENT</th><th>ACTIONS</th></tr></thead><tbody>{records.map(record => <tr key={record.purchase_no}><td><b>{record.purchase_no}</b></td><td>{new Date(record.created_at).toLocaleDateString('en-PK')}</td><td>{record.supplier_name}</td><td>{record.items.length}</td><td>{pkr(record.total_cost_pkr)}</td><td>{record.payment_status}</td><td><button type="button" onClick={() => void open(record)} disabled={busy}><Eye size={13}/> View</button><button type="button" onClick={() => void printRecord(record)} disabled={busy}><Printer size={13}/> Print A4</button></td></tr>)}</tbody></table>{records.length === 0 && <div className="empty-state">No purchases recorded yet.</div>}</div>
    {selected && <div className="purchase-voucher-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setSelected(null); }}><section className="purchase-voucher-modal" role="dialog" aria-modal="true" aria-labelledby="purchase-voucher-heading">
      <header className="purchase-voucher-modal-head"><div><span>INTERNAL RECEIVING RECORD</span><h2 id="purchase-voucher-heading">Purchase Record / GRN #{selected.purchase_no}</h2></div><button type="button" className="purchase-voucher-close" onClick={() => setSelected(null)} aria-label="Close record"><X size={18}/></button></header>
      <div className="purchase-voucher-toolbar"><button type="button" onClick={() => void print()} disabled={busy}><Printer size={14}/>Print A4</button><button type="button" className="primary" onClick={() => void exportPdf()} disabled={busy}><Download size={14}/>Save A4 PDF</button></div>
      <div className="purchase-voucher-preview"><article className="purchase-voucher-paper"><header><div><b>FM LUXE</b><small>Lahore Showroom · Inventory Receiving</small></div><div className="voucher-document-title"><strong>PURCHASE VOUCHER / GRN</strong><b>#{selected.purchase_no}</b><small>{new Date(selected.created_at).toLocaleString('en-PK')}</small></div></header>
        <section className="voucher-supplier-grid"><div><small>SUPPLIER</small><b>{selected.supplier_name}</b><span>{selected.supplier_phone || 'Phone not recorded'}</span></div><div><small>SOURCE / PAYMENT</small><b>{selected.source_type.replaceAll('_', ' ')}</b><span>{selected.payment_method.replaceAll('_', ' ')} · {selected.payment_status}</span></div><div><small>NOTES</small><span>{selected.notes || 'No additional notes'}</span></div></section>
        <div className="voucher-items-table"><table><thead><tr><th>UID</th><th>Brand & Model</th><th>EUR Size</th><th>Grade</th><th>Cost (PKR)</th><th>Listed Price (PKR)</th></tr></thead><tbody>{selected.items.map(item => <tr key={item.uid}><td>{item.uid}</td><td>{item.brand} {item.model}</td><td>{item.eur_size}</td><td>{item.condition_grade}</td><td>{pkr(item.cost_pkr)}</td><td>{pkr(item.retail_price_pkr)}</td></tr>)}</tbody></table></div>
        <section className="voucher-totals"><div><span>Item count</span><b>{selected.items.length}</b></div><div><span>Subtotal cost</span><b>{pkr(selected.total_cost_pkr)}</b></div><div><span>Paid</span><b>{pkr(selected.paid_amount_pkr)}</b></div><div className="balance"><span>Balance due</span><b>{pkr(selected.balance_due_pkr)}</b></div></section>
        <section className="voucher-checklist"><b>RECEIVING CHECKLIST</b><label><input type="checkbox" checked={Boolean(selected.qc_verified_by)} readOnly/> QC inspected{selected.qc_verified_by ? ` by ${selected.qc_verified_by}` : ''}</label><label><input type="checkbox" readOnly/> UID QR stickers printed and attached</label></section>
        <footer>Internal purchasing document · Keep with supplier invoice and receiving records.</footer>
      </article></div>
    </section></div>}
  </section>;
}
