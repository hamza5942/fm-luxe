import { useEffect, useMemo, useState } from 'react';
import { Printer, QrCode, Search } from 'lucide-react';
import type { InventoryCatalogItem } from '@fm-ims/shared';
import QRCode from 'qrcode';

const money = (value: string) => `PKR ${new Intl.NumberFormat('en-PK').format(Number(value) || 0)}`;

export function LabelsPage({ products, onAction }: { products: InventoryCatalogItem[]; onAction: (message: string) => void }) {
  const [query, setQuery] = useState('');
  const [format, setFormat] = useState('50 x 30 mm');
  const [selected, setSelected] = useState<string[]>([]);
  const [qrImages, setQrImages] = useState<Record<string, string>>({});
  const visible = useMemo(() => products.filter(row => `${row.itemUid} ${row.sku} ${row.brand} ${row.model} ${row.color}`.toLowerCase().includes(query.trim().toLowerCase())), [products, query]);
  const chosen = useMemo(() => products.filter(row => selected.includes(row.itemUid)), [products, selected]);
  useEffect(() => { let active = true; void Promise.all(chosen.map(async item => [item.itemUid, await QRCode.toDataURL(item.itemUid, { errorCorrectionLevel: 'H', margin: 0, width: 256 })] as const)).then(entries => { if (active) setQrImages(Object.fromEntries(entries)); }).catch(() => undefined); return () => { active = false; }; }, [chosen]);
  const toggle = (uid: string) => setSelected(current => current.includes(uid) ? current.filter(value => value !== uid) : [...current, uid]);
  const print = async () => {
    if (!selected.length) return;
    try {
      const result = await window.fmIms.printLabels({ items: chosen, profile: format });
      onAction(result.warning ?? (result.mode === 'silent' ? `${selected.length} label${selected.length === 1 ? '' : 's'} printed.` : 'Label print preview opened. Choose a printer or Save as PDF.'));
    } catch (error) { onAction(error instanceof Error ? error.message : 'Unable to send labels to the print bridge.'); }
  };

  return <div className="labels-workspace">
    <aside className="labels-sidebar">
      <header className="labels-sidebar-heading"><div className="labels-heading-icon"><QrCode size={17} /></div><div><h2>Label setup</h2><p>Select inventory and print format</p></div></header>
      <label className="labels-format-field"><span>LABEL SIZE</span><select value={format} onChange={event => setFormat(event.target.value)}><option>50 x 30 mm</option><option>40 x 25 mm</option></select></label>
      <label className="labels-search"><Search size={15} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search inventory" /></label>
      <div className="labels-list-toolbar"><span>{visible.length} items</span><div><button type="button" onClick={() => setSelected(current => [...new Set([...current, ...visible.map(row => row.itemUid)])])} disabled={!visible.length}>Select all</button><button type="button" onClick={() => setSelected([])} disabled={!selected.length}>Clear</button></div></div>
      <div className="labels-inventory-list">
        {visible.length === 0 ? <div className="labels-list-empty">{products.length ? 'No items match your search.' : 'No inventory items available.'}</div> : visible.map(row => <label className={`labels-inventory-row ${selected.includes(row.itemUid) ? 'selected' : ''}`} key={row.itemUid}>
          <input type="checkbox" checked={selected.includes(row.itemUid)} onChange={() => toggle(row.itemUid)} />
          <span><b>{row.brand} {row.model}</b><small>{row.itemUid} / {row.sku} / Size {row.size}</small></span>
          <strong>{money(String(row.pricePkr))}</strong>
        </label>)}
      </div>
      <footer className="labels-sidebar-footer"><div><span>Selected</span><b>{selected.length}</b></div><button type="button" className="labels-print-button" disabled={!selected.length} onClick={() => void print()}><Printer size={15} /> Print {selected.length || ''} label{selected.length === 1 ? '' : 's'}</button></footer>
    </aside>
    <main className="labels-stage">
      <header className="labels-stage-header"><div><span>PREVIEW CANVAS</span><h2>Print preview</h2></div><div className="labels-stage-meta"><b>{chosen.length}</b><span>selected</span><i />{format}</div></header>
      <div className="labels-stage-canvas">
        {chosen.length ? <div className="labels-preview-grid">{chosen.map((row, index) => <article className="studio-label" key={row.itemUid}>
          <div className="studio-label-top"><b>FM LUXE</b><span>{format}</span></div>
          <strong>{row.brand} {row.model}</strong><small>EUR {row.size} / GRADE {row.conditionGrade}</small>
          <div className="studio-label-bottom">{qrImages[row.itemUid] ? <img src={qrImages[row.itemUid]} alt={`QR code for ${row.itemUid}`} /> : <QrCode size={54} strokeWidth={1.5} />}<div><b>{money(String(row.pricePkr))}</b><span>UID {row.itemUid}</span><span>{row.color}</span></div></div>
          <em>{String(index + 1).padStart(2, '0')}</em>
        </article>)}</div> : <div className="labels-canvas-empty"><div><QrCode size={34} strokeWidth={1.3} /></div><b>Your label preview will appear here</b><span>Select one or more inventory items from the panel.</span></div>}
      </div>
      <footer className="labels-stage-footer"><span>QR value uses the item UID stored in inventory.</span><span>{chosen.length} label{chosen.length === 1 ? '' : 's'} ready</span></footer>
    </main>
  </div>;
}
