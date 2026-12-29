import { createRequire } from 'node:module';
const electron = createRequire(import.meta.url)('electron');
const { contextBridge, ipcRenderer } = electron;
const api = {
    apiBaseUrl: () => ipcRenderer.invoke('api:base-url'),
    focusScan: () => ipcRenderer.invoke('scan:focus'),
    printLabels: (payload) => ipcRenderer.invoke('labels:print', payload),
    printReceipt: (payload) => ipcRenderer.invoke('receipt:print', payload),
    listPrinters: () => ipcRenderer.invoke('hardware:printers:list'),
    getHardwareSettings: () => ipcRenderer.invoke('hardware:settings:get'),
    saveHardwareSettings: (settings) => ipcRenderer.invoke('hardware:settings:save', settings),
    testPrint: (kind) => ipcRenderer.invoke('hardware:test-print', kind),
    syncQueue: () => ipcRenderer.invoke('sync:queue'),
    listInventory: () => ipcRenderer.invoke('inventory:list'),
    adminRequest: (route, method = 'GET', body) => ipcRenderer.invoke('admin:request', route, method, body),
    lookupInventory: (uid) => ipcRenderer.invoke('inventory:lookup', uid),
    listOnlineOrders: () => ipcRenderer.invoke('online-orders:list'),
    updateOnlineOrder: (orderNo, update) => ipcRenderer.invoke('online-orders:update', orderNo, update),
    openCustomerWhatsApp: (phone, message) => ipcRenderer.invoke('online-orders:whatsapp', phone, message),
    listPurchases: () => ipcRenderer.invoke('purchases:list'),
    listPurchaseVouchers: () => ipcRenderer.invoke('purchases:vouchers:list'),
    getPurchaseVoucher: (purchaseNo) => ipcRenderer.invoke('purchase-voucher:get', purchaseNo),
    printPurchaseVoucher: (purchaseNo, format = 'A4') => ipcRenderer.invoke('print-purchase-voucher', purchaseNo, format),
    exportPurchasePdf: (purchaseNo) => ipcRenderer.invoke('export-purchase-pdf', purchaseNo),
    createPurchase: (request) => ipcRenderer.invoke('purchases:create', request),
    listPurchaseReturns: () => ipcRenderer.invoke('purchase-returns:list'),
    createPurchaseReturn: (request) => ipcRenderer.invoke('purchase-returns:create', request),
    listSalesReturns: () => ipcRenderer.invoke('sales-returns:list'),
    listSalesReturnCandidates: () => ipcRenderer.invoke('sales-returns:candidates'),
    createOnlineSalesReturn: (request) => ipcRenderer.invoke('sales-returns:create-online', request),
    createSalesReturn: (request) => ipcRenderer.invoke('sales-returns:create', request),
    completeSale: (request) => ipcRenderer.invoke('sale:complete', request),
    authLogin: (email, password, rememberTerminal) => ipcRenderer.invoke('auth:login', { email, password, rememberTerminal }),
    authLogout: () => ipcRenderer.invoke('auth:logout'),
    authSession: () => ipcRenderer.invoke('auth:session'),
    onScanFocus: (callback) => {
        const listener = () => callback();
        ipcRenderer.on('scan:focus-request', listener);
        return () => ipcRenderer.removeListener('scan:focus-request', listener);
    }
};
contextBridge.exposeInMainWorld('fmIms', api);
//# sourceMappingURL=preload.js.map