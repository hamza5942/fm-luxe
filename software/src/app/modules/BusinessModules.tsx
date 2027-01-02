'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, Download, Eye, FileText, PackagePlus, Plus, Printer, RefreshCw, Search, X } from 'lucide-react';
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
const emptyItem = (): ItemForm => ({ itemUid: makeUid(), sku: '', model: '', brand: '', category: '', classSilhouette: '', size: '', color: '', conditionGrade: 'A • Excellent', unitCostPkr: 0, pricePkr: 0, saleDiscountPercent: 0, alias: '', supplier: '', active: true, status: 'IN_STOCK', binLocation: null });
const emptyLine = (): PurchaseLine => ({ itemUid: makeUid(), itemCode: '', itemName: '', brand: '', size: '', conditionGrade: 'A • Excellent', quantity: 1, purchasePricePkr: 0, discountPercent: 0, discountPkr: 0, lineTotalPkr: 0, color: '', category: '', alias: '', classSilhouette: '', pricePkr: 0, existingItem: false, binLocation: null });
const errorText = (error: unknown) => error instanceof Error ? error.message : 'The request could not be completed.';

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
  return <main className="business-module"><header className="module-topbar"><Link className="module-brand" href="/">FM LUXE <span>OPERATIONS</span></Link><nav><Link href="/items" aria-current={kind === 'items' ? 'page' : undefined}>Items</Link><Link href="/purchases" aria-current={kind === 'purchases' ? 'page' : undefined}>Purchases</Link></nav><div className="module-user"><span>{session.email}</span><Link href="/">Dashboard <ArrowLeft size={14}/></Link></div></header>{kind === 'items' ? <ItemsModule notify={notify}/> : <PurchasesModule notify={notify}/ >}{notice && <div className="module-toast" role="status">{notice}</div>}</main>;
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
  const load = async () => {
    const query = new URLSearchParams({ search, limit: '200' });
    if (statusFilter) query.set('status', statusFilter);
    try { setRows(await window.fmIms.adminRequest<ItemRecord[]>(`/api/items?${query}`)); }
    catch (error) { notify(errorText(error)); }
  };
  useEffect(() => { void load(); }, [search, statusFilter]);
  useEffect(() => { let active = true; if (!qrItem) { setQrData(''); return; } const value = qrItem.qrDataUrl ? Promise.resolve(qrItem.qrDataUrl) : QRCode.toDataURL(qrItem.qrPayload, { width: 240, margin: 1, errorCorrectionLevel: 'H' }); void value.then(image => { if (active) setQrData(image); }); return () => { active = false; }; }, [qrItem]);
  const ordered = useMemo(() => [...rows].sort((a, b) => {
    const left = a[sort], right = b[sort];
    const compare = typeof left === 'number' && typeof right === 'number' ? left - right : String(left ?? '').localeCompare(String(right ?? ''));
    return ascending ? compare : -compare;
  }), [rows, sort, ascending]);
  const update = <K extends keyof ItemForm>(key: K, value: ItemForm[K]) => setForm(current => ({ ...current, [key]: value }));
  const reset = () => { setForm(emptyItem()); setEditing(false); setSaved(null); };
  const save = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      const result = await window.fmIms.adminRequest<ItemRecord>(editing ? `/api/items/${encodeURIComponent(form.itemUid)}` : '/api/items', editing ? 'PATCH' : 'POST', form);
      setSaved(result); setForm(result); setEditing(true); await load(); onChanged?.(); notify(editing ? 'Item updated and QR refreshed.' : 'Item saved and QR generated.');
    } catch (error) { notify(errorText(error)); }
    finally { setBusy(false); }
  };
  const edit = async (uid: string) => {
    setBusy(true);
    try { const item = await window.fmIms.adminRequest<ItemRecord>(`/api/items/${encodeURIComponent(uid)}`); setForm(item); setSaved(item); setEditing(true); setTab('Detail'); }
    catch (error) { notify(errorText(error)); }
    finally { setBusy(false); }
  };
  const sortBy = (column: typeof sort) => { if (sort === column) setAscending(value => !value); else { setSort(column); setAscending(true); } };
  const printQr = async (item: ItemRecord, data: string) => {
    const popup = window.open('', '_blank', 'width=480,height=560');
    if (!popup) { notify('Allow pop-ups to print the item label.'); return; }
    popup.opener = null;
    const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
    const src = data || await QRCode.toDataURL(item.qrPayload || item.itemUid, { width: 240, margin: 1, errorCorrectionLevel: 'H' });
    popup.document.open();
    popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>FM Luxe label ${escapeHtml(item.itemUid)}</title><style>body{font-family:Arial,sans-serif;text-align:center;padding:24px;color:#1A1A1A}img{width:220px;height:220px;display:block;margin:12px auto}b{display:block;margin-top:8px}small{display:block;color:#665f56;margin-top:6px}</style></head><body><h2>${escapeHtml(item.brand)} ${escapeHtml(item.model)}</h2><img src="${src}" alt="QR ${escapeHtml(item.itemUid)}"/><b>${escapeHtml(item.itemUid)}</b><small>EUR ${escapeHtml(item.size)} · ${escapeHtml(item.conditionGrade)}</small></body></html>`);
    popup.document.close(); popup.focus(); popup.onafterprint = () => popup.close();
    window.setTimeout(() => popup.print(), 250);
  };
  return <section className="module-page"><div className="module-heading"><div><span>INVENTORY CONTROL</span><h1>Items</h1><p>Item master and serialized QR labels</p></div><div className="module-heading-actions"><button className="module-button quiet" onClick={() => void load()}><RefreshCw size={15}/>Refresh</button><button className="module-button primary" onClick={() => { reset(); setTab('Detail'); }}><Plus size={15}/>New item</button></div></div>
    <div className="module-tabs" role="tablist"><button role="tab" aria-selected={tab === 'Detail'} className={tab === 'Detail' ? 'active' : ''} onClick={() => setTab('Detail')}>Detail <span>Item Form</span></button><button role="tab" aria-selected={tab === 'List'} className={tab === 'List' ? 'active' : ''} onClick={() => { setTab('List'); void load(); }}>List <span>Item Master</span></button></div>
    {tab === 'Detail' ? <form className="module-card item-form" onSubmit={save}><div className="module-card-heading"><div><span>ITEM MASTER</span><h2>{editing ? `Edit ${form.itemUid}` : 'Item Form'}</h2></div>{saved?.qrDataUrl && <button type="button" className="module-button quiet" onClick={() => setQrItem(saved)}><Eye size={15}/>View QR</button>}</div>
      <div className="module-form-grid"><ModuleField label="UID"><input value={form.itemUid} onChange={event => update('itemUid', event.target.value.toUpperCase())} placeholder="FM-LX-XXXX-XXX" required/></ModuleField><ModuleField label="Item Code / SKU"><input value={form.sku} onChange={event => update('sku', event.target.value)} required/></ModuleField><ModuleField label="Name / Model"><input value={form.model} onChange={event => update('model', event.target.value)} required/></ModuleField><ModuleField label="Brand"><input value={form.brand} onChange={event => update('brand', event.target.value)} required/></ModuleField><ModuleField label="Category"><input list="item-categories" value={form.category ?? ''} onChange={event => update('category', event.target.value)} required/><datalist id="item-categories"><option value="Sneakers"/><option value="Boots"/><option value="Heels"/><option value="Flats"/></datalist></ModuleField><ModuleField label="Class / Silhouette"><input value={form.classSilhouette} onChange={event => update('classSilhouette', event.target.value)}/></ModuleField><ModuleField label="EUR Size"><input value={form.size} onChange={event => update('size', event.target.value)} required/></ModuleField><ModuleField label="Color"><input value={form.color} onChange={event => update('color', event.target.value)}/></ModuleField><ModuleField label="Condition Grade"><select value={form.conditionGrade} onChange={event => update('conditionGrade', event.target.value)}><option>A+ • Like New</option><option>A • Excellent</option><option>B • Very Good</option></select></ModuleField><ModuleField label="Purchase Price (PKR)"><input type="number" min="0" value={form.unitCostPkr} onChange={event => update('unitCostPkr', Number(event.target.value))}/></ModuleField><ModuleField label="Sale / Retail Price (PKR)"><input type="number" min="0" value={form.pricePkr} onChange={event => update('pricePkr', Number(event.target.value))}/></ModuleField><ModuleField label="Sale Disc (%)"><input type="number" min="0" max="100" step="0.1" value={form.saleDiscountPercent} onChange={event => update('saleDiscountPercent', Number(event.target.value))}/></ModuleField><ModuleField label="Alias"><input value={form.alias} onChange={event => update('alias', event.target.value)}/></ModuleField><ModuleField label="Supplier"><input value={form.supplier} onChange={event => update('supplier', event.target.value)}/></ModuleField><ModuleField label="Stock Status"><select value={form.status} onChange={event => update('status', event.target.value)}><option>IN_STOCK</option><option>RESERVED</option><option>SOLD</option><option>RETURNED</option><option>DAMAGED</option><option>QUARANTINED</option></select></ModuleField><ModuleField label="Bin / Location"><input value={form.binLocation ?? ''} onChange={event => update('binLocation', event.target.value || null)}/></ModuleField><label className="module-toggle"><input type="checkbox" checked={form.active} onChange={event => update('active', event.target.checked)}/><span><b>Active item</b><small>Available in item master</small></span></label></div>
      {saved && <div className="saved-qr"><img src={saved.qrDataUrl} alt={`QR code for ${saved.itemUid}`}/><div><b>Unique QR saved</b><span>{saved.itemUid}</span><small>Payload includes the item UID and verification URL.</small></div><button type="button" className="module-button quiet" onClick={() => setQrItem(saved)}><Eye size={15}/>Preview</button></div>}
      <footer className="module-form-footer"><span>Each pair has one serialized UID and one verification QR.</span><div><button type="button" className="module-button quiet" onClick={reset}>Clear</button><button className="module-button primary" type="submit" disabled={busy}><Check size={15}/>{busy ? 'Saving…' : editing ? 'Save changes' : 'Save item'}</button></div></footer>
    </form> : <section className="module-card"><div className="module-list-toolbar"><div><span>ITEMS</span><h2>Item Master Table</h2></div><label className="module-search"><Search size={16}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search UID, name, brand, alias…"/></label><select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option value="">All statuses</option><option>IN_STOCK</option><option>RESERVED</option><option>SOLD</option><option>RETURNED</option><option>DAMAGED</option><option>QUARANTINED</option></select></div><div className="module-table-wrap"><table className="module-table"><thead><tr><th>QR</th><th><button onClick={() => sortBy('itemUid')}>UID</button></th><th><button onClick={() => sortBy('brand')}>Brand & Model</button></th><th><button onClick={() => sortBy('size')}>EUR Size</button></th><th>Grade</th><th><button onClick={() => sortBy('status')}>Status</button></th><th><button onClick={() => sortBy('pricePkr')}>Retail Price</button></th><th>Actions</th></tr></thead><tbody>{ordered.map(item => <tr key={item.itemUid}><td><button className="qr-thumb" onClick={() => setQrItem(item)}><img src={item.qrDataUrl} alt=""/></button></td><td><b>{item.itemUid}</b><small>{item.sku}</small></td><td>{item.brand} {item.model}<small>{item.alias}</small></td><td>{item.size}</td><td>{item.conditionGrade}</td><td><span className={`module-status ${item.status.toLowerCase()}`}>{item.status.replaceAll('_', ' ')}</span></td><td>{money(item.pricePkr)}</td><td className="module-actions"><button title="View QR" onClick={() => setQrItem(item)}><Eye size={15}/></button><a title="Download PNG" download={`${item.itemUid}.png`} href={item.qrDataUrl}><Download size={15}/></a><button title="Print label" onClick={() => void printQr(item, item.qrDataUrl || '')}><Printer size={15}/></button><button title="Edit item" onClick={() => void edit(item.itemUid)}>Edit</button></td></tr>)}</tbody></table>{ordered.length === 0 && <div className="module-empty">No items match this search.</div>}</div><footer className="module-list-footer">{ordered.length} items shown <span>Inventory and QR data use the shared FM Luxe PostgreSQL API.</span></footer></section>}
    {qrItem && <div className="module-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setQrItem(null); }}><section className="qr-modal"><button className="module-modal-close" onClick={() => setQrItem(null)} aria-label="Close"><X size={17}/></button>{qrData && <img src={qrData} alt={`QR code ${qrItem.itemUid}`}/>}<h2>{qrItem.brand} {qrItem.model}</h2><b>{qrItem.itemUid}</b><p>EUR {qrItem.size} · {qrItem.conditionGrade}</p><div><a className="module-button quiet" download={`${qrItem.itemUid}.png`} href={qrData}><Download size={15}/>Download PNG</a><button className="module-button primary" onClick={() => void printQr(qrItem, qrData)}><Printer size={15}/>Print Label</button></div></section></div>}
  </section>;
}

export function PurchasesModule({ notify, onChanged }: { notify: (value: string) => void; onChanged?: () => void }) {
  const [tab, setTab] = useState<'Detail' | 'List'>('Detail');
  const [form, setForm] = useState({ invoiceNo: '', date: today(), godown: 'Lahore Showroom', supplier: '', supplierInvoiceNo: '', supplierInvoiceDate: '', supplierAmountPkr: 0, grnNo: '', ntn: '', remarks: '', printBalance: true, discountPercent: 0, flatDiscountPkr: 0, miscPkr: 0 });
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
  const recalculate = () => setLines(current => current.map(line => { const discountPkr = Math.round(Number(line.purchasePricePkr) * Number(line.discountPercent) / 100); return { ...line, discountPkr, lineTotalPkr: Math.max(0, Number(line.purchasePricePkr) - discountPkr) }; }));
  const addExisting = (index: number, uid: string) => {
    const item = items.find(row => row.itemUid === uid);
    if (!item) { patchLine(index, 'existingItem', false); return; }
    setLines(current => current.map((line, row) => row === index ? { ...line, itemUid:item.itemUid,itemCode:item.sku,itemName:item.model,brand:item.brand,size:item.size,conditionGrade:item.conditionGrade,purchasePricePkr:item.unitCostPkr,pricePkr:item.pricePkr,color:item.color,category:item.category||'',alias:item.alias,classSilhouette:item.classSilhouette,binLocation:item.binLocation,existingItem:true } : line));
  };
  const newVoucher = () => { setSelected(null); setForm({ invoiceNo:'',date:today(),godown:'Lahore Showroom',supplier:'',supplierInvoiceNo:'',supplierInvoiceDate:'',supplierAmountPkr:0,grnNo:'',ntn:'',remarks:'',printBalance:true,discountPercent:0,flatDiscountPkr:0,miscPkr:0 }); setLines([emptyLine()]); setTab('Detail'); };
  const openRecord = async (record: PurchaseRecord) => {
    setBusy(true);
    try {
      const full = await window.fmIms.adminRequest<PurchaseRecord>(`/api/purchases/${encodeURIComponent(record.invoiceNo)}`);
      setSelected(full); setForm({ invoiceNo:full.invoiceNo,date:full.date.slice(0,10),godown:full.godown,supplier:full.supplierName,supplierInvoiceNo:full.supplierInvoiceNo,supplierInvoiceDate:full.supplierInvoiceDate||'',supplierAmountPkr:full.supplierAmountPkr,grnNo:full.grnNo||'',ntn:full.ntn||'',remarks:full.remarks||'',printBalance:full.printBalance,discountPercent:Number(full.discountPercent),flatDiscountPkr:full.flatDiscountPkr,miscPkr:full.miscPkr }); setLines(full.items); setTab('Detail');
    } catch (error) { notify(errorText(error)); } finally { setBusy(false); }
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      const result = await window.fmIms.adminRequest<{invoiceNo:string;purchaseNo:string;totalCostPkr:number}>('/api/purchases','POST',{
        clientTxnId:crypto.randomUUID(),invoiceNo:form.invoiceNo,godown:form.godown,supplier:form.supplier,supplierPhone:'',supplierInvoiceDate:form.supplierInvoiceDate||null,supplierAmountPkr:form.supplierAmountPkr,grnNo:form.grnNo,ntn:form.ntn,printBalance:form.printBalance,discountPercent:form.discountPercent,flatDiscountPkr:form.flatDiscountPkr,miscPkr:form.miscPkr,sourceType:'WHOLESALE',paymentMethod:'CASH',paidAmountPkr:0,notes:form.remarks,qcVerified:false,invoiceRef:form.supplierInvoiceNo||form.invoiceNo||'Supplier invoice',arrivalDate:form.date||null,freightCostPkr:0,cleaningCostPkr:0,
        items:lines.map(line=>({itemUid:line.itemUid,sku:line.itemCode,brand:line.brand,model:line.itemName,size:line.size,color:line.color||'Unspecified',conditionGrade:line.conditionGrade,unitCostPkr:Number(line.purchasePricePkr),pricePkr:Number(line.pricePkr),binLocation:line.binLocation||null,existingItem:Boolean(line.existingItem),quantity:1,discountPercent:Number(line.discountPercent),discountPkr:Number(line.discountPkr||Math.round(line.purchasePricePkr*line.discountPercent/100)),alias:line.alias,category:line.category,classSilhouette:line.classSilhouette,active:true}))
      });
      notify(`Purchase ${result.invoiceNo} posted · ${money(result.totalCostPkr)}`); newVoucher(); await Promise.all([loadItems(),loadRecords()]); onChanged?.();
    } catch (error) { notify(errorText(error)); }
    finally { setBusy(false); }
  };
  const sortBy = (column: keyof PurchaseRecord) => { if (sort === column) setAscending(value => !value); else { setSort(column); setAscending(true); } };
  const ordered = useMemo(() => [...records].sort((a,b) => { const left=a[sort],right=b[sort]; const compare=typeof left==='number'&&typeof right==='number'?left-right:String(left??'').localeCompare(String(right??''));return ascending?compare:-compare; }),[records,sort,ascending]);
  const printRecord = async (record: PurchaseRecord | null) => {
    if (!record) return;
    setBusy(true);
    try {
      await window.fmIms.adminRequest(`/api/purchases/${encodeURIComponent(record.invoiceNo)}/print`,'POST');
      const popup=window.open('','_blank','width=900,height=700'); if(!popup){notify('Allow pop-ups to print this purchase.');return;}
      popup.document.write(`<html><head><title>Purchase ${record.invoiceNo}</title><style>body{font:13px Arial;padding:26px;color:#1A1A1A}table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid #ddd;padding:8px;text-align:left}h1{margin-bottom:4px}</style></head><body><h1>FM LUXE · SUPPLIER PURCHASE</h1><p>Invoice ${record.invoiceNo} · ${record.date.slice(0,10)} · ${record.godown}</p><p>Supplier: ${record.supplierName} · Supplier Invoice: ${record.supplierInvoiceNo}</p><table><thead><tr><th>UID</th><th>Item</th><th>Brand</th><th>Size</th><th>Grade</th><th>Purchase price</th><th>Discount</th><th>Total</th></tr></thead><tbody>${record.items.map(line=>`<tr><td>${line.itemUid}</td><td>${line.itemName}</td><td>${line.brand}</td><td>${line.size}</td><td>${line.conditionGrade}</td><td>${money(line.purchasePricePkr)}</td><td>${money(line.discountPkr)}</td><td>${money(line.lineTotalPkr)}</td></tr>`).join('')}</tbody></table><h2>Grand Total ${money(record.totalPkr)}</h2><script>onload=()=>print()</script></body></html>`); popup.document.close();
    } catch(error){notify(errorText(error));} finally{setBusy(false);}
  };
  return <section className="module-page"><div className="module-heading"><div><span>INVENTORY CONTROL</span><h1>Purchases</h1><p>Supplier purchases and goods receiving vouchers</p></div><div className="module-heading-actions"><button className="module-button quiet" onClick={()=>void loadRecords()}><RefreshCw size={15}/>Refresh</button><button className="module-button primary" onClick={newVoucher}><Plus size={15}/>New purchase</button></div></div>
    <div className="module-tabs" role="tablist"><button role="tab" aria-selected={tab==='Detail'} className={tab==='Detail'?'active':''} onClick={()=>setTab('Detail')}>Detail <span>Supplier Purchase / GRN</span></button><button role="tab" aria-selected={tab==='List'} className={tab==='List'?'active':''} onClick={()=>{setTab('List');void loadRecords();}}>List <span>Purchase History</span></button></div>
    {tab==='Detail'?<form ref={formRef} className="module-card purchase-module-form" onSubmit={submit}><div className="module-card-heading"><div><span>{selected?'POSTED VOUCHER':'SUPPLIER RECEIVING'}</span><h2>{selected?`Invoice ${selected.invoiceNo}`:'Supplier Purchase / GRN Voucher'}</h2></div>{selected&&<button type="button" className="module-button quiet" onClick={()=>void printRecord(selected)}><Printer size={15}/>Print voucher</button>}</div>
      <div className="module-form-grid purchase-header-grid"><ModuleField label="Invoice No"><input value={form.invoiceNo} onChange={event=>patchForm('invoiceNo',event.target.value)} placeholder="Auto-generated if blank" readOnly={Boolean(selected)}/></ModuleField><ModuleField label="Date"><input type="date" value={form.date} onChange={event=>patchForm('date',event.target.value)} required readOnly={Boolean(selected)}/></ModuleField><ModuleField label="Godown / Location"><input value={form.godown} onChange={event=>patchForm('godown',event.target.value)} readOnly={Boolean(selected)}/></ModuleField><ModuleField label="Supplier"><input value={form.supplier} onChange={event=>patchForm('supplier',event.target.value)} required readOnly={Boolean(selected)}/></ModuleField><ModuleField label="Supplier Inv #"><input value={form.supplierInvoiceNo} onChange={event=>patchForm('supplierInvoiceNo',event.target.value)} readOnly={Boolean(selected)}/></ModuleField><ModuleField label="Supplier Date"><input type="date" value={form.supplierInvoiceDate} onChange={event=>patchForm('supplierInvoiceDate',event.target.value)} readOnly={Boolean(selected)}/></ModuleField><ModuleField label="Supplier Amt (PKR)"><input type="number" min="0" value={form.supplierAmountPkr} onChange={event=>patchForm('supplierAmountPkr',Number(event.target.value))} readOnly={Boolean(selected)}/></ModuleField><ModuleField label="GRN #"><input value={form.grnNo} onChange={event=>patchForm('grnNo',event.target.value)} readOnly={Boolean(selected)}/></ModuleField><ModuleField label="NTN"><input value={form.ntn} onChange={event=>patchForm('ntn',event.target.value)} readOnly={Boolean(selected)}/></ModuleField><ModuleField label="Remarks"><input value={form.remarks} onChange={event=>patchForm('remarks',event.target.value)} readOnly={Boolean(selected)}/></ModuleField><label className="module-toggle"><input type="checkbox" checked={form.printBalance} onChange={event=>patchForm('printBalance',event.target.checked)} disabled={Boolean(selected)}/><span><b>Print Balance</b><small>Include balance on voucher</small></span></label></div>
      <div className="purchase-lines-heading"><div><span>01 · RECEIVED PAIRS</span><h3>Line items</h3></div><div>{!selected&&<><button className="module-button quiet" type="button" onClick={recalculate}><RefreshCw size={14}/>Re-Calculate</button><button className="module-button quiet" type="button" onClick={()=>void loadItems()}><RefreshCw size={14}/>Refresh items</button><button className="module-button quiet" type="button" onClick={()=>setLines(current=>[...current,emptyLine()])}><Plus size={14}/>Quick-create item</button></>}</div></div>
      <div className="purchase-grid-scroll"><table className="purchase-lines-table"><thead><tr><th>Row</th><th>UID / Item Code</th><th>Item Name</th><th>Brand</th><th>EUR Size</th><th>Grade</th><th>Qty</th><th>Purchase Price</th><th>Disc %</th><th>Discount</th><th>Line Total</th><th></th></tr></thead><tbody>{lines.map((line,index)=>{const discount=Number(line.discountPkr||Math.round(line.purchasePricePkr*line.discountPercent/100));const lineTotal=Math.max(0,Number(line.purchasePricePkr)-discount);return <tr key={`${index}-${line.itemUid}`}><td>{index+1}</td><td><div className="purchase-uid-cell"><input value={line.itemUid} onChange={event=>patchLine(index,'itemUid',event.target.value.toUpperCase())} required readOnly={Boolean(selected)||Boolean(line.existingItem)}/>{!selected&&<select aria-label={`Item source ${index+1}`} value={line.existingItem?line.itemUid:'__new'} onChange={event=>event.target.value==='__new'?setLines(current=>current.map((value,row)=>row===index?{...emptyLine(),itemUid:value.itemUid}:value)):addExisting(index,event.target.value)}><option value="__new">New</option>{items.filter(item=>item.status!=='SOLD'&&item.status!=='RESERVED'&&!lines.some((other,row)=>row!==index&&other.itemUid===item.itemUid)).map(item=><option key={item.itemUid} value={item.itemUid}>{item.itemUid} · {item.brand} {item.model}</option>)}</select>}</div><small>{line.itemCode}</small></td><td><input value={line.itemName} onChange={event=>patchLine(index,'itemName',event.target.value)} required readOnly={Boolean(selected)||Boolean(line.existingItem)}/></td><td><input value={line.brand} onChange={event=>patchLine(index,'brand',event.target.value)} required readOnly={Boolean(selected)||Boolean(line.existingItem)}/></td><td><input value={line.size} onChange={event=>patchLine(index,'size',event.target.value)} required readOnly={Boolean(selected)||Boolean(line.existingItem)}/></td><td><select value={line.conditionGrade} onChange={event=>patchLine(index,'conditionGrade',event.target.value)} disabled={Boolean(selected)||Boolean(line.existingItem)}><option>A+ • Like New</option><option>A • Excellent</option><option>B • Very Good</option></select></td><td><input value="1" readOnly aria-label="Quantity, one-of-one pair"/></td><td><input type="number" min="0" value={line.purchasePricePkr} onChange={event=>patchLine(index,'purchasePricePkr',Number(event.target.value))} readOnly={Boolean(selected)}/></td><td><input type="number" min="0" max="100" step="0.1" value={line.discountPercent} onChange={event=>{const pct=Number(event.target.value);setLines(current=>current.map((value,row)=>row===index?{...value,discountPercent:pct,discountPkr:Math.round(value.purchasePricePkr*pct/100)}:value));}} readOnly={Boolean(selected)}/></td><td>{money(discount)}</td><td><b>{money(lineTotal)}</b></td><td>{!selected&&lines.length>1&&<button type="button" className="row-remove" onClick={()=>setLines(current=>current.filter((_,row)=>row!==index))} aria-label="Remove line"><X size={15}/></button>}</td></tr>})}</tbody></table></div>
      {!selected&&<div className="module-form-grid purchase-line-extra-grid">{lines.map((line,index)=>!line.existingItem&&<fieldset key={index}><legend>New item details · row {index+1}</legend><ModuleField label="Color"><input value={line.color} onChange={event=>patchLine(index,'color',event.target.value)} required/></ModuleField><ModuleField label="Retail price (PKR)"><input type="number" min="0" value={line.pricePkr} onChange={event=>patchLine(index,'pricePkr',Number(event.target.value))}/></ModuleField><ModuleField label="Category"><input value={line.category} onChange={event=>patchLine(index,'category',event.target.value)}/></ModuleField><ModuleField label="Alias"><input value={line.alias} onChange={event=>patchLine(index,'alias',event.target.value)}/></ModuleField><ModuleField label="Bin / Location"><input value={line.binLocation||''} onChange={event=>patchLine(index,'binLocation',event.target.value)}/></ModuleField></fieldset>)}</div>}
      <div className="purchase-summary"><div><span>Stock count</span><b>{lines.length}</b></div><ModuleField label="Disc %"><input type="number" min="0" max="100" step="0.1" value={form.discountPercent} onChange={event=>patchForm('discountPercent',Number(event.target.value))} readOnly={Boolean(selected)}/></ModuleField><ModuleField label="Flat Disc (PKR)"><input type="number" min="0" value={form.flatDiscountPkr} onChange={event=>patchForm('flatDiscountPkr',Number(event.target.value))} readOnly={Boolean(selected)}/></ModuleField><ModuleField label="Misc (PKR)"><input type="number" min="0" value={form.miscPkr} onChange={event=>patchForm('miscPkr',Number(event.target.value))} readOnly={Boolean(selected)}/></ModuleField><div className="purchase-grand-total"><span>Grand Total</span><b>{money(selected?.totalPkr ?? grandTotal)}</b></div></div>
      {!selected&&<footer className="module-form-footer"><span>Purchase posting, item links, and stock ledger entries commit together.</span><div><button type="button" className="module-button quiet" onClick={newVoucher}>Clear</button><button className="module-button primary" type="submit" disabled={busy||lines.length===0}><PackagePlus size={15}/>{busy?'Posting…':'Post Purchase'}</button></div></footer>}{selected&&<footer className="module-form-footer"><span>{selected.posted?'Posted to inventory':'Not posted'} · Print count {selected.printCounter}</span><button type="button" className="module-button quiet" onClick={newVoucher}><Plus size={15}/>New purchase</button></footer>}
    </form>:<section className="module-card"><div className="module-list-toolbar"><div><span>POSTED RECEIVING</span><h2>Purchase History</h2></div><label className="module-search"><Search size={16}/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search invoice, supplier, GRN…"/></label><button className="module-button quiet" onClick={()=>void loadRecords()}><RefreshCw size={15}/>Refresh</button></div><div className="module-table-wrap"><table className="module-table purchase-history-table"><thead><tr><th><button onClick={()=>sortBy('invoiceNo')}>Invoice No</button></th><th>Posted</th><th><button onClick={()=>sortBy('date')}>Date</button></th><th><button onClick={()=>sortBy('printCounter')}>Print Counter</button></th><th><button onClick={()=>sortBy('supplierName')}>Supplier Name</button></th><th><button onClick={()=>sortBy('totalPkr')}>Total (PKR)</button></th><th>Supplier Invoice Code</th><th>Supplier Invoice Date</th><th>GRN</th></tr></thead><tbody>{ordered.map(record=><tr key={record.invoiceNo} onClick={()=>void openRecord(record)} title="Open purchase detail"><td><b>{record.invoiceNo}</b></td><td><span className="module-status instock">{record.posted?'POSTED':'DRAFT'}</span></td><td>{record.date?.slice(0,10)}</td><td>{record.printCounter}</td><td>{record.supplierName}</td><td>{money(record.totalPkr)}</td><td>{record.supplierInvoiceNo||'—'}</td><td>{record.supplierInvoiceDate||'—'}</td><td>{record.grnNo||record.purchaseNo}</td></tr>)}</tbody></table>{ordered.length===0&&<div className="module-empty">No purchases found.</div>}</div><footer className="module-list-footer">{ordered.length} purchase records <span>Choose a row to open its detail voucher.</span></footer></section>}
  </section>;
}

function ModuleField({ label, children }: { label: string; children: ReactNode }) { return <label className="module-field"><span>{label}</span>{children}</label>; }
