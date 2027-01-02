'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, Download, Eye, PackagePlus, Plus, Printer, RefreshCw, Search, X } from 'lucide-react';
import QRCode from 'qrcode';
import { installAdminBridge } from '../admin-bridge';
import type { AuthSession } from '../desktop/authService';
import './modules.css';

type ModuleKind = 'items' | 'purchases';
type ItemRecord = {
  itemUid: string; sku: string; model: string; brand: string; category: string | null; classSilhouette: string;
  size: string; color: string; conditionGrade: string; unitCostPkr: number; pricePkr: number;
  saleDiscountPercent: number; alias: string; supplier: string; active: boolean; status: string;
  binLocation: string | null; qrPayload: string; qrDataUrl?: string; qrSvg?: string;
};
type PurchaseLine = {
  itemUid: string; itemCode: string; itemName: string; brand: string; size: string; conditionGrade: string;
  quantity: number; purchasePricePkr: number; discountPercent: number; discountPkr: number; lineTotalPkr: number;
  color: string; category: string; alias: string; classSilhouette: string; pricePkr: number; status?: string;
  existingItem?: boolean; binLocation?: string | null;
};
type PurchaseRecord = {
  purchaseId: string; purchaseNo: string; invoiceNo: string; status: string; posted: boolean; date: string;
  printCounter: number; godown: string; supplierName: string; supplierPhone: string | null;
  supplierInvoiceNo: string; supplierInvoiceDate: string | null; supplierAmountPkr: number;
  grnNo: string | null; ntn: string | null; remarks: string | null; printBalance: boolean;
  discountPercent: number; flatDiscountPkr: number; miscPkr: number; totalPkr: number; items: PurchaseLine[];
};
type ItemForm = Omit<ItemRecord, 'qrPayload' | 'qrDataUrl' | 'qrSvg'>;

const money = (value: number) => `PKR ${new Intl.NumberFormat('en-PK').format(Number(value) || 0)}`;
const today = () => new Date().toISOString().slice(0, 10);
const makeUid = () => `FM-LX-${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}-${String(Math.floor(Math.random() * 1000)).padStart(3, '0')}`;
const emptyItem = (): ItemForm => ({
  itemUid: makeUid(), sku: '', model: '', brand: '', category: '', classSilhouette: '', size: '', color: '',
  conditionGrade: 'A • Excellent', unitCostPkr: 0, pricePkr: 0, saleDiscountPercent: 0, alias: '', supplier: '',
  active: true, status: 'IN_STOCK', binLocation: null,
});
const emptyLine = (): PurchaseLine => ({
  itemUid: makeUid(), itemCode: '', itemName: '', brand: '', size: '', conditionGrade: 'A • Excellent',
  quantity: 1, purchasePricePkr: 0, discountPercent: 0, discountPkr: 0, lineTotalPkr: 0, color: '', category: '',
  alias: '', classSilhouette: '', pricePkr: 0, existingItem: false, binLocation: null,
});
const errorText = (error: unknown) => error instanceof Error ? error.message : 'The request could not be completed.';
const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);

export function BusinessModule({ kind }: { kind: ModuleKind }) {
  installAdminBridge();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let active = true;
    void window.fmIms.authSession().then(value => { if (active) setSession(value); }).catch(() => { if (active) setSession(null); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const notify = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(''), 3500); };
  if (loading) return <main className="module-state">Connecting to FM Luxe…</main>;
  if (!session) return <main className="module-state"><section><b>FM Luxe Software</b><p>Sign in to FM Luxe first, then open this module again.</p><Link href="/">Return to sign in</Link></section></main>;
  if (session.role !== 'ADMIN') return <main className="module-state"><section><b>Administrator access required</b><p>This module manages stock and supplier records.</p><Link href="/">Return to FM Luxe</Link></section></main>;
  return (
    <main className="business-module">
      <header className="module-topbar">
        <Link className="module-brand" href="/">FM LUXE <span>OPERATIONS</span></Link>
        <nav>
          <Link href="/items" aria-current={kind === 'items' ? 'page' : undefined}>Items</Link>
          <Link href="/purchases" aria-current={kind === 'purchases' ? 'page' : undefined}>Purchases</Link>
        </nav>
        <div className="module-user">
          <span>{session.email}</span>
          <Link href="/">Dashboard <ArrowLeft size={13} /></Link>
        </div>
      </header>
      {kind === 'items' ? <ItemsModule notify={notify} /> : <PurchasesModule notify={notify} />}
      {notice && <div className="module-toast" role="status">{notice}</div>}
    </main>
  );
}

export function ItemsModule({ notify, onChanged }: { notify: (value: string) => void; onChanged?: () => void }) {
  const [tab, setTab] = useState<'Detail' | 'List'>('Detail');
  const [form, setForm] = useState<ItemForm>(emptyItem);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState<ItemRecord | null>(null);
  const [rows, setRows] = useState<ItemRecord[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sort, setSort] = useState<'itemUid' | 'brand' | 'size' | 'status' | 'pricePkr'>('itemUid');
  const [ascending, setAscending] = useState(true);
  const [busy, setBusy] = useState(false);
  const [qrItem, setQrItem] = useState<ItemRecord | null>(null);
  const [qrData, setQrData] = useState('');
  const [previewQr, setPreviewQr] = useState('');
  const formRef = useRef<HTMLFormElement | null>(null);

  const load = async () => {
    const query = new URLSearchParams({ search, limit: '200' });
    if (statusFilter) query.set('status', statusFilter);
    try { setRows(await window.fmIms.adminRequest<ItemRecord[]>(`/api/items?${query}`)); }
    catch (error) { notify(errorText(error)); }
  };
  useEffect(() => { void load(); }, [search, statusFilter]);

  useEffect(() => {
    let active = true;
    const payload = saved?.qrDataUrl
      ? Promise.resolve(saved.qrDataUrl)
      : QRCode.toDataURL(saved?.qrPayload || form.itemUid || 'FM-LX', { width: 160, margin: 1, errorCorrectionLevel: 'H' });
    void payload.then(img => { if (active) setPreviewQr(img); }).catch(() => undefined);
    return () => { active = false; };
  }, [saved, form.itemUid]);

  useEffect(() => {
    let active = true;
    if (!qrItem) { setQrData(''); return; }
    const value = qrItem.qrDataUrl
      ? Promise.resolve(qrItem.qrDataUrl)
      : QRCode.toDataURL(qrItem.qrPayload || qrItem.itemUid, { width: 240, margin: 1, errorCorrectionLevel: 'H' });
    void value.then(image => { if (active) setQrData(image); });
    return () => { active = false; };
  }, [qrItem]);

  const ordered = useMemo(() => [...rows].sort((a, b) => {
    const left = a[sort], right = b[sort];
    const compare = typeof left === 'number' && typeof right === 'number'
      ? left - right
      : String(left ?? '').localeCompare(String(right ?? ''));
    return ascending ? compare : -compare;
  }), [rows, sort, ascending]);

  const update = <K extends keyof ItemForm>(key: K, value: ItemForm[K]) => setForm(current => ({ ...current, [key]: value }));
  const reset = () => { setForm(emptyItem()); setEditing(false); setSaved(null); };

  const save = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      const result = await window.fmIms.adminRequest<ItemRecord>(
        editing ? `/api/items/${encodeURIComponent(form.itemUid)}` : '/api/items',
        editing ? 'PATCH' : 'POST',
        form,
      );
      setSaved(result); setForm(result); setEditing(true); await load(); onChanged?.();
      notify(editing ? 'Item updated and QR refreshed.' : 'Item saved and QR generated.');
    } catch (error) { notify(errorText(error)); }
    finally { setBusy(false); }
  };

  const edit = async (uid: string) => {
    setBusy(true);
    try {
      const item = await window.fmIms.adminRequest<ItemRecord>(`/api/items/${encodeURIComponent(uid)}`);
      setForm(item); setSaved(item); setEditing(true); setTab('Detail');
    } catch (error) { notify(errorText(error)); }
    finally { setBusy(false); }
  };

  const sortBy = (column: typeof sort) => {
    if (sort === column) setAscending(value => !value);
    else { setSort(column); setAscending(true); }
  };

  const printQr = async (item: Pick<ItemRecord, 'itemUid' | 'brand' | 'model' | 'size' | 'conditionGrade' | 'qrPayload' | 'qrDataUrl'>, data: string) => {
    const popup = window.open('', '_blank', 'width=480,height=560');
    if (!popup) { notify('Allow pop-ups to print the item label.'); return; }
    popup.opener = null;
    const src = data || item.qrDataUrl || await QRCode.toDataURL(item.qrPayload || item.itemUid, { width: 240, margin: 1, errorCorrectionLevel: 'H' });
    popup.document.open();
    popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>FM Luxe label ${escapeHtml(item.itemUid)}</title><style>body{font-family:Arial,sans-serif;text-align:center;padding:24px;color:#1A1A1A}img{width:220px;height:220px;display:block;margin:12px auto}b{display:block;margin-top:8px}small{display:block;color:#665f56;margin-top:6px}</style></head><body><h2>${escapeHtml(item.brand)} ${escapeHtml(item.model)}</h2><img src="${src}" alt="QR ${escapeHtml(item.itemUid)}"/><b>${escapeHtml(item.itemUid)}</b><small>EUR ${escapeHtml(item.size)} · ${escapeHtml(item.conditionGrade)}</small></body></html>`);
    popup.document.close(); popup.focus(); popup.onafterprint = () => popup.close();
    window.setTimeout(() => popup.print(), 250);
  };

  const effectiveSalesPrice = Math.max(0, Math.round(Number(form.pricePkr) * (1 - (Number(form.saleDiscountPercent) || 0) / 100)));
  const supplierRows = useMemo(() => {
    const history: Array<{ supplier: string; priority: number; rate: number; disc: number; qty: number; bonus: number; days: number }> = [];
    if (form.supplier.trim()) {
      history.push({ supplier: form.supplier.trim(), priority: 1, rate: Number(form.unitCostPkr) || 0, disc: Number(form.saleDiscountPercent) || 0, qty: 1, bonus: 0, days: 0 });
    }
    return history;
  }, [form.supplier, form.unitCostPkr, form.saleDiscountPercent]);

  return (
    <section className="module-page">
      <div className="erp-bar">
        <div className="erp-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'Detail'} className={tab === 'Detail' ? 'active' : ''} onClick={() => setTab('Detail')}>Detail</button>
          <button role="tab" aria-selected={tab === 'List'} className={tab === 'List' ? 'active' : ''} onClick={() => { setTab('List'); void load(); }}>List</button>
        </div>
        <div className="erp-actions">
          <button type="button" className="erp-btn" onClick={() => void load()}><RefreshCw size={13} />Refresh</button>
          <button type="button" className="erp-btn" onClick={() => { reset(); setTab('Detail'); }}><Plus size={13} />New</button>
          {tab === 'Detail' && (
            <>
              <button type="button" className="erp-btn" onClick={() => void printQr({ ...form, qrPayload: saved?.qrPayload || form.itemUid, qrDataUrl: saved?.qrDataUrl }, previewQr)}>
                <Printer size={13} />Print
              </button>
              <button type="button" className="erp-btn primary" disabled={busy} onClick={() => formRef.current?.requestSubmit()}>
                <Check size={13} />{busy ? 'Saving…' : editing ? 'Save Changes' : 'Save'}
              </button>
            </>
          )}
        </div>
      </div>

      {tab === 'Detail' ? (
        <form ref={formRef} className="module-card erp-card" onSubmit={save}>
          <div className="erp-item-grid">
            <div className="erp-col">
              <InlineField label="UID / Code">
                <div className="erp-split">
                  <input value={form.itemUid} onChange={e => update('itemUid', e.target.value.toUpperCase())} placeholder="FM-LX-XXXX-XXX" required />
                  <input value={form.sku} onChange={e => update('sku', e.target.value)} placeholder="SKU" required aria-label="SKU" />
                </div>
              </InlineField>
              <InlineField label="Name / Model">
                <input value={form.model} onChange={e => update('model', e.target.value)} required />
              </InlineField>
              <InlineField label="Brand">
                <input value={form.brand} onChange={e => update('brand', e.target.value)} required />
              </InlineField>
              <InlineField label="Category">
                <input list="item-categories" value={form.category ?? ''} onChange={e => update('category', e.target.value)} required />
                <datalist id="item-categories"><option value="Sneakers" /><option value="Boots" /><option value="Heels" /><option value="Flats" /></datalist>
              </InlineField>
              <InlineField label="Class / Silh.">
                <div className="erp-split">
                  <input value={form.classSilhouette} onChange={e => update('classSilhouette', e.target.value)} placeholder="Silhouette" />
                  <input value={form.color} onChange={e => update('color', e.target.value)} placeholder="Color" aria-label="Color" />
                </div>
              </InlineField>
              <InlineField label="Alias / Sup.">
                <div className="erp-split">
                  <input value={form.alias} onChange={e => update('alias', e.target.value)} placeholder="Alias" />
                  <input value={form.supplier} onChange={e => update('supplier', e.target.value)} placeholder="Supplier" aria-label="Supplier" />
                </div>
              </InlineField>
            </div>

            <div className="erp-col">
              <div className="erp-right-split">
                <div className="erp-col">
                  <InlineField label="Purchase Price">
                    <input type="number" min="0" value={form.unitCostPkr} onChange={e => update('unitCostPkr', Number(e.target.value))} />
                  </InlineField>
                  <InlineField label="Sales Price">
                    <div className="erp-split">
                      <input type="number" min="0" value={effectiveSalesPrice} readOnly title="Retail price after sale discount" />
                      <input type="number" min="0" max="100" step="0.1" value={form.saleDiscountPercent} onChange={e => update('saleDiscountPercent', Number(e.target.value))} title="Sale Disc (%)" aria-label="Sale Discount Percent" />
                    </div>
                  </InlineField>
                  <InlineField label="Retail Price">
                    <input type="number" min="0" value={form.pricePkr} onChange={e => update('pricePkr', Number(e.target.value))} />
                  </InlineField>
                  <InlineField label="EUR Size / Bin">
                    <div className="erp-split">
                      <input value={form.size} onChange={e => update('size', e.target.value)} placeholder="42" required />
                      <input value={form.binLocation ?? ''} onChange={e => update('binLocation', e.target.value || null)} placeholder="Bin" aria-label="Bin Location" />
                    </div>
                  </InlineField>
                  <InlineField label="Cond. Grade">
                    <select value={form.conditionGrade} onChange={e => update('conditionGrade', e.target.value)}>
                      <option>A+ • Like New</option>
                      <option>A • Excellent</option>
                      <option>B • Very Good</option>
                    </select>
                  </InlineField>
                  <InlineField label="Active / Status">
                    <div className="erp-status-row">
                      <label className="erp-check"><input type="checkbox" checked={form.active} onChange={e => update('active', e.target.checked)} /><span>Active</span></label>
                      <select value={form.status} onChange={e => update('status', e.target.value)}>
                        <option>IN_STOCK</option><option>RESERVED</option><option>SOLD</option><option>RETURNED</option><option>DAMAGED</option><option>QUARANTINED</option>
                      </select>
                    </div>
                  </InlineField>
                </div>

                <div className="erp-qr-box">
                  {previewQr ? <img src={previewQr} alt={`QR ${form.itemUid}`} /> : <div className="erp-qr-placeholder" />}
                  <span>{form.itemUid || 'FM-LX'}</span>
                  <button type="button" className="erp-btn" onClick={() => void printQr({ ...form, qrPayload: saved?.qrPayload || form.itemUid, qrDataUrl: saved?.qrDataUrl }, previewQr)}>
                    <Printer size={12} />Print Label
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="erp-subbar">
            <span>SUPPLIER &amp; RATE HISTORY</span>
            <small>{editing ? `Editing ${form.itemUid}` : 'New serialized item'}</small>
          </div>

          <div className="erp-table-box">
            <table className="erp-table">
              <thead>
                <tr><th>Supplier</th><th>Priority</th><th>Rate</th><th>Disc%</th><th>Qty</th><th>Bonus</th><th>Days</th></tr>
              </thead>
              <tbody>
                {supplierRows.length > 0 ? supplierRows.map((row, idx) => (
                  <tr key={idx}>
                    <td>{row.supplier}</td><td>{row.priority}</td><td>{money(row.rate)}</td><td>{row.disc}%</td><td>{row.qty}</td><td>{row.bonus}</td><td>{row.days}</td>
                  </tr>
                )) : (
                  <tr><td colSpan={7} className="erp-empty-cell">Enter a supplier above or open an item from List to view supplier rate details.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </form>
      ) : (
        <section className="module-card erp-card">
          <div className="erp-list-toolbar">
            <label className="erp-search"><Search size={14} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search UID, name, brand, alias…" /></label>
            <select className="erp-select-sm" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              <option value="">All statuses</option><option>IN_STOCK</option><option>RESERVED</option><option>SOLD</option><option>RETURNED</option><option>DAMAGED</option><option>QUARANTINED</option>
            </select>
            <span className="erp-count">{ordered.length} items</span>
          </div>
          <div className="erp-table-box">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>QR</th>
                  <th><button onClick={() => sortBy('itemUid')}>UID</button></th>
                  <th><button onClick={() => sortBy('brand')}>Brand &amp; Model</button></th>
                  <th><button onClick={() => sortBy('size')}>EUR</button></th>
                  <th>Grade</th>
                  <th><button onClick={() => sortBy('status')}>Status</button></th>
                  <th><button onClick={() => sortBy('pricePkr')}>Retail Price</button></th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {ordered.map(item => (
                  <tr key={item.itemUid}>
                    <td><button type="button" className="erp-qr-thumb" onClick={() => setQrItem(item)}><img src={item.qrDataUrl} alt="" /></button></td>
                    <td><b>{item.itemUid}</b> <small>{item.sku}</small></td>
                    <td>{item.brand} {item.model}</td>
                    <td>{item.size}</td>
                    <td>{item.conditionGrade}</td>
                    <td><span className={`module-status ${item.status.toLowerCase()}`}>{item.status.replaceAll('_', ' ')}</span></td>
                    <td>{money(item.pricePkr)}</td>
                    <td className="erp-row-actions">
                      <button type="button" title="View QR" onClick={() => setQrItem(item)}><Eye size={13} /></button>
                      <a title="Download PNG" download={`${item.itemUid}.png`} href={item.qrDataUrl}><Download size={13} /></a>
                      <button type="button" title="Print label" onClick={() => void printQr(item, item.qrDataUrl || '')}><Printer size={13} /></button>
                      <button type="button" onClick={() => void edit(item.itemUid)}>Edit</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {ordered.length === 0 && <div className="module-empty">No items match this search.</div>}
          </div>
        </section>
      )}

      {qrItem && (
        <div className="module-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setQrItem(null); }}>
          <section className="qr-modal">
            <button className="module-modal-close" onClick={() => setQrItem(null)} aria-label="Close"><X size={17} /></button>
            {qrData && <img src={qrData} alt={`QR code ${qrItem.itemUid}`} />}
            <h2>{qrItem.brand} {qrItem.model}</h2>
            <b>{qrItem.itemUid}</b>
            <p>EUR {qrItem.size} · {qrItem.conditionGrade}</p>
            <div>
              <a className="module-button quiet" download={`${qrItem.itemUid}.png`} href={qrData}><Download size={15} />Download PNG</a>
              <button className="module-button primary" onClick={() => void printQr(qrItem, qrData)}><Printer size={15} />Print Label</button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

export function PurchasesModule({ notify, onChanged }: { notify: (value: string) => void; onChanged?: () => void }) {
  const [tab, setTab] = useState<'Detail' | 'List'>('Detail');
  const [form, setForm] = useState({
    invoiceNo: '', date: today(), godown: 'Lahore Showroom', supplier: '', supplierInvoiceNo: '',
    supplierInvoiceDate: '', supplierAmountPkr: 0, grnNo: '', ntn: '', remarks: '', printBalance: true,
    invSize: 'A4' as 'A4' | '80MM', discountPercent: 0, flatDiscountPkr: 0, miscPkr: 0,
  });
  const [lines, setLines] = useState<PurchaseLine[]>([emptyLine()]);
  const [items, setItems] = useState<ItemRecord[]>([]);
  const [records, setRecords] = useState<PurchaseRecord[]>([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<PurchaseRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [sort, setSort] = useState<keyof PurchaseRecord>('date');
  const [ascending, setAscending] = useState(false);
  const formRef = useRef<HTMLFormElement | null>(null);

  const subtotal = lines.reduce((sum, line) => sum + Math.max(0, Number(line.purchasePricePkr) - Number(line.discountPkr || Math.round(line.purchasePricePkr * line.discountPercent / 100))), 0);
  const grandTotal = Math.max(0, subtotal - Math.round(subtotal * form.discountPercent / 100) - form.flatDiscountPkr + form.miscPkr);

  const loadItems = async () => { try { setItems(await window.fmIms.adminRequest<ItemRecord[]>('/api/items?limit=200')); } catch (error) { notify(errorText(error)); } };
  const loadRecords = async () => { try { const query = new URLSearchParams({ search }); setRecords(await window.fmIms.adminRequest<PurchaseRecord[]>(`/api/purchases?${query}`)); } catch (error) { notify(errorText(error)); } };
  useEffect(() => { void loadItems(); }, []);
  useEffect(() => { void loadRecords(); }, [search]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (tab !== 'Detail') return;
        if (selected) { notify('This purchase voucher is already posted.'); return; }
        if (!busy && lines.length > 0) formRef.current?.requestSubmit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tab, selected, busy, lines.length]);

  const patchForm = (key: keyof typeof form, value: string | number | boolean) => setForm(current => ({ ...current, [key]: value }));
  const patchLine = (index: number, key: keyof PurchaseLine, value: string | number | boolean) => setLines(current => current.map((line, row) => row === index ? { ...line, [key]: value, ...(key === 'purchasePricePkr' ? { discountPkr: Math.round(Number(value) * line.discountPercent / 100) } : {}) } : line));
  const recalculate = () => setLines(current => current.map(line => {
    const discountPkr = Math.round(Number(line.purchasePricePkr) * Number(line.discountPercent) / 100);
    return { ...line, discountPkr, lineTotalPkr: Math.max(0, Number(line.purchasePricePkr) - discountPkr) };
  }));

  const addExisting = (index: number, uid: string) => {
    const item = items.find(row => row.itemUid === uid);
    if (!item) { patchLine(index, 'existingItem', false); return; }
    setLines(current => current.map((line, row) => row === index ? {
      ...line, itemUid: item.itemUid, itemCode: item.sku, itemName: item.model, brand: item.brand, size: item.size,
      conditionGrade: item.conditionGrade, purchasePricePkr: item.unitCostPkr, pricePkr: item.pricePkr, color: item.color,
      category: item.category || '', alias: item.alias, classSilhouette: item.classSilhouette, binLocation: item.binLocation, existingItem: true,
    } : line));
  };

  const newVoucher = () => {
    setSelected(null);
    setForm({
      invoiceNo: '', date: today(), godown: 'Lahore Showroom', supplier: '', supplierInvoiceNo: '',
      supplierInvoiceDate: '', supplierAmountPkr: 0, grnNo: '', ntn: '', remarks: '', printBalance: true,
      invSize: 'A4', discountPercent: 0, flatDiscountPkr: 0, miscPkr: 0,
    });
    setLines([emptyLine()]);
    setTab('Detail');
  };

  const openRecord = async (record: PurchaseRecord) => {
    setBusy(true);
    try {
      const full = await window.fmIms.adminRequest<PurchaseRecord>(`/api/purchases/${encodeURIComponent(record.invoiceNo)}`);
      setSelected(full);
      setForm({
        invoiceNo: full.invoiceNo, date: full.date.slice(0, 10), godown: full.godown, supplier: full.supplierName,
        supplierInvoiceNo: full.supplierInvoiceNo, supplierInvoiceDate: full.supplierInvoiceDate || '',
        supplierAmountPkr: full.supplierAmountPkr, grnNo: full.grnNo || '', ntn: full.ntn || '', remarks: full.remarks || '',
        printBalance: full.printBalance, invSize: 'A4', discountPercent: Number(full.discountPercent),
        flatDiscountPkr: full.flatDiscountPkr, miscPkr: full.miscPkr,
      });
      setLines(full.items); setTab('Detail');
    } catch (error) { notify(errorText(error)); } finally { setBusy(false); }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      const result = await window.fmIms.adminRequest<{ invoiceNo: string; purchaseNo: string; totalCostPkr: number }>('/api/purchases', 'POST', {
        clientTxnId: crypto.randomUUID(), invoiceNo: form.invoiceNo, godown: form.godown, supplier: form.supplier,
        supplierPhone: '', supplierInvoiceDate: form.supplierInvoiceDate || null, supplierAmountPkr: form.supplierAmountPkr,
        grnNo: form.grnNo, ntn: form.ntn, printBalance: form.printBalance, discountPercent: form.discountPercent,
        flatDiscountPkr: form.flatDiscountPkr, miscPkr: form.miscPkr, sourceType: 'WHOLESALE', paymentMethod: 'CASH',
        paidAmountPkr: 0, notes: form.remarks, qcVerified: false, invoiceRef: form.supplierInvoiceNo || form.invoiceNo || 'Supplier invoice',
        arrivalDate: form.date || null, freightCostPkr: 0, cleaningCostPkr: 0,
        items: lines.map(line => ({
          itemUid: line.itemUid, sku: line.itemCode || line.itemUid, brand: line.brand, model: line.itemName,
          size: line.size, color: line.color || 'Unspecified', conditionGrade: line.conditionGrade,
          unitCostPkr: Number(line.purchasePricePkr), pricePkr: Number(line.pricePkr), binLocation: line.binLocation || null,
          existingItem: Boolean(line.existingItem), quantity: 1, discountPercent: Number(line.discountPercent),
          discountPkr: Number(line.discountPkr || Math.round(line.purchasePricePkr * line.discountPercent / 100)),
          alias: line.alias, category: line.category, classSilhouette: line.classSilhouette, active: true,
        })),
      });
      notify(`Purchase ${result.invoiceNo} posted · ${money(result.totalCostPkr)}`);
      newVoucher(); await Promise.all([loadItems(), loadRecords()]); onChanged?.();
    } catch (error) { notify(errorText(error)); }
    finally { setBusy(false); }
  };

  const sortBy = (column: keyof PurchaseRecord) => {
    if (sort === column) setAscending(value => !value);
    else { setSort(column); setAscending(true); }
  };
  const ordered = useMemo(() => [...records].sort((a, b) => {
    const left = a[sort], right = b[sort];
    const compare = typeof left === 'number' && typeof right === 'number' ? left - right : String(left ?? '').localeCompare(String(right ?? ''));
    return ascending ? compare : -compare;
  }), [records, sort, ascending]);

  const printRecord = async (record: PurchaseRecord | null) => {
    if (!record) return;
    setBusy(true);
    try {
      await window.fmIms.adminRequest(`/api/purchases/${encodeURIComponent(record.invoiceNo)}/print`, 'POST');
      const popup = window.open('', '_blank', 'width=900,height=700');
      if (!popup) { notify('Allow pop-ups to print this purchase.'); return; }
      popup.opener = null;
      const pageCss = form.invSize === '80MM' ? '@page{size:80mm auto;margin:4mm}' : '@page{size:A4;margin:12mm}';
      popup.document.open();
      popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Purchase ${escapeHtml(record.invoiceNo)}</title><style>body{font:13px Arial;padding:22px;color:#1A1A1A}table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid #ddd;padding:7px;text-align:left}h1{margin-bottom:4px}${pageCss}</style></head><body><h1>FM LUXE · SUPPLIER PURCHASE</h1><p>Invoice ${escapeHtml(record.invoiceNo)} · ${escapeHtml(record.date.slice(0, 10))} · ${escapeHtml(record.godown)}</p><p>Supplier: ${escapeHtml(record.supplierName)} · Supplier Invoice: ${escapeHtml(record.supplierInvoiceNo)}</p><table><thead><tr><th>UID</th><th>Item</th><th>Brand</th><th>Size</th><th>Grade</th><th>Purchase price</th><th>Discount</th><th>Total</th></tr></thead><tbody>${record.items.map(line => `<tr><td>${escapeHtml(line.itemUid)}</td><td>${escapeHtml(line.itemName)}</td><td>${escapeHtml(line.brand)}</td><td>${escapeHtml(line.size)}</td><td>${escapeHtml(line.conditionGrade)}</td><td>${money(line.purchasePricePkr)}</td><td>${money(line.discountPkr)}</td><td>${money(line.lineTotalPkr)}</td></tr>`).join('')}</tbody></table><h2>Grand Total ${money(record.totalPkr)}</h2></body></html>`);
      popup.document.close(); popup.focus(); popup.onafterprint = () => popup.close();
      window.setTimeout(() => popup.print(), 250);
    } catch (error) { notify(errorText(error)); } finally { setBusy(false); }
  };

  return (
    <section className="module-page">
      <div className="erp-bar">
        <div className="erp-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'Detail'} className={tab === 'Detail' ? 'active' : ''} onClick={() => setTab('Detail')}>Detail</button>
          <button role="tab" aria-selected={tab === 'List'} className={tab === 'List' ? 'active' : ''} onClick={() => { setTab('List'); void loadRecords(); }}>List</button>
        </div>
        <div className="erp-actions">
          <button type="button" className="erp-btn" onClick={() => void loadRecords()}><RefreshCw size={13} />Refresh</button>
          <button type="button" className="erp-btn" onClick={newVoucher}><Plus size={13} />New</button>
          {tab === 'Detail' && !selected && (
            <>
              <button type="button" className="erp-btn" onClick={recalculate}><RefreshCw size={13} />Re-Calculate</button>
              <button type="button" className="erp-btn primary" disabled={busy || lines.length === 0} onClick={() => formRef.current?.requestSubmit()}>
                <PackagePlus size={13} />{busy ? 'Posting…' : 'Post Purchase'}
              </button>
            </>
          )}
          {tab === 'Detail' && selected && (
            <button type="button" className="erp-btn primary" onClick={() => void printRecord(selected)}><Printer size={13} />Print</button>
          )}
        </div>
      </div>

      {tab === 'Detail' ? (
        <form ref={formRef} className="module-card erp-card" onSubmit={submit}>
          <div className="erp-purchase-header">
            <InlineField label="Invoice No"><input value={form.invoiceNo} onChange={e => patchForm('invoiceNo', e.target.value)} placeholder="Auto" readOnly={Boolean(selected)} /></InlineField>
            <InlineField label="Date"><input type="date" value={form.date} onChange={e => patchForm('date', e.target.value)} required readOnly={Boolean(selected)} /></InlineField>
            <InlineField label="Godown"><input value={form.godown} onChange={e => patchForm('godown', e.target.value)} readOnly={Boolean(selected)} /></InlineField>
            <InlineField label="NTN"><input value={form.ntn} onChange={e => patchForm('ntn', e.target.value)} readOnly={Boolean(selected)} /></InlineField>

            <InlineField label="Supplier"><input value={form.supplier} onChange={e => patchForm('supplier', e.target.value)} required readOnly={Boolean(selected)} /></InlineField>
            <InlineField label="S/Inv #"><input value={form.supplierInvoiceNo} onChange={e => patchForm('supplierInvoiceNo', e.target.value)} readOnly={Boolean(selected)} /></InlineField>
            <InlineField label="S/Date"><input type="date" value={form.supplierInvoiceDate} onChange={e => patchForm('supplierInvoiceDate', e.target.value)} readOnly={Boolean(selected)} /></InlineField>
            <InlineField label="GRN #"><input value={form.grnNo} onChange={e => patchForm('grnNo', e.target.value)} readOnly={Boolean(selected)} /></InlineField>

            <InlineField label="Remarks" className="erp-span-2"><input value={form.remarks} onChange={e => patchForm('remarks', e.target.value)} readOnly={Boolean(selected)} /></InlineField>
            <InlineField label="S/Amt"><input type="number" min="0" value={form.supplierAmountPkr} onChange={e => patchForm('supplierAmountPkr', Number(e.target.value))} readOnly={Boolean(selected)} /></InlineField>
            <InlineField label="Print Bal / Size">
              <div className="erp-status-row">
                <label className="erp-check"><input type="checkbox" checked={form.printBalance} onChange={e => patchForm('printBalance', e.target.checked)} disabled={Boolean(selected)} /><span>Bal</span></label>
                <select value={form.invSize} onChange={e => patchForm('invSize', e.target.value as 'A4' | '80MM')}>
                  <option value="A4">A4</option><option value="80MM">80mm</option>
                </select>
              </div>
            </InlineField>
          </div>

          <div className="erp-subbar">
            <span>LINE ITEMS ({lines.length})</span>
            {!selected && (
              <div className="erp-actions">
                <button type="button" className="erp-btn" onClick={recalculate}><RefreshCw size={12} />Re-Calculate</button>
                <button type="button" className="erp-btn" onClick={() => void loadItems()}><RefreshCw size={12} />Refresh Items</button>
                <button type="button" className="erp-btn" onClick={() => setLines(current => [...current, emptyLine()])}><Plus size={12} />Add Row</button>
              </div>
            )}
          </div>

          <div className="erp-table-box">
            <table className="erp-table erp-purchase-table">
              <thead>
                <tr>
                  <th>#</th><th>UID / Alias</th><th>Item Name</th><th>Brand</th><th>EUR Size</th><th>Grade</th>
                  <th>Qty</th><th>P. Price</th><th>Disc %</th><th>Discount</th><th>Line Total</th><th />
                </tr>
              </thead>
              <tbody>
                {lines.map((line, index) => {
                  const discount = Number(line.discountPkr || Math.round(line.purchasePricePkr * line.discountPercent / 100));
                  const lineTotal = Math.max(0, Number(line.purchasePricePkr) - discount);
                  return (
                    <tr key={`${index}-${line.itemUid}`}>
                      <td>{index + 1}</td>
                      <td>
                        <div className="erp-uid-cell">
                          <input value={line.itemUid} onChange={e => patchLine(index, 'itemUid', e.target.value.toUpperCase())} required readOnly={Boolean(selected) || Boolean(line.existingItem)} />
                          {!selected && (
                            <select aria-label={`Item source ${index + 1}`} value={line.existingItem ? line.itemUid : '__new'} onChange={e => e.target.value === '__new' ? setLines(c => c.map((v, r) => r === index ? { ...emptyLine(), itemUid: v.itemUid } : v)) : addExisting(index, e.target.value)}>
                              <option value="__new">New</option>
                              {items.filter(item => item.status !== 'SOLD' && item.status !== 'RESERVED' && !lines.some((other, row) => row !== index && other.itemUid === item.itemUid)).map(item => (
                                <option key={item.itemUid} value={item.itemUid}>{item.itemUid} · {item.brand} {item.model}</option>
                              ))}
                            </select>
                          )}
                        </div>
                      </td>
                      <td><input value={line.itemName} onChange={e => patchLine(index, 'itemName', e.target.value)} required readOnly={Boolean(selected) || Boolean(line.existingItem)} /></td>
                      <td><input value={line.brand} onChange={e => patchLine(index, 'brand', e.target.value)} required readOnly={Boolean(selected) || Boolean(line.existingItem)} /></td>
                      <td><input value={line.size} onChange={e => patchLine(index, 'size', e.target.value)} required readOnly={Boolean(selected) || Boolean(line.existingItem)} /></td>
                      <td>
                        <select value={line.conditionGrade} onChange={e => patchLine(index, 'conditionGrade', e.target.value)} disabled={Boolean(selected) || Boolean(line.existingItem)}>
                          <option>A+ • Like New</option><option>A • Excellent</option><option>B • Very Good</option>
                        </select>
                      </td>
                      <td><input value="1" readOnly aria-label="Quantity" /></td>
                      <td><input type="number" min="0" value={line.purchasePricePkr} onChange={e => patchLine(index, 'purchasePricePkr', Number(e.target.value))} readOnly={Boolean(selected)} /></td>
                      <td>
                        <input type="number" min="0" max="100" step="0.1" value={line.discountPercent} onChange={e => {
                          const pct = Number(e.target.value);
                          setLines(c => c.map((v, r) => r === index ? { ...v, discountPercent: pct, discountPkr: Math.round(v.purchasePricePkr * pct / 100) } : v));
                        }} readOnly={Boolean(selected)} />
                      </td>
                      <td>{money(discount)}</td>
                      <td><b>{money(lineTotal)}</b></td>
                      <td>{!selected && lines.length > 1 && <button type="button" className="row-remove" onClick={() => setLines(c => c.filter((_, r) => r !== index))} aria-label="Remove line"><X size={13} /></button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="erp-purchase-footer">
            <div className="erp-totals-strip">
              <div><span>Stock</span><b>{lines.length}</b></div>
              <div><span>Tot/Stock</span><b>{money(subtotal)}</b></div>
              <InlineField label="Disc %"><input type="number" min="0" max="100" step="0.1" value={form.discountPercent} onChange={e => patchForm('discountPercent', Number(e.target.value))} readOnly={Boolean(selected)} /></InlineField>
              <InlineField label="Flat Disc (-)"><input type="number" min="0" value={form.flatDiscountPkr} onChange={e => patchForm('flatDiscountPkr', Number(e.target.value))} readOnly={Boolean(selected)} /></InlineField>
              <InlineField label="Misc (+)"><input type="number" min="0" value={form.miscPkr} onChange={e => patchForm('miscPkr', Number(e.target.value))} readOnly={Boolean(selected)} /></InlineField>
              <div className="erp-grand-total"><span>Grand Total (PKR)</span><b>{money(selected?.totalPkr ?? grandTotal)}</b></div>
            </div>
          </div>
        </form>
      ) : (
        <section className="module-card erp-card">
          <div className="erp-list-toolbar">
            <label className="erp-search"><Search size={14} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search invoice, supplier, GRN…" /></label>
            <button type="button" className="erp-btn" onClick={() => void loadRecords()}><RefreshCw size={13} />Refresh</button>
            <span className="erp-count">{ordered.length} records</span>
          </div>
          <div className="erp-table-box">
            <table className="erp-table">
              <thead>
                <tr>
                  <th><button onClick={() => sortBy('invoiceNo')}>Invoice No</button></th>
                  <th>Posted</th>
                  <th><button onClick={() => sortBy('date')}>Date</button></th>
                  <th><button onClick={() => sortBy('printCounter')}>Prints</button></th>
                  <th><button onClick={() => sortBy('supplierName')}>Supplier Name</button></th>
                  <th><button onClick={() => sortBy('totalPkr')}>Total (PKR)</button></th>
                  <th>S/Inv #</th>
                  <th>S/Date</th>
                  <th>GRN</th>
                </tr>
              </thead>
              <tbody>
                {ordered.map(record => (
                  <tr key={record.invoiceNo} onClick={() => void openRecord(record)} title="Open purchase detail" className="erp-clickable">
                    <td><b>{record.invoiceNo}</b></td>
                    <td><span className="module-status instock">{record.posted ? 'POSTED' : 'DRAFT'}</span></td>
                    <td>{record.date?.slice(0, 10)}</td>
                    <td>{record.printCounter}</td>
                    <td>{record.supplierName}</td>
                    <td>{money(record.totalPkr)}</td>
                    <td>{record.supplierInvoiceNo || '—'}</td>
                    <td>{record.supplierInvoiceDate || '—'}</td>
                    <td>{record.grnNo || record.purchaseNo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {ordered.length === 0 && <div className="module-empty">No purchases found.</div>}
          </div>
        </section>
      )}
    </section>
  );
}

function InlineField({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`erp-field ${className}`}>
      <span>{label}</span>
      <div>{children}</div>
    </label>
  );
}
