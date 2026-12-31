import type { CompleteSaleRequest, InventoryCatalogItem, OnlineOrderSummary, OnlineOrderStatus, PurchaseRecord, PurchaseRequest, PurchaseReturnRecord, PurchaseReturnRequest, PurchaseVoucher, SaleReceiptMetadata, SalesReturnRecord, SalesReturnRequest } from '@fm-ims/shared';
interface AuthSession { email: string; role: 'ADMIN' | 'EMPLOYEE'; issuedAt: string }

export {};
declare global {
  interface Window {
    fmIms: {
      apiBaseUrl(): Promise<string>;
      focusScan(): Promise<boolean>;
      printLabels(payload: { items: InventoryCatalogItem[]; profile: string }): Promise<{ accepted: boolean; mode: string; warning?: string }>;
      printReceipt(payload: SaleReceiptMetadata | { kind: 'online-order'; order: OnlineOrderSummary }): Promise<{ accepted: boolean; mode: string; warning?: string }>;
      listPrinters(): Promise<Array<{ name: string; displayName: string; isDefault: boolean; status: number }>>;
      getHardwareSettings(): Promise<{ labelPrinter: string; receiptPrinter: string; purchasePrinter: string; receiptWidthMm: 58 | 80; scanThresholdMs: number }>;
      saveHardwareSettings(settings: { labelPrinter: string; receiptPrinter: string; purchasePrinter: string; receiptWidthMm: 58 | 80; scanThresholdMs: number }): Promise<{ labelPrinter: string; receiptPrinter: string; purchasePrinter: string; receiptWidthMm: 58 | 80; scanThresholdMs: number }>;
      testPrint(kind: 'label' | 'receipt'): Promise<{ accepted: boolean; mode: string; warning?: string }>;
      syncQueue(): Promise<{ synced: number; pending: number; conflicts: Array<{ id: string; status: string; detail: string }> }>;
      listInventory(): Promise<InventoryCatalogItem[]>;
      adminRequest<T = unknown>(route: string, method?: string, body?: unknown): Promise<T>;
      lookupInventory(uid: string): Promise<InventoryCatalogItem>;
      listOnlineOrders(): Promise<OnlineOrderSummary[]>;
      updateOnlineOrder(orderNo: string, update: { status?: OnlineOrderStatus; action?: 'CONFIRM_PAYMENT'; trackingNote?: string }): Promise<{ orderNo: string; status?: OnlineOrderStatus; paymentStatus?: string }>;
      openCustomerWhatsApp(phone: string, message: string): Promise<{ opened: boolean }>;
      listPurchases(): Promise<PurchaseRecord[]>;
      listPurchaseVouchers(): Promise<PurchaseVoucher[]>;
      getPurchaseVoucher(purchaseNo: string): Promise<PurchaseVoucher>;
      printPurchaseVoucher(purchaseNo: string, format?: 'A4' | '80MM'): Promise<{ accepted: boolean; mode: string; warning?: string }>;
      exportPurchasePdf(purchaseNo: string): Promise<{ saved: boolean; filePath?: string }>;
      createPurchase(request: PurchaseRequest): Promise<{ purchaseId: string; itemCount: number; totalCostPkr: number }>;
      listPurchaseReturns(): Promise<PurchaseReturnRecord[]>;
      createPurchaseReturn(request: PurchaseReturnRequest): Promise<{ returnId: string; itemCount: number; totalCreditPkr: number }>;
      listSalesReturns(): Promise<SalesReturnRecord[]>;
      listSalesReturnCandidates(): Promise<Array<{ source: 'COUNTER' | 'ONLINE'; itemUid: string; pricePkr: number; referenceNo: string; orderNo: string | null }>>;
      createOnlineSalesReturn(request: SalesReturnRequest & { orderNo: string }): Promise<{ returnId: string; amountPkr: number }>;
      createSalesReturn(request: SalesReturnRequest): Promise<{ returnId: string; amountPkr: number }>;
      completeSale(request: CompleteSaleRequest): Promise<SaleReceiptMetadata>;
      authLogin(email: string, password: string, rememberTerminal: boolean): Promise<AuthSession>;
      authLogout(): Promise<void>;
      authSession(): Promise<AuthSession | null>;
      onScanFocus(callback: () => void): () => void;
    };
  }
}
