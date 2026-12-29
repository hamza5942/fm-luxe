import { createRequire } from 'node:module';
import type { InventoryCatalogItem, OnlineOrderSummary, SaleReceiptMetadata } from '@fm-ims/shared';

const QRCode = createRequire(import.meta.url)('qrcode') as { toDataURL(value: string, options: { errorCorrectionLevel: 'H'; margin: number; width: number }): Promise<string> };
type PrintSettings = { labelPrinter: string; receiptPrinter: string; receiptWidthMm: 58 | 80 };
type HardwareDependencies = {
  ipcMain: { handle(channel: string, listener: (event: unknown, ...args: any[]) => unknown): void };
  getSettings(): PrintSettings;
  getCashier?(): string;
  getInventory(): Promise<InventoryCatalogItem[]>;
  printHtml(html: string, title: string, printer: string, pageSize?: { width: number; height: number }): Promise<{ accepted: boolean; mode: string; warning?: string }>;
};

const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);

export function registerHardwareHandlers(deps: HardwareDependencies) {
  deps.ipcMain.handle('labels:print', async (_event, payload: { items?: InventoryCatalogItem[]; itemUids?: string[]; profile?: string }) => {
    let items = Array.isArray(payload?.items) ? payload.items : [];
    if (!items.length && Array.isArray(payload?.itemUids)) items = (await deps.getInventory()).filter(item => payload.itemUids!.includes(item.itemUid));
    if (!items.length) throw new Error('Select at least one inventory item to print.');
    const size = payload.profile === '40 x 25 mm' ? { width: 40, height: 25 } : { width: 50, height: 30 };
    const qrMm = size.height === 25 ? 16 : 21;
    const labels = await Promise.all(items.map(async item => {
      const qr = await QRCode.toDataURL(item.itemUid, { errorCorrectionLevel: 'H', margin: 0, width: 256 });
      return `<article class="label"><header><b>FM LUXE</b><small>${escapeHtml(item.brand)} ${escapeHtml(item.model)}</small></header><main><img src="${qr}" alt="UID QR"><div><strong>${escapeHtml(item.itemUid)}</strong><span>EUR ${escapeHtml(item.size)} · Grade ${escapeHtml(item.conditionGrade)}</span><b>PKR ${item.pricePkr.toLocaleString('en-PK')}</b></div></main></article>`;
    }));
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>FM Luxe QR labels</title><style>@page{size:${size.width}mm ${size.height}mm;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;font-family:Arial,sans-serif;color:#111}.label{width:${size.width}mm;height:${size.height}mm;padding:1.4mm 1.8mm;overflow:hidden;page-break-after:always}.label:last-child{page-break-after:auto}header{height:5.2mm;display:flex;align-items:center;justify-content:space-between;gap:2mm;border-bottom:.25mm solid #aaa}header>b{font-size:8pt;letter-spacing:.7pt}header>small{max-width:64%;overflow:hidden;font-size:5.5pt;white-space:nowrap;text-overflow:ellipsis}main{height:calc(100% - 5.2mm);display:flex;align-items:center;gap:2mm;padding-top:.8mm}main img{width:${qrMm}mm;height:${qrMm}mm;object-fit:contain;image-rendering:pixelated}main div{min-width:0;display:grid;gap:1mm}main strong{font-size:7pt;overflow-wrap:anywhere}main span{font-size:6pt}main b{font-size:8pt}</style></head><body>${labels.join('')}</body></html>`;
    return deps.printHtml(html, 'FM Luxe QR labels', deps.getSettings().labelPrinter, { width: size.width * 1000, height: size.height * 1000 });
  });
  deps.ipcMain.handle('receipt:print', async (_event, payload: SaleReceiptMetadata | { kind: 'online-order'; order: OnlineOrderSummary }) => {
    const settings = deps.getSettings();
    const order = (payload as { kind?: string; order?: OnlineOrderSummary }).kind === 'online-order' ? (payload as { kind: 'online-order'; order: OnlineOrderSummary }).order : null;
    const receipt = payload as SaleReceiptMetadata;
    const online = order !== null;
    const ref = order ? order.orderNo : receipt.receiptNumber;
    const lines = order ? order.items.map(item => ({ itemUid: item.itemUid, name: `${item.brand} ${item.model}`, size: item.size, quantity: 1, lineTotalPkr: item.pricePkr })) : receipt.lines;
    const subtotal = order ? order.subtotalPkr : receipt.subtotalPkr;
    const discount = order ? order.discountPkr : receipt.discountPkr;
    const total = order ? order.totalPkr : receipt.totalPkr;
    const payment = order ? order.paymentMethod : receipt.paymentMethod;
    const cash = !order && receipt.paymentMethod === 'CASH' ? `<div class="row"><span>Cash received</span><b>PKR ${receipt.cashReceivedPkr.toLocaleString('en-PK')}</b></div><div class="row"><span>Change due</span><b>PKR ${receipt.changeDuePkr.toLocaleString('en-PK')}</b></div>` : '';
    const delivery = order ? `<section class="delivery"><b>${escapeHtml(order.customerName)}</b><br>${escapeHtml(order.phone)}<br>${escapeHtml(order.city)}<br>${escapeHtml(order.address)}${order.deliveryNotes ? `<br><span>${escapeHtml(order.deliveryNotes)}</span>` : ''}</section>` : '';
    const quantity = lines.reduce((sum, line) => sum + line.quantity, 0);
    const rows = lines.map((line, index) => `<tr><td class="number">${index + 1}</td><td class="description"><b>${escapeHtml(line.name)}</b><small>${escapeHtml(line.itemUid)} · EUR ${escapeHtml(line.size)}</small></td><td class="money">${Math.round(line.lineTotalPkr / line.quantity).toLocaleString('en-PK')}</td><td class="money">0%</td><td class="qty">${line.quantity}</td><td class="money">0</td><td class="money">${line.lineTotalPkr.toLocaleString('en-PK')}</td></tr>`).join('');
    const createdAt = order ? order.createdAt : receipt.createdAt;
    const customerName = order?.customerName ?? receipt.customerName;
    const cashier = deps.getCashier?.() || 'Counter staff';
    const tendered = order ? (order.paymentMethod === 'COD' ? total : 0) : receipt.paymentMethod === 'CASH' ? receipt.cashReceivedPkr : 0;
    const charged = order ? total : receipt.paymentMethod === 'CASH' ? total : 0;
    const balance = order ? 0 : receipt.balanceDuePkr;
    const cashDetails = online ? '' : `<div class="cash-details"><div class="sum-row"><span>Cash tendered</span><b>PKR ${tendered.toLocaleString()}</b></div><div class="sum-row"><span>Amount charged</span><b>PKR ${charged.toLocaleString()}</b></div><div class="sum-row"><span>Balance</span><b>PKR ${balance.toLocaleString()}</b></div>${receipt.changeDuePkr > 0 ? `<div class="sum-row"><span>Change</span><b>PKR ${receipt.changeDuePkr.toLocaleString()}</b></div>` : ''}</div>`;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>FM Luxe ${online ? 'order slip' : 'sale invoice'} ${escapeHtml(ref)}</title><style>
      @page{size:${settings.receiptWidthMm}mm auto;margin:3mm}*{box-sizing:border-box}body{width:${settings.receiptWidthMm - 6}mm;margin:0;font:10px Arial,sans-serif;color:#171717}
      body{width:${settings.receiptWidthMm - 6}mm;margin:0 auto;padding:0;font:9px Arial,sans-serif;color:#171717}.receipt{border:1px solid #444;padding:2.5mm 2mm}.brand{text-align:center;padding:2px 0 7px;border-bottom:1px dashed #444}.brand h1{font:900 22px Arial,sans-serif;letter-spacing:1.4px;margin:0 0 4px}.brand .address{font-size:8px;line-height:1.3}.brand .kind{font-weight:700;margin-top:8px;font-size:10px}
      .meta{padding:6px 0;border-bottom:1px solid #555;font-size:8px;line-height:1.5}.meta-row{display:flex;justify-content:space-between;gap:5px}.meta b{font-weight:700}.customer{overflow-wrap:anywhere}
      table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:7px}thead{border-bottom:1px solid #333}th{text-align:right;padding:5px 1px;font-size:7px}th:first-child,td.number{text-align:left;width:5%}th:nth-child(2){text-align:left;width:33%}th:nth-child(3){width:15%}th:nth-child(4){width:10%}th:nth-child(5){width:9%}th:nth-child(6){width:8%}th:nth-child(7){width:20%}td{padding:5px 1px 6px;border-bottom:1px solid #aaa;vertical-align:top}td.description b{display:block;font-size:8px;line-height:1.2;overflow-wrap:anywhere}td.description small{display:block;margin-top:2px;font-size:6px;color:#555;overflow-wrap:anywhere}.money{text-align:right;white-space:nowrap}.qty{text-align:center}
      .totals-area{display:grid;grid-template-columns:minmax(0,.75fr) minmax(0,1.6fr);gap:2mm;padding-top:5px;border-top:1px solid #555}.total-qty{padding:6px 0;font-size:8px}.summary{padding:0 0 5px}.sum-row{display:grid;grid-template-columns:minmax(0,1fr) 24mm;gap:2px;padding:2px 0;font-size:8px}.sum-row span{text-align:right}.sum-row b{text-align:right;white-space:nowrap}.cash-details{margin-top:4px;padding-top:4px;border-top:1px solid #777}.payable{font-size:11px;font-weight:700;padding:5px 0}.software-credit{text-align:left;font-size:7px;line-height:1.35;margin:8px 0 0}
      </style></head><body><article class="receipt"><header class="brand"><h1>FM LUXE</h1><div class="address">Lahore Showroom</div><div class="kind">${online ? 'ONLINE ORDER SLIP' : 'SALE INVOICE'}</div></header>
      <section class="meta"><div class="meta-row"><span><b>Invoice #:</b> ${escapeHtml(ref)}</span><span><b>POS No:</b> COUNTER 01</span></div><div class="meta-row"><span><b>Cashier:</b> ${escapeHtml(cashier)}</span><span>${new Date(createdAt).toLocaleString('en-PK')}</span></div><div><b>Mode of Payment:</b> ${escapeHtml(payment)}</div><div class="customer"><b>Customer:</b> ${escapeHtml(customerName || 'Walk-in Customer')}</div><div><b>Remarks:</b> ${!online && receipt.couponCode ? escapeHtml(receipt.couponCode) : '—'}</div>${order ? `<div><b>Phone:</b> ${escapeHtml(order.phone)}</div><div><b>Delivery:</b> ${escapeHtml(order.city)} · ${escapeHtml(order.address)}</div>` : ''}</section>
      <table><thead><tr><th>#</th><th>Description</th><th>Price</th><th>GST %</th><th>Qty</th><th>GST</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>
      <section class="totals-area"><div class="total-qty">Total Qty: <b>${quantity}</b></div><div class="summary"><div class="sum-row"><span>Total Amount</span><b>PKR ${subtotal.toLocaleString('en-PK')}</b></div><div class="sum-row"><span>Sales Tax</span><b>PKR 0</b></div><div class="sum-row"><span>Discount</span><b>PKR ${discount.toLocaleString('en-PK')}</b></div><div class="sum-row"><span>POS Service Fee</span><b>PKR 0</b></div><div class="sum-row payable"><span>Payable</span><b>PKR ${total.toLocaleString('en-PK')}</b></div>${cashDetails}</div></section>
      <footer class="software-credit">Computer Software developed by Codex Solutions. Ph<br>+92 321 9307662</footer></article></body></html>`;
    const height = Math.max(100000, (85 + lines.length * 17 + (order ? 20 : 0)) * 1000);
    return deps.printHtml(html, `Receipt ${ref}`, settings.receiptPrinter, { width: settings.receiptWidthMm * 1000, height });
  });
  deps.ipcMain.handle('hardware:test-print', async (_event, kind: 'label' | 'receipt') => {
    const settings = deps.getSettings();
    const printer = kind === 'label' ? settings.labelPrinter : settings.receiptPrinter;
    const html = kind === 'label' ? '<!doctype html><html><body style="font:12px Arial;padding:3mm"><b>FM LUXE</b><hr>Printer test<br>QR label size check</body></html>' : '<!doctype html><html><body style="font:12px Arial;padding:3mm"><center><h2>FM LUXE</h2>Receipt printer test<br>4-Day Return Guarantee</center></body></html>';
    return deps.printHtml(html, `FM Luxe ${kind} printer test`, printer, kind === 'label' ? { width: 50000, height: 30000 } : { width: settings.receiptWidthMm * 1000, height: 150000 });
  });
}
