import { createRequire } from 'node:module';
import type { CompleteSaleRequest, InventoryCatalogItem, OnlineOrderSummary, OnlineOrderStatus, PurchaseRecord, PurchaseRequest, PurchaseReturnRecord, PurchaseReturnRequest, PurchaseVoucher, SaleReceiptMetadata, SalesReturnRecord, SalesReturnRequest } from '@fm-ims/shared';
interface AuthSession { email: string; role: 'ADMIN' | 'EMPLOYEE'; issuedAt: string }
const electron = createRequire(import.meta.url)('electron') as typeof import('electron');
const { contextBridge, ipcRenderer } = electron;
const api = {
  apiBaseUrl: (): Promise<string> => ipcRenderer.invoke('api:base-url'),
  focusScan: (): Promise<boolean> => ipcRenderer.invoke('scan:focus'),
  printLabels: (payload: { items: InventoryCatalogItem[]; profile: string }): Promise<{ accepted: boolean; mode: string; warning?: string }> => ipcRenderer.invoke('labels:print', payload),
  printReceipt: (payload: SaleReceiptMetadata | { kind: 'online-order'; order: OnlineOrderSummary }): Promise<{ accepted: boolean; mode: string; warning?: string }> => ipcRenderer.invoke('receipt:print', payload),
  listPrinters: (): Promise<Array<{ name: string; displayName: string; isDefault: boolean; status: number }>> => ipcRenderer.invoke('hardware:printers:list'),
  getHardwareSettings: (): Promise<{ labelPrinter: string; receiptPrinter: string; purchasePrinter: string; receiptWidthMm: 58 | 80; scanThresholdMs: number }> => ipcRenderer.invoke('hardware:settings:get'),
  saveHardwareSettings: (settings: { labelPrinter: string; receiptPrinter: string; purchasePrinter: string; receiptWidthMm: 58 | 80; scanThresholdMs: number }): Promise<{ labelPrinter: string; receiptPrinter: string; purchasePrinter: string; receiptWidthMm: 58 | 80; scanThresholdMs: number }> => ipcRenderer.invoke('hardware:settings:save', settings),
  testPrint: (kind: 'label' | 'receipt'): Promise<{ accepted: boolean; mode: string; warning?: string }> => ipcRenderer.invoke('hardware:test-print', kind),
  syncQueue: (): Promise<{ synced: number; pending: number; conflicts: Array<{ id: string; status: string; detail: string }> }> => ipcRenderer.invoke('sync:queue'),
  listInventory: (): Promise<InventoryCatalogItem[]> => ipcRenderer.invoke('inventory:list'),
  adminRequest: <T = unknown>(route: string, method = 'GET', body?: unknown): Promise<T> => ipcRenderer.invoke('admin:request', route, method, body),
  lookupInventory: (uid: string): Promise<InventoryCatalogItem> => ipcRenderer.invoke('inventory:lookup', uid),
  listOnlineOrders: (): Promise<OnlineOrderSummary[]> => ipcRenderer.invoke('online-orders:list'),
  updateOnlineOrder: (orderNo: string, update: { status?: OnlineOrderStatus; action?: 'CONFIRM_PAYMENT'; trackingNote?: string }): Promise<{ orderNo: string; status?: OnlineOrderStatus; paymentStatus?: string }> => ipcRenderer.invoke('online-orders:update', orderNo, update),
  openCustomerWhatsApp: (phone: string, message: string): Promise<{ opened: boolean }> => ipcRenderer.invoke('online-orders:whatsapp', phone, message),
  listPurchases: (): Promise<PurchaseRecord[]> => ipcRenderer.invoke('purchases:list'),
  listPurchaseVouchers: (): Promise<PurchaseVoucher[]> => ipcRenderer.invoke('purchases:vouchers:list'),
  getPurchaseVoucher: (purchaseNo: string): Promise<PurchaseVoucher> => ipcRenderer.invoke('purchase-voucher:get', purchaseNo),
  printPurchaseVoucher: (purchaseNo: string, format: 'A4' | '80MM' = 'A4'): Promise<{ accepted: boolean; mode: string; warning?: string }> => ipcRenderer.invoke('print-purchase-voucher', purchaseNo, format),
  exportPurchasePdf: (purchaseNo: string): Promise<{ saved: boolean; filePath?: string }> => ipcRenderer.invoke('export-purchase-pdf', purchaseNo),
  createPurchase: (request: PurchaseRequest): Promise<{ purchaseId: string; itemCount: number; totalCostPkr: number }> => ipcRenderer.invoke('purchases:create', request),
  listPurchaseReturns: (): Promise<PurchaseReturnRecord[]> => ipcRenderer.invoke('purchase-returns:list'),
  createPurchaseReturn: (request: PurchaseReturnRequest): Promise<{ returnId: string; itemCount: number; totalCreditPkr: number }> => ipcRenderer.invoke('purchase-returns:create', request),
  listSalesReturns: (): Promise<SalesReturnRecord[]> => ipcRenderer.invoke('sales-returns:list'),
  listSalesReturnCandidates: (): Promise<Array<{ source: 'COUNTER' | 'ONLINE'; itemUid: string; pricePkr: number; referenceNo: string; orderNo: string | null }>> => ipcRenderer.invoke('sales-returns:candidates'),
  createOnlineSalesReturn: (request: SalesReturnRequest & { orderNo: string }): Promise<{ returnId: string; amountPkr: number }> => ipcRenderer.invoke('sales-returns:create-online', request),
  createSalesReturn: (request: SalesReturnRequest): Promise<{ returnId: string; amountPkr: number }> => ipcRenderer.invoke('sales-returns:create', request),
  completeSale: (request: CompleteSaleRequest): Promise<SaleReceiptMetadata> => ipcRenderer.invoke('sale:complete', request),
  authLogin: (email: string, password: string, rememberTerminal: boolean): Promise<AuthSession> => ipcRenderer.invoke('auth:login', { email, password, rememberTerminal }),
  authLogout: (): Promise<void> => ipcRenderer.invoke('auth:logout'),
  authSession: (): Promise<AuthSession | null> => ipcRenderer.invoke('auth:session'),
  onScanFocus: (callback: () => void): (() => void) => {
    const listener = () => callback(); ipcRenderer.on('scan:focus-request', listener);
    return () => ipcRenderer.removeListener('scan:focus-request', listener);
  }
};
contextBridge.exposeInMainWorld('fmIms', api);
