import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CheckoutStore } from '@fm-ims/db';
import { CompleteSaleRequestSchema, type InventoryCatalogItem, type OnlineOrderSummary, type OnlineOrderStatus, type PurchaseRecord, type PurchaseRequest, type PurchaseReturnRecord, type PurchaseReturnRequest, type PurchaseVoucher, type SaleReceiptMetadata, type SalesReturnRecord, type SalesReturnRequest } from '@fm-ims/shared';
import { registerHardwareHandlers } from './hardware.js';
import { buildPurchaseVoucherHtml } from './purchaseVoucher.js';
const electron = createRequire(import.meta.url)('electron') as typeof import('electron');
const { app, BrowserWindow, dialog, ipcMain, safeStorage, shell } = electron;
const here = path.dirname(fileURLToPath(import.meta.url));
let mainWindow: import('electron').BrowserWindow | undefined;
let checkoutStore: CheckoutStore | undefined;
type SavedAuth = { token: string; email: string; role: 'ADMIN' | 'EMPLOYEE'; issuedAt: string };
let memoryAuth: SavedAuth | null = null;
const defaultApiBaseUrl = app.isPackaged ? 'https://fm-luxe-backend.vercel.app' : 'http://127.0.0.1:4100';
const apiBaseUrl = (process.env.FM_IMS_API_URL ?? process.env.VITE_FM_IMS_API_URL ?? defaultApiBaseUrl).replace(/\/$/, '');
const authTokenPath = path.join(app.getPath('userData'), 'fm-ims-auth.enc');
const hardwareSettingsPath = path.join(app.getPath('userData'), 'fm-ims-hardware.json');
type HardwareSettings = { labelPrinter: string; receiptPrinter: string; purchasePrinter: string; receiptWidthMm: 58 | 80; scanThresholdMs: number };
const defaultHardwareSettings: HardwareSettings = { labelPrinter: '', receiptPrinter: '', purchasePrinter: '', receiptWidthMm: 80, scanThresholdMs: 50 };
function getHardwareSettings(): HardwareSettings {
  try { const value = JSON.parse(readFileSync(hardwareSettingsPath, 'utf8')) as Partial<HardwareSettings>; return { ...defaultHardwareSettings, ...value, receiptWidthMm: value.receiptWidthMm === 58 ? 58 : 80, scanThresholdMs: Math.min(200, Math.max(20, Number(value.scanThresholdMs) || 50)) }; }
  catch { return { ...defaultHardwareSettings }; }
}
function saveHardwareSettings(value: Partial<HardwareSettings>): HardwareSettings {
  const current = getHardwareSettings();
  const next: HardwareSettings = { labelPrinter: String(value.labelPrinter ?? current.labelPrinter), receiptPrinter: String(value.receiptPrinter ?? current.receiptPrinter), purchasePrinter: String(value.purchasePrinter ?? current.purchasePrinter), receiptWidthMm: value.receiptWidthMm === 80 ? 80 : value.receiptWidthMm === 58 ? 58 : current.receiptWidthMm, scanThresholdMs: Math.min(200, Math.max(20, Number(value.scanThresholdMs ?? current.scanThresholdMs) || 50)) };
  mkdirSync(path.dirname(hardwareSettingsPath), { recursive: true });
  writeFileSync(hardwareSettingsPath, JSON.stringify(next, null, 2));
  return next;
}
async function printHtml(html: string, title: string, printerName: string, pageSize?: { width: number; height: number }) {
  const preview = new BrowserWindow({ width: 760, height: 820, show: !printerName, title, backgroundColor: '#FAF8F5', webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  await preview.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  const options = { printBackground: true, ...(pageSize ? { pageSize } : {}) };
  if (!printerName) { preview.webContents.print({ ...options, silent: false }, (_success, reason) => { if (reason) console.warn(`${title} print was not completed:`, reason); }); return { accepted: true, mode: 'preview' }; }
  const success = await new Promise<boolean>(resolve => preview.webContents.print({ ...options, silent: true, deviceName: printerName }, (ok, reason) => { if (!ok && reason) console.warn(`${title} silent print failed:`, reason); resolve(ok); }));
  if (success) { preview.close(); return { accepted: true, mode: 'silent' }; }
  preview.show();
  preview.webContents.print({ ...options, silent: false }, (_ok, reason) => { if (reason) console.warn(`${title} preview print was not completed:`, reason); });
  return { accepted: true, mode: 'preview', warning: `Printer “${printerName}” is unavailable. A print preview was opened.` };
}
function readStoredAuth(): SavedAuth | null {
  if (memoryAuth) return memoryAuth;
  if (!existsSync(authTokenPath) || !safeStorage.isEncryptionAvailable()) return null;
  try {
    const value = JSON.parse(safeStorage.decryptString(readFileSync(authTokenPath))) as Partial<SavedAuth>;
    return typeof value.token === 'string' && typeof value.email === 'string' && (value.role === 'ADMIN' || value.role === 'EMPLOYEE') && typeof value.issuedAt === 'string'
      ? value as SavedAuth : null;
  } catch { return null; }
}
function readAuthToken(): string | null { return readStoredAuth()?.token ?? null; }
function storeAuth(value: SavedAuth, remember: boolean): void {
  memoryAuth = value;
  if (remember) {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure token storage is unavailable on this device');
    mkdirSync(path.dirname(authTokenPath), { recursive: true });
    writeFileSync(authTokenPath, safeStorage.encryptString(JSON.stringify(value)));
  } else if (existsSync(authTokenPath)) rmSync(authTokenPath);
}
function clearAuthToken(): void {
  memoryAuth = null;
  if (existsSync(authTokenPath)) rmSync(authTokenPath);
}
async function apiFetch(route: string, token: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('authorization', `Bearer ${token}`);
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
  return fetch(`${apiBaseUrl}${route}`, { ...init, headers });
}
async function fetchPurchaseVoucher(purchaseNo: string): Promise<PurchaseVoucher> {
  const token = readAuthToken();
  if (!token) throw new Error('Sign in before opening a purchase voucher.');
  const response = await apiFetch(`/api/admin/purchases/${encodeURIComponent(purchaseNo)}`, token);
  const result = await response.json().catch(() => null) as PurchaseVoucher | { error?: string; message?: string } | null;
  if (!response.ok || !result || 'error' in result) throw new Error(result && 'error' in result ? result.message ?? result.error ?? 'Unable to load purchase voucher.' : 'Unable to load purchase voucher.');
  return result as PurchaseVoucher;
}

// Some Windows driver environments fail while Chromium probes hardware GPU access.
app.disableHardwareAcceleration();
const sessionDataPath = path.join(app.getPath('temp'), 'fm-luxe-electron-session');
mkdirSync(sessionDataPath, { recursive: true });
app.setPath('sessionData', sessionDataPath);

function createWindow() {
  const preloadPath = path.resolve(here, 'preload.cjs');
  if (!existsSync(preloadPath)) throw new Error(`FM IMS preload bridge was not built at ${preloadPath}`);
  mainWindow = new BrowserWindow({ width: 1440, height: 940, minWidth: 1024, minHeight: 700,
    backgroundColor: '#FAF8F5', title: 'FM Luxe - Sale',
    webPreferences: { preload: preloadPath, contextIsolation: true, nodeIntegration: false, sandbox: true } });
  mainWindow.webContents.on('preload-error', (_event, failedPath, error) => {
    console.error(`FM IMS preload failed (${failedPath}):`, error);
  });
  if (process.env.VITE_DEV_SERVER_URL) void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  else void mainWindow.loadFile(path.join(here, '../dist/index.html'));
}
app.whenReady().then(() => {
  checkoutStore = new CheckoutStore(path.join(app.getPath('userData'), 'fm-ims.sqlite'));
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => checkoutStore?.close());

ipcMain.handle('scan:focus', () => { mainWindow?.webContents.send('scan:focus-request'); return true; });
ipcMain.handle('api:base-url', () => apiBaseUrl);
ipcMain.handle('admin:request', async (_event, route: unknown, method: unknown = 'GET', body?: unknown) => {
  const token = readAuthToken();
  if (!token) throw new Error('Sign in before using administration tools.');
  const path = String(route ?? '');
  if (!path.startsWith('/api/admin/') || path.includes('..')) throw new Error('Invalid administration API route.');
  const response = await apiFetch(path, token, { method: String(method), ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  if (response.status === 204) return null;
  const result = await response.json().catch(() => null) as { error?: string; message?: string } | null;
  if (!response.ok) throw new Error(result?.message ?? result?.error ?? `Administration request failed (${response.status}).`);
  return result;
});
ipcMain.handle('hardware:settings:get', () => getHardwareSettings());
ipcMain.handle('hardware:settings:save', (_event, settings: Partial<HardwareSettings>) => saveHardwareSettings(settings));
ipcMain.handle('hardware:printers:list', async () => {
  if (!mainWindow || mainWindow.isDestroyed()) throw new Error('The desktop print service is not ready. Restart FM IMS and try again.');
  return (await mainWindow.webContents.getPrintersAsync()).map(printer => ({ name: printer.name, displayName: printer.displayName, isDefault: printer.isDefault, status: printer.status }));
});
ipcMain.handle('inventory:list', async () => {
  const token = readAuthToken();
  if (!token) throw new Error('Sign in before loading inventory.');
  const response = await apiFetch('/api/inventory', token);
  if (!response.ok) throw new Error('Unable to load inventory from the FM IMS API.');
  return await response.json() as InventoryCatalogItem[];
});
ipcMain.handle('inventory:lookup', async (_event, rawUid: unknown) => {
  const token = readAuthToken();
  if (!token) throw new Error('Sign in before scanning inventory.');
  const uid = String(rawUid ?? '').trim();
  if (!uid) throw new Error('Scan or enter an item UID.');
  const response = await apiFetch(`/api/inventory/${encodeURIComponent(uid)}`, token);
  const result = await response.json().catch(() => null) as InventoryCatalogItem | { message?: string; error?: string } | null;
  if (!response.ok) throw new Error(result && 'message' in result ? result.message ?? 'Item lookup failed.' : result && 'error' in result ? result.error ?? 'Item lookup failed.' : 'Item lookup failed.');
  return result as InventoryCatalogItem;
});
registerHardwareHandlers({
  ipcMain,
  getSettings: getHardwareSettings,
  getCashier: () => readStoredAuth()?.email ?? 'Counter staff',
  printHtml,
  getInventory: async () => {
    const token = readAuthToken();
    if (!token) throw new Error('Sign in before loading inventory for label printing.');
    const response = await apiFetch('/api/inventory', token);
    if (!response.ok) throw new Error('Unable to load inventory for label printing.');
    return await response.json() as InventoryCatalogItem[];
  },
});
ipcMain.handle('online-orders:list', async () => {
  const token = readAuthToken();
  if (!token) throw new Error('Sign in before loading online orders.');
  const response = await apiFetch('/api/admin/orders', token);
  const result = await response.json().catch(() => null) as OnlineOrderSummary[] | { error?: string; message?: string } | null;
  if (!response.ok) throw new Error(result && !Array.isArray(result) ? result.message ?? result.error ?? 'Unable to load online orders.' : 'Unable to load online orders.');
  return result as OnlineOrderSummary[];
});
ipcMain.handle('online-orders:update', async (_event, orderNo: string, update: { status?: OnlineOrderStatus; action?: 'CONFIRM_PAYMENT'; trackingNote?: string }) => {
  const token = readAuthToken();
  if (!token) throw new Error('Sign in before updating an online order.');
  const response = await apiFetch(`/api/admin/orders/${encodeURIComponent(orderNo)}/status`, token, { method: 'PATCH', body: JSON.stringify(update) });
  const result = await response.json().catch(() => null) as { error?: string; message?: string; status?: OnlineOrderStatus; currentStatus?: string; requestedStatus?: string } | null;
  if (!response.ok) {
    if (result?.error === 'INVALID_ORDER_STATUS_TRANSITION') {
      throw new Error(`Cannot change order ${orderNo} from ${result.currentStatus ?? 'unknown'} to ${result.requestedStatus ?? update.status ?? 'unknown'}. Refresh the order and choose an available action.`);
    }
    throw new Error(result?.message ?? result?.error ?? 'Unable to update online order.');
  }
  return result;
});
ipcMain.handle('online-orders:whatsapp', async (_event, phone: string, message: string) => {
  const normalized = String(phone ?? '').replace(/\D/g, '');
  if (!/^92\d{10}$/.test(normalized)) throw new Error('This order does not have a valid Pakistani WhatsApp number.');
  const url = `https://wa.me/${normalized}?text=${encodeURIComponent(String(message ?? '').slice(0, 4000))}`;
  await shell.openExternal(url);
  return { opened: true };
});
ipcMain.handle('purchases:list', async () => {
  const token = readAuthToken();
  if (!token) throw new Error('Sign in before loading purchases.');
  const response = await apiFetch('/api/purchases', token);
  if (!response.ok) throw new Error('Unable to load purchase records from the FM IMS API.');
  return await response.json() as PurchaseRecord[];
});
ipcMain.handle('purchases:vouchers:list', async () => {
  const token = readAuthToken();
  if (!token) throw new Error('Sign in before loading purchase vouchers.');
  const response = await apiFetch('/api/admin/purchases', token);
  const result = await response.json().catch(() => null) as PurchaseVoucher[] | { error?: string; message?: string } | null;
  if (!response.ok || !Array.isArray(result)) throw new Error(result && !Array.isArray(result) ? result.message ?? result.error ?? 'Unable to load purchase vouchers.' : 'Unable to load purchase vouchers.');
  return result;
});
ipcMain.handle('purchase-voucher:get', async (_event, purchaseNo: string) => fetchPurchaseVoucher(purchaseNo));
ipcMain.handle('print-purchase-voucher', async (_event, purchaseNo: string, format: 'A4' | '80MM' = 'A4') => {
  const voucher = await fetchPurchaseVoucher(purchaseNo);
  const selectedFormat = format === '80MM' ? '80MM' : 'A4';
  const pageSize = selectedFormat === 'A4' ? { width: 210000, height: 297000 } : { width: 80000, height: 260000 };
  return printHtml(buildPurchaseVoucherHtml(voucher, selectedFormat), `Purchase Voucher ${voucher.purchase_no}`, getHardwareSettings().purchasePrinter, pageSize);
});
ipcMain.handle('export-purchase-pdf', async (_event, purchaseNo: string) => {
  const voucher = await fetchPurchaseVoucher(purchaseNo);
  const saveOptions = {
    title: 'Export FM Luxe Purchase Voucher',
    defaultPath: path.join(app.getPath('documents'), `FM-LUXE-${voucher.purchase_no}.pdf`),
    filters: [{ name: 'PDF document', extensions: ['pdf'] }],
  };
  const destination = mainWindow && !mainWindow.isDestroyed()
    ? await dialog.showSaveDialog(mainWindow, saveOptions)
    : await dialog.showSaveDialog(saveOptions);
  if (destination.canceled || !destination.filePath) return { saved: false };
  const preview = new BrowserWindow({ width: 880, height: 1100, show: false, title: `Purchase Voucher ${voucher.purchase_no}`, backgroundColor: '#FAF8F5', webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  try {
    await preview.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(buildPurchaseVoucherHtml(voucher, 'A4'))}`);
    const pdf = await preview.webContents.printToPDF({ pageSize: 'A4', printBackground: true });
    await writeFile(destination.filePath, pdf);
    return { saved: true, filePath: destination.filePath };
  } finally {
    if (!preview.isDestroyed()) preview.close();
  }
});
ipcMain.handle('purchases:create', async (_event, payload: PurchaseRequest) => {
  const token = readAuthToken();
  if (!token) throw new Error('Sign in before saving a purchase.');
  const response = await apiFetch('/api/purchases', token, { method: 'POST', body: JSON.stringify(payload) });
  const result = await response.json() as { error?: string; message?: string; purchaseId?: string; itemCount?: number; totalCostPkr?: number };
  if (!response.ok) throw new Error(result.message ?? (result.error === 'INTERNAL_SERVER_ERROR'
    ? 'Purchase failed inside the API. Check the API terminal for the PostgreSQL error, then restart npm.cmd run dev:api to load the latest diagnostics.'
    : result.error ?? 'Unable to save purchase.'));
  return result;
});
ipcMain.handle('purchase-returns:list', async () => {
  const token = readAuthToken();
  if (!token) throw new Error('Sign in before loading purchase returns.');
  const response = await apiFetch('/api/purchase-returns', token);
  if (!response.ok) throw new Error('Unable to load purchase return records.');
  return await response.json() as PurchaseReturnRecord[];
});
ipcMain.handle('purchase-returns:create', async (_event, payload: PurchaseReturnRequest) => {
  const token = readAuthToken();
  if (!token) throw new Error('Sign in before saving a purchase return.');
  const response = await apiFetch('/api/purchase-returns', token, { method: 'POST', body: JSON.stringify(payload) });
  const result = await response.json() as { error?: string; message?: string; returnId?: string; totalCreditPkr?: number; itemCount?: number };
  if (!response.ok) throw new Error(result.message ?? result.error ?? 'Unable to save purchase return.');
  return result;
});
ipcMain.handle('sales-returns:list', async () => {
  const token = readAuthToken();
  if (!token) throw new Error('Sign in before loading sales returns.');
  const response = await apiFetch('/api/sales-returns', token);
  if (!response.ok) throw new Error('Unable to load sales return records.');
  return await response.json() as SalesReturnRecord[];
});
ipcMain.handle('sales-returns:candidates', async () => {
  const token = readAuthToken();
  if (!token) throw new Error('Sign in before loading returnable sales items.');
  const response = await apiFetch('/api/admin/sales-returns/candidates', token);
  const result = await response.json().catch(() => null) as Array<{ itemUid: string; pricePkr: number }> | { error?: string; message?: string } | null;
  if (!response.ok || !Array.isArray(result)) throw new Error(result && !Array.isArray(result) ? result.message ?? result.error ?? 'Unable to load returnable sale items.' : 'Unable to load returnable sale items.');
  return result;
});
ipcMain.handle('sales-returns:create', async (_event, payload: SalesReturnRequest) => {
  const token = readAuthToken();
  if (!token) throw new Error('Sign in before saving a sales return.');
  const response = await apiFetch('/api/sales-returns', token, { method: 'POST', body: JSON.stringify(payload) });
  const result = await response.json() as { error?: string; message?: string; returnId?: string; amountPkr?: number };
  if (!response.ok) throw new Error(result.message ?? result.error ?? 'Unable to save sales return.');
  return result;
});
ipcMain.handle('sales-returns:create-online', async (_event, payload: SalesReturnRequest & { orderNo: string }) => {
  const token = readAuthToken();
  if (!token) throw new Error('Sign in before saving an online sales return.');
  const response = await apiFetch('/api/admin/sales-returns/online', token, { method: 'POST', body: JSON.stringify(payload) });
  const result = await response.json().catch(() => null) as { error?: string; message?: string; returnId?: string; amountPkr?: number } | null;
  if (!response.ok) throw new Error(result?.message ?? result?.error ?? 'Unable to save online sales return.');
  return result;
});
ipcMain.handle('auth:login', async (_event, payload: { email?: unknown; password?: unknown; rememberTerminal?: unknown }) => {
  if (typeof payload?.email !== 'string' || typeof payload.password !== 'string') throw new Error('Email and password are required');
  const username = payload.email.trim().toLowerCase();
  const loginEmail = username === 'admin' ? 'admin@gmail.com' : username === 'test' ? 'test@gmail.com' : username;
  if (!app.isPackaged && process.env.FM_IMS_DEMO_AUTH === 'true') {
    if (loginEmail !== 'admin@gmail.com' || payload.password !== '12345678') {
      throw new Error('Email or password is incorrect.');
    }
    const saved: SavedAuth = { token: 'local-demo-session', email: 'admin@gmail.com', role: 'ADMIN', issuedAt: new Date().toISOString() };
    storeAuth(saved, payload.rememberTerminal === true);
    return { email: saved.email, role: saved.role, issuedAt: saved.issuedAt };
  }
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: loginEmail, password: payload.password }) });
  } catch {
    throw new Error(`FM IMS API unavailable at ${apiBaseUrl}. Configure DATABASE_URL and run npm run dev:api in a separate terminal.`);
  }
  const result = await response.json() as { token?: string; user?: { email: string; role: 'ADMIN' | 'EMPLOYEE' } };
  if (!response.ok || !result.token || !result.user) throw new Error(response.status === 401 ? 'Email or password is incorrect.' : 'Unable to sign in. Check that the FM IMS API is available.');
  const saved: SavedAuth = { token: result.token, email: result.user.email, role: result.user.role, issuedAt: new Date().toISOString() };
  storeAuth(saved, payload.rememberTerminal === true);
  return { email: saved.email, role: saved.role, issuedAt: saved.issuedAt };
});
ipcMain.handle('auth:logout', async () => {
  const token = readAuthToken();
  clearAuthToken();
  if (token) { try { await apiFetch('/api/auth/logout', token, { method: 'POST' }); } catch { /* Local sign out always succeeds. */ } }
});
ipcMain.handle('auth:session', async () => {
  const saved = readStoredAuth();
  if (!saved) return null;
  try {
    const response = await apiFetch('/api/auth/me', saved.token);
    if (!response.ok) { if (response.status === 401) clearAuthToken(); return response.status === 401 ? null : { email: saved.email, role: saved.role, issuedAt: saved.issuedAt }; }
    const result = await response.json() as { user: { email: string; role: 'ADMIN' | 'EMPLOYEE' } };
    return { email: result.user.email, role: result.user.role, issuedAt: new Date().toISOString() };
  } catch { return { email: saved.email, role: saved.role, issuedAt: saved.issuedAt }; }
});
ipcMain.handle('sale:complete', async (_event, payload: unknown) => {
  const request = CompleteSaleRequestSchema.parse(payload);
  if (!checkoutStore) throw new Error('Local checkout database is not ready');
  const receipt = checkoutStore.completeSale(request);
  const sync = await replayQueue();
  const conflict = sync.conflicts.find(item => item.id === request.client_txn_id);
  if (conflict) throw new Error(conflict.status);
  return receipt;
});
async function replayQueue() {
  if (!checkoutStore) return { synced: 0, pending: 0, conflicts: [] as Array<{ id: string; status: string; detail: string }> };
  const token = readAuthToken();
  let synced = 0;
  if (token) {
    for (const mutation of checkoutStore.pending()) {
      try {
        const response = await apiFetch('/api/sync/replay', token, { method: 'POST', body: JSON.stringify(mutation) });
        if (response.ok) { checkoutStore.acknowledge([mutation.id]); synced += 1; continue; }
        if (response.status === 409) {
          const body = await response.json() as { error?: string; message?: string };
          if (body.error === 'ALREADY_SOLD' || body.error === 'STATUS_MISMATCH') checkoutStore.markConflict(mutation.id, body.error, body.message ?? body.error);
        }
        break;
      } catch { break; }
    }
  }
  return { synced, pending: checkoutStore.pending().length, conflicts: checkoutStore.conflicts() };
}
ipcMain.handle('sync:queue', replayQueue);
