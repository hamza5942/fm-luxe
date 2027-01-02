'use client';

import QRCode from 'qrcode';
import type {
  InventoryCatalogItem, OnlineOrderSummary, OnlineOrderStatus, PurchaseRecord,
  PurchaseRequest, PurchaseReturnRecord, PurchaseReturnRequest, PurchaseVoucher,
  SaleReceiptMetadata, SalesReturnRecord, SalesReturnRequest, CompleteSaleRequest,
} from '@fm-ims/shared';

const defaultApiUrl = process.env.NODE_ENV === 'development'
  ? 'http://127.0.0.1:4100'
  : 'https://fm-luxe-backend.vercel.app';
const API = (process.env.NEXT_PUBLIC_API_URL || defaultApiUrl).replace(/\/$/, '');
const TOKEN = 'fm-ims-web-token';
type WebSession = { token: string; email: string; role: 'ADMIN' | 'EMPLOYEE'; issuedAt: string };
type Hardware = { labelPrinter: string; receiptPrinter: string; purchasePrinter: string; receiptWidthMm: 58 | 80; scanThresholdMs: number };
const defaultHardware: Hardware = { labelPrinter: '', receiptPrinter: '', purchasePrinter: '', receiptWidthMm: 80, scanThresholdMs: 50 };
const getToken = () => typeof window === 'undefined' ? '' : localStorage.getItem(TOKEN) || '';

async function api<T>(route: string, init: RequestInit = {}, authenticated = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
  const token = getToken();
  if (authenticated && token) headers.set('authorization', `Bearer ${token}`);
  let response: Response;
  try { response = await fetch(`${API}${route}`, { ...init, headers, cache: 'no-store' }); }
  catch { throw new Error(`Cannot reach FM Luxe API at ${API}. Check the API deployment and CORS settings.`); }
  if (response.status === 204) return null as T;
  const result = await response.json().catch(() => null) as (T & { error?: string; message?: string }) | null;
  if (!response.ok) {
    if (response.status === 401) localStorage.removeItem(TOKEN);
    throw new Error(result?.message || result?.error || `FM Luxe API request failed (${response.status}).`);
  }
  return result as T;
}
const json = (method: string, value?: unknown): RequestInit => ({ method, ...(value === undefined ? {} : { body: JSON.stringify(value) }) });
const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
function openPrintPopup(width = 900, height = 720) {
  const popup = window.open('', '_blank', `width=${width},height=${height}`);
  if (!popup) return null;
  popup.opener = null;
  return popup;
}
function writeAndPrint(popup: Window | null, title: string, content: string, page = '@page{size:auto;margin:8mm}', extraCss = '') {
  if (!popup) return { accepted: true, mode: 'preview', warning: 'Allow pop-ups to open the print preview.' };
  popup.document.open();
  popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>body{font:14px Arial,sans-serif;color:#222;padding:24px}table{width:100%;border-collapse:collapse}th,td{padding:8px;border-bottom:1px solid #ddd;text-align:left}@media print{body{padding:0}}${page}${extraCss}</style></head><body>${content}</body></html>`);
  popup.document.close(); popup.focus(); popup.onafterprint = () => popup.close();
  window.setTimeout(() => popup.print(), 250);
  return { accepted: true, mode: 'preview' };
}
function print(title: string, content: string, page = '@page{size:auto;margin:8mm}') {
  return writeAndPrint(openPrintPopup(), title, content, page);
}
function hardware(): Hardware {
  try { return { ...defaultHardware, ...JSON.parse(localStorage.getItem('fm-ims-web-hardware') || '{}') }; }
  catch { return defaultHardware; }
}

export function installAdminBridge() {
  if (typeof window === 'undefined' || window.fmIms) return;
  window.fmIms = {
    apiBaseUrl: async () => API,
    focusScan: async () => { window.dispatchEvent(new Event('fm:scan-focus')); return true; },
    printLabels: async ({ items, profile }) => {
      if (!items.length) throw new Error('Select at least one inventory item to print.');
      const popup = openPrintPopup(760, 720);
      if (!popup) return { accepted: true, mode: 'preview', warning: 'Allow pop-ups to open the print preview.' };
      const size = profile === '40 x 25 mm' ? { width: 40, height: 25 } : { width: 50, height: 30 };
      const qrMm = size.height === 25 ? 16 : 21;
      const labels = await Promise.all(items.map(async item => {
        const qr = await QRCode.toDataURL(item.itemUid, { errorCorrectionLevel: 'H', margin: 0, width: 256 });
        return `<article class="label"><header><b>FM LUXE</b><small>${escapeHtml(item.brand)} ${escapeHtml(item.model)}</small></header><main><img src="${qr}" alt="UID QR"/><div><strong>${escapeHtml(item.itemUid)}</strong><span>EUR ${escapeHtml(item.size)} · Grade ${escapeHtml(item.conditionGrade)}</span><b>PKR ${item.pricePkr.toLocaleString('en-PK')}</b></div></main></article>`;
      }));
      const css = `*{box-sizing:border-box}html,body{margin:0;padding:0;font-family:Arial,sans-serif;color:#111}.label{width:${size.width}mm;height:${size.height}mm;padding:1.4mm 1.8mm;overflow:hidden;page-break-after:always;border:0.2mm dashed #ccc}.label:last-child{page-break-after:auto}header{height:5.2mm;display:flex;align-items:center;justify-content:space-between;gap:2mm;border-bottom:.25mm solid #aaa}header>b{font-size:8pt;letter-spacing:.7pt}header>small{max-width:64%;overflow:hidden;font-size:5.5pt;white-space:nowrap;text-overflow:ellipsis}main{height:calc(100% - 5.2mm);display:flex;align-items:center;gap:2mm;padding-top:.8mm}main img{width:${qrMm}mm;height:${qrMm}mm;object-fit:contain;image-rendering:pixelated}main div{min-width:0;display:grid;gap:1mm}main strong{font-size:7pt;overflow-wrap:anywhere}main span{font-size:6pt}main b{font-size:8pt}@media print{.label{border:none}}`;
      return writeAndPrint(popup, 'FM Luxe QR labels', labels.join(''), `@page{size:${size.width}mm ${size.height}mm;margin:0}`, css);
    },
    printReceipt: async receipt => print('FM Luxe receipt', '<h1>FM LUXE</h1>' + ('kind' in receipt
      ? `<p>Online order #${receipt.order.orderNo}</p><table>${receipt.order.items.map(x => `<tr><td>${x.brand} ${x.model} · EUR ${x.size}</td><td>PKR ${x.pricePkr.toLocaleString('en-PK')}</td></tr>`).join('')}</table><h2>Total PKR ${receipt.order.totalPkr.toLocaleString('en-PK')}</h2>`
      : `<p>Receipt ${receipt.receiptNumber}</p><table>${receipt.lines.map(x => `<tr><td>${x.name} · ${x.itemUid}</td><td>${x.quantity} × PKR ${x.unitPricePkr.toLocaleString('en-PK')}</td></tr>`).join('')}</table><h2>Total PKR ${receipt.totalPkr.toLocaleString('en-PK')}</h2>`)),
    listPrinters: async () => [],
    getHardwareSettings: async () => hardware(),
    saveHardwareSettings: async value => { const next = { ...hardware(), ...value }; localStorage.setItem('fm-ims-web-hardware', JSON.stringify(next)); return next; },
    testPrint: async kind => print(`FM Luxe ${kind} print test`, `<h1>FM LUXE</h1><p>${kind} print preview</p>`),
    syncQueue: async () => ({ synced: 0, pending: 0, conflicts: [] }),
    listInventory: async () => api<InventoryCatalogItem[]>('/api/inventory'),
    adminRequest: async <T,>(route: string, method = 'GET', body?: unknown) => api<T>(route, json(method, body)),
    lookupInventory: async uid => api<InventoryCatalogItem>(`/api/inventory/${encodeURIComponent(uid)}`),
    listOnlineOrders: async () => api<OnlineOrderSummary[]>('/api/admin/orders'),
    updateOnlineOrder: async (orderNo: string, value: { status?: OnlineOrderStatus; action?: 'CONFIRM_PAYMENT'; trackingNote?: string }) => api<{ orderNo: string; status?: OnlineOrderStatus; paymentStatus?: string }>(`/api/admin/orders/${encodeURIComponent(orderNo)}/status`, json('PATCH', value)),
    openCustomerWhatsApp: async (phone, message) => { const digits = phone.replace(/\D/g, ''); if (!/^92\d{10}$/.test(digits)) throw new Error('This order does not have a valid Pakistani WhatsApp number.'); window.open(`https://wa.me/${digits}?text=${encodeURIComponent(message.slice(0, 4000))}`, '_blank', 'noopener,noreferrer'); return { opened: true }; },
    listPurchases: async () => api<PurchaseRecord[]>('/api/purchase-history/legacy'),
    listPurchaseVouchers: async () => api<PurchaseVoucher[]>('/api/admin/purchases'),
    getPurchaseVoucher: async no => api<PurchaseVoucher>(`/api/admin/purchases/${encodeURIComponent(no)}`),
    printPurchaseVoucher: async (no, format = 'A4') => { const v = await api<PurchaseVoucher>(`/api/admin/purchases/${encodeURIComponent(no)}`); return print(`Purchase voucher ${no}`, `<h1>FM LUXE · PURCHASE VOUCHER</h1><p>${v.purchase_no} · ${v.created_at}</p><p>Supplier: ${v.supplier_name}</p><table><thead><tr><th>UID</th><th>Brand / model</th><th>Size</th><th>Cost</th></tr></thead><tbody>${v.items.map(x => `<tr><td>${x.uid}</td><td>${x.brand} ${x.model}</td><td>${x.eur_size}</td><td>PKR ${Number(x.cost_pkr).toLocaleString('en-PK')}</td></tr>`).join('')}</tbody></table><h2>Total PKR ${Number(v.total_cost_pkr).toLocaleString('en-PK')}</h2>`, format === '80MM' ? '@page{size:80mm auto;margin:4mm}' : '@page{size:A4;margin:12mm}'); },
    exportPurchasePdf: async no => { await window.fmIms.printPurchaseVoucher(no, 'A4'); return { saved: true }; },
    createPurchase: async value => api<{ purchaseId: string; itemCount: number; totalCostPkr: number }>('/api/purchases', json('POST', value)),
    listPurchaseReturns: async () => api<PurchaseReturnRecord[]>('/api/purchase-returns'),
    createPurchaseReturn: async value => api<{ returnId: string; itemCount: number; totalCreditPkr: number }>('/api/purchase-returns', json('POST', value)),
    listSalesReturns: async () => api<SalesReturnRecord[]>('/api/sales-returns'),
    listSalesReturnCandidates: async () => api<Array<{ source: 'COUNTER' | 'ONLINE'; itemUid: string; pricePkr: number; referenceNo: string; orderNo: string | null }>>('/api/admin/sales-returns/candidates'),
    createOnlineSalesReturn: async value => api<{ returnId: string; amountPkr: number }>('/api/admin/sales-returns/online', json('POST', value)),
    createSalesReturn: async value => api<{ returnId: string; amountPkr: number }>('/api/sales-returns', json('POST', value)),
    completeSale: async (value: CompleteSaleRequest) => api<SaleReceiptMetadata>('/api/sales', json('POST', value)),
    authLogin: async (email, password) => { const username = email.trim().toLowerCase(); const loginEmail = username === 'admin' ? 'admin@gmail.com' : username === 'test' ? 'test@gmail.com' : username; const v = await api<{ token: string; user: { email: string; role: 'ADMIN' | 'EMPLOYEE' } }>('/api/auth/login', json('POST', { email: loginEmail, password }), false); const s: WebSession = { token: v.token, email: v.user.email, role: v.user.role, issuedAt: new Date().toISOString() }; localStorage.setItem(TOKEN, s.token); localStorage.setItem('fm-ims-web-session', JSON.stringify(s)); return { email: s.email, role: s.role, issuedAt: s.issuedAt }; },
    authLogout: async () => { try { await api('/api/auth/logout', json('POST')); } finally { localStorage.removeItem(TOKEN); localStorage.removeItem('fm-ims-web-session'); } },
    authSession: async () => { const token = getToken(); if (!token) return null; const v = await api<{ user: { email: string; role: 'ADMIN' | 'EMPLOYEE' } }>('/api/auth/me'); return { email: v.user.email, role: v.user.role, issuedAt: new Date().toISOString() }; },
    onScanFocus: callback => { window.addEventListener('fm:scan-focus', callback); return () => window.removeEventListener('fm:scan-focus', callback); },
  };
}
