import { useEffect, useMemo, useRef, useState } from "react";
import { CompleteSaleRequestSchema } from "@fm-ims/shared";
import { createPortal } from "react-dom";
import type { CompleteSaleRequest, InventoryCatalogItem, OnlineOrderStatus, OnlineOrderSummary } from "@fm-ims/shared";
import { authService, type AuthSession } from "./authService";
import { PurchaseReturnsPage } from "./PurchaseReturnsPage";
import { SalesReturnsPage } from "./SalesReturnsPage";
import { LabelsPage } from "./LabelsPage";
import { HardwareSettings as PrinterScannerSettings } from "./HardwareSettings";
import { PurchaseVoucherHistory } from "./PurchaseVoucherHistory";
import { ItemsModule, PurchasesModule } from "../modules/BusinessModules";
import { buildCustomerWhatsAppMessage, normalizePkWhatsAppNumber } from "./whatsapp";
import { Activity, Archive, ArrowDownToLine, ArrowLeftRight, Boxes, Check, CheckCircle2, ChevronDown, CircleHelp, ClipboardCheck, Cloud, CreditCard, FileText, Eye, EyeOff, Headphones, History, LayoutGrid, LogOut, Mail, Package, Plus, Printer, QrCode, RotateCcw, Search, Settings, ShoppingBag, ShoppingCart, SlidersHorizontal, UserRound, Wallet, X, } from "lucide-react";
type Screen = "Sale" | "Online Orders" | "Items" | "QR Label Studio" | "Purchases" | "Purchase Returns" | "Sales Return" | "Stock Ledger" | "Hardware & Settings";
const nav: {
    label: Screen;
    icon: typeof ShoppingCart;
}[] = [{ label: "Sale", icon: ShoppingCart }, { label: "Online Orders", icon: ShoppingBag }, { label: "Sales Return", icon: ArrowLeftRight }, { label: "Purchases", icon: ShoppingBag }, { label: "Purchase Returns", icon: RotateCcw }, { label: "QR Label Studio", icon: QrCode }, { label: "Items", icon: Package }, { label: "Stock Ledger", icon: ClipboardCheck }, { label: "Hardware & Settings", icon: Settings },];
type InventoryItem = InventoryCatalogItem;
const toProductRow = (item: InventoryItem): string[] => [item.itemUid, item.sku, `${item.brand} ${item.model}`.trim(), item.color, item.size, item.conditionGrade, item.status === "IN_STOCK" ? "IN STOCK" : item.status.replace("_", " "), String(item.unitCostPkr), String(item.pricePkr), item.binLocation ?? "", item.imageUrls?.[0] ?? "",];
type StockLedgerRow = {
    id: string;
    itemUid: string;
    movementType: string;
    quantityDelta: number;
    referenceId: string | null;
    createdBy: string | null;
    createdAt: string;
    payload?: Record<string, unknown> | null;
    brand?: string | null;
    model?: string | null;
};
const money = (value: string) => `${value} PKR`;
export default function App() { const [screen, setScreen] = useState<Screen>("Sale"); const [session, setSession] = useState<AuthSession | null>(null); const [authLoading, setAuthLoading] = useState(true); const [query, setQuery] = useState(""); const [toast, setToast] = useState(""); const [selected, setSelected] = useState<string[]>([]); const [inventory, setInventory] = useState<InventoryItem[]>([]); const [onlineOrders, setOnlineOrders] = useState<OnlineOrderSummary[]>([]); const [unreadOnlineOrders, setUnreadOnlineOrders] = useState(0); const announce = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 2600); }; const productRows = useMemo(() => inventory.map(toProductRow), [inventory]); const filtered = useMemo(() => productRows.filter((row) => row.join(" ").toLowerCase().includes(query.toLowerCase())), [productRows, query]); const refreshInventory = async () => { try {
    setInventory(await window.fmIms.listInventory());
}
catch {
    setInventory([]);
    announce("Could not load inventory from the API.");
} }; const signOut = async () => { await authService.logout().catch(() => undefined); setSession(null); setAuthLoading(false); setScreen("Sale"); setQuery(""); setSelected([]); }; const signIn = async (nextSession: AuthSession) => { setScreen("Sale"); setQuery(""); setSelected([]); setSession(nextSession); }; const permittedNav = session?.role === "EMPLOYEE" ? nav.filter((item) => item.label === "Sale" || item.label === "Sales Return" || item.label === "Online Orders") : nav; useEffect(() => { if (session?.role === "EMPLOYEE" && screen !== "Sale" && screen !== "Sales Return" && screen !== "Online Orders")
    setScreen("Sale"); }, [session, screen]); useEffect(() => { if (!session) {
    setInventory([]);
    return;
} let active = true; void window.fmIms.listInventory().then((items) => { if (active)
    setInventory(items); }).catch(() => { if (active)
    setInventory([]); }); return () => { active = false; }; }, [session]); useEffect(() => { if (!session) return; const inventoryPollTimer = window.setInterval(() => { void window.fmIms.listInventory().then(setInventory).catch(() => undefined); }, 30000); return () => window.clearInterval(inventoryPollTimer); }, [session]); useEffect(() => { if (!session)
    return; void window.fmIms.syncQueue().then((result) => { const conflict = result.conflicts[0]; if (conflict)
    announce(`Sync conflict ${conflict.status}: ${conflict.detail}`); }).catch(() => undefined); }, [session]); useEffect(() => { if (!session) return; const inventoryPollTimer = window.setInterval(() => { void window.fmIms.listInventory().then(setInventory).catch(() => undefined); }, 30000); return () => window.clearInterval(inventoryPollTimer); }, [session]); useEffect(() => { if (!session) {
    setOnlineOrders([]);
    setUnreadOnlineOrders(0);
    return;
} let active = true; let socket: WebSocket | undefined; let reconnectTimer = 0; let delay = 800; const loadOrders = () => { void window.fmIms.listOnlineOrders().then(rows => { if (active)
    setOnlineOrders(rows); }).catch(() => undefined); }; let apiUrl = 'http://127.0.0.1:4100'; const connect = () => { if (!active)
    return; socket = new WebSocket(`${apiUrl.replace(/^http/, 'ws')}/ws/stock`); socket.onopen = () => { delay = 800; }; socket.onmessage = event => { try {
    const message = JSON.parse(String(event.data)) as Record<string, unknown>;
    if (message.type === 'item:status_changed' || message.type === 'stock.update') {
        const uid = String(message.uid ?? message.itemUid ?? '');
        const status = message.status;
        if (uid && ['IN_STOCK', 'RESERVED', 'SOLD', 'PENDING_VERIFICATION', 'RETURNED', 'DAMAGED', 'QUARANTINED'].includes(String(status))) {
            setInventory(current => current.map(item => item.itemUid === uid ? { ...item, status: status as InventoryItem['status'] } : item));
            if (message.type === 'item:status_changed') {
                const affected = inventory.find(item => item.itemUid === uid);
                if (affected && status !== 'IN_STOCK')
                    announce(`${affected.brand} ${affected.model} is ${String(status).replaceAll('_', ' ')} online. Check the Sale cart.`);
            }
        }
    }
    if (message.type === 'order:created') {
        const orderNo = String(message.order_no ?? message.orderNo ?? 'new order');
        const city = String(message.city ?? '');
        const method = String(message.payment_method ?? message.paymentMethod ?? '');
        setUnreadOnlineOrders(count => count + 1);
        announce(`New PENDING Online Order #${orderNo}${city || method ? ` — ${city}${city && method ? ' ' : ''}${method}` : ''}`);
        loadOrders();
    }
    else if (message.type === 'order:updated') { const orderNo = String(message.order_no ?? message.orderNo ?? ''); const status = String(message.status ?? '') as OnlineOrderStatus; setOnlineOrders(current => current.map(order => order.orderNo === orderNo ? { ...order, status, trackingNote: String(message.tracking_note ?? message.trackingNote ?? order.trackingNote ?? '') || null, paymentStatus: String(message.payment_status ?? message.paymentStatus ?? order.paymentStatus), updatedAt: String(message.updated_at ?? message.updatedAt ?? order.updatedAt ?? '') } : order)); loadOrders(); }
}
catch { /* Ignore malformed socket messages. */ } }; socket.onclose = () => { if (active) {
    reconnectTimer = window.setTimeout(connect, delay);
    delay = Math.min(delay * 2, 12000);
} }; socket.onerror = () => socket?.close(); }; loadOrders(); const pollTimer = window.setInterval(loadOrders, 15000); void window.fmIms.apiBaseUrl().then(base => { if (active) { apiUrl = base.replace(/\/$/, ''); connect(); } }).catch(() => { if (active) announce('Could not connect to the configured API WebSocket.'); }); return () => { active = false; clearTimeout(reconnectTimer); clearInterval(pollTimer); socket?.close(); }; }, [session]); useEffect(() => { if (!session || screen !== 'Items') return; let threshold = 50; let buffer = ''; let lastAt = 0; let rapid = true; let active = true; void window.fmIms.getHardwareSettings().then(settings => { if (active) threshold = settings.scanThresholdMs; }).catch(() => undefined); const onKey = (event: KeyboardEvent) => { const now = performance.now(); if (event.key === 'Enter') { const candidate = buffer.replace(/[\u0002\u0003\r\n]/g, '').trim().replace(/^(?:\]Q\d|UID\s*[:#-]?\s*)/i, '').replace(/\s+/g, '').toUpperCase(); if (rapid && /^FM-LX-[A-Z0-9-]{5,}$/i.test(candidate)) { event.preventDefault(); event.stopImmediatePropagation(); setQuery(''); void window.fmIms.lookupInventory(candidate).then(item => { announce(item.status === 'IN_STOCK' ? candidate + ' ? available in stock' : candidate + ' ? ' + item.status.replaceAll('_', ' ') + ' ? blocked from sale'); if (item.status !== 'IN_STOCK') scannerAlert(); }).catch(error => announce(error instanceof Error ? error.message : 'UID scan lookup failed.')); } buffer = ''; rapid = true; lastAt = 0; return; } if (event.key.length !== 1) return; if (lastAt && now - lastAt > threshold) { buffer = ''; rapid = true; } else if (!buffer) rapid = true; buffer += event.key; lastAt = now; }; window.addEventListener('keydown', onKey, true); return () => { active = false; window.removeEventListener('keydown', onKey, true); }; }, [session, screen]); useEffect(() => { let active = true; void authService.getSession().then((value) => { if (active)
    setSession(value); }).catch(() => { if (active)
    setSession(null); }).finally(() => { if (active)
    setAuthLoading(false); }); return () => { active = false; }; }, []); if (authLoading)
    return (<main className="auth-loading">        FM IMS · Connecting to secure sign in…      </main>); if (!session)
    return <Login onLogin={signIn} onLogout={signOut}/>; return (<div className="app-shell">      <aside className="sidebar">        <div className="brand-lockup">          <div className="brand-mark">            <img src="/brand/fm-luxe-mark.png" alt=""/>          </div>          <div>            <b className="brand-name">FM Luxe</b>            <small className="brand-caption">FOOTWEAR OPERATIONS</small>          </div>        </div>        <div className="nav-label">WORKSPACE</div>        <nav aria-label="Main navigation">          {permittedNav.map(({ label, icon: Icon }) => (<button key={label} aria-label={label} onClick={() => { setScreen(label); setQuery(""); if (label === "Online Orders")
    setUnreadOnlineOrders(0); }} className={`nav-item ${screen === label ? "selected" : ""}`} aria-current={screen === label ? "page" : undefined}>              <Icon size={18}/>              <span>{label}</span>              {label === "Online Orders" && unreadOnlineOrders > 0 && <b className="nav-unread-badge">{unreadOnlineOrders > 99 ? "99+" : unreadOnlineOrders}</b>}            </button>))}        </nav>        <div className="sidebar-bottom">          <div className="sidebar-sync">            <Cloud size={14}/>            <span>Cloud Sync</span>            <b>Status unavailable</b>          </div>          <div className="profile">            <div className="profile-avatar">              {session.email.slice(0, 2).toUpperCase()}            </div>            <div className="profile-name">              <b>{session.email}</b>              <small>                {session.role === "ADMIN" ? "Administrator" : "Employee"} ·                Counter 01              </small>            </div>          </div>          <button type="button" className="sidebar-logout" onClick={signOut} aria-label="Log out" title="Log out">            <LogOut size={16}/>            <span>Logout</span>          </button>        </div>      </aside>      <main className="main-area">        <header className="topbar">          <div className="topbar-heading">            <h1>{screen === "Sale" ? "SALE" : screen}</h1>          </div>          <button type="button" className="online-orders-trigger" onClick={() => { setScreen("Online Orders"); setUnreadOnlineOrders(0); }} aria-label={unreadOnlineOrders ? `Online Orders, ${unreadOnlineOrders} unread` : "Online Orders"}>            <ShoppingBag size={15}/><span>Online Orders</span>{unreadOnlineOrders > 0 && <b>{unreadOnlineOrders > 99 ? "99+" : unreadOnlineOrders}</b>}          </button>        </header>        <div className="content">          {screen !== "Sale" && screen !== "Online Orders" && screen !== "Items" && screen !== "Purchases" && screen !== "Purchase Returns" && screen !== "Sales Return" && screen !== "QR Label Studio" && <PageIntro screen={screen}/>}          {screen === "Sale" && <Sale inventory={inventory} onAction={announce} onInventoryChanged={() => void refreshInventory()}/>}          {screen === "Online Orders" && <OnlineOrdersPage orders={onlineOrders} onAction={async (orderNo, update) => { await window.fmIms.updateOnlineOrder(orderNo, update); setOnlineOrders(await window.fmIms.listOnlineOrders()); announce(`Online order #${orderNo} updated.`); }}/>}          {screen === "Items" && <ItemsModule notify={announce} onChanged={() => void refreshInventory()}/>}          {screen === "QR Label Studio" && <LabelsPage products={inventory} onAction={announce}/>}          {screen === "Purchases" && <PurchasesModule notify={announce} onChanged={() => void refreshInventory()}/>}          {screen === "Purchase Returns" && (<PurchaseReturnsPage products={productRows} onAction={announce} onSaved={() => void refreshInventory()}/>)}          {screen === "Sales Return" && <SalesReturnsPage products={productRows} onAction={announce} onSaved={() => void refreshInventory()}/>}          {screen === "Stock Ledger" && (<div className="data-view">              <Ledger onAction={announce}/>            </div>)}          {screen === "Hardware & Settings" && <PrinterScannerSettings onAction={announce}/>}        </div>      </main>      {toast && (<div role="status" className="toast">          <CheckCircle2 size={16}/>          {toast}        </div>)}    </div>); }
function OnlineOrdersPage({ orders, onAction }: {
    orders: OnlineOrderSummary[];
    onAction: (orderNo: string, update: {
        status?: OnlineOrderStatus;
        action?: 'CONFIRM_PAYMENT';
        trackingNote?: string;
    }) => Promise<void>;
}) { const [filter, setFilter] = useState('All'); const [query, setQuery] = useState(''); const [selectedOrderNo, setSelectedOrderNo] = useState(''); const [trackingNote, setTrackingNote] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const newest = [...orders].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)); const visible = newest.filter(order => { const matchesFilter = filter === 'All' || (filter === 'Returned/Cancelled' ? ['RETURNED', 'CANCELLED'].includes(order.status) : order.status === filter); return matchesFilter && `${order.orderNo} ${order.phone}`.toLowerCase().includes(query.trim().toLowerCase()); }); const order = orders.find(item => item.orderNo === selectedOrderNo); const whatsappPhone = order ? normalizePkWhatsAppNumber(order.phone) : null; async function update(payload: {
    status?: OnlineOrderStatus;
    action?: 'CONFIRM_PAYMENT';
    trackingNote?: string;
}) { if (!order)
    return; setBusy(true); setError(''); try {
    await onAction(order.orderNo, payload);
}
catch (cause) {
    setError(cause instanceof Error ? cause.message : 'Could not update order.');
}
finally {
    setBusy(false);
} } return <section className="online-orders-page">    <div className="online-orders-toolbar"><div className="online-orders-filters">{['All', 'PENDING', 'PACKING', 'DISPATCHED', 'COMPLETED', 'Returned/Cancelled'].map(value => <button type="button" key={value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>{value === 'PENDING' ? 'Pending' : value === 'PACKING' ? 'Packing' : value === 'DISPATCHED' ? 'Dispatched' : value === 'COMPLETED' ? 'Completed' : value}</button>)}</div><label className="online-orders-search"><Search size={15}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search order # or phone"/></label></div>    <div className="online-orders-table-panel"><div className="online-orders-table-caption"><b>{visible.length} orders</b><span>Live storefront tracking</span></div><div className="table-wrap online-orders-table-wrap"><table><thead><tr>{['Order #', 'Customer', 'Phone / WhatsApp', 'City', 'Items (UID)', 'Payment', 'Total (PKR)', 'Status', 'Action'].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{visible.map(item => <tr key={item.orderNo}><td><b>{item.orderNo}</b><small className="online-order-date">{new Date(item.createdAt).toLocaleString()}</small></td><td>{item.customerName}</td><td>{item.phone}</td><td>{item.city}</td><td>{item.items.map(shoe => shoe.itemUid).join(', ')}</td><td>{item.paymentMethod === 'RAAST' ? 'Raast' : 'COD'}</td><td>PKR {item.totalPkr.toLocaleString('en-PK')}</td><td><span className={`online-order-status status-${item.status.toLowerCase()}`}>{item.status}</span></td><td><button type="button" className="online-view-button" onClick={() => { setSelectedOrderNo(item.orderNo); setTrackingNote(item.trackingNote ?? ''); setError(''); }}>View</button><button type="button" className="online-view-button" onClick={() => { setSelectedOrderNo(item.orderNo); void window.fmIms.printReceipt({ kind: 'online-order', order: item }).then(result => { if (result.warning) setError(result.warning); }).catch(cause => setError(cause instanceof Error ? cause.message : 'Could not print order slip.')); }}>Print Slip</button></td></tr>)}</tbody></table>{visible.length === 0 && <div className="empty-state">{orders.length ? 'No orders match these filters.' : 'No online orders yet. New orders will appear here live.'}</div>}</div></div>    {order && createPortal(<div className="orders-backdrop" onMouseDown={event => { if (event.target === event.currentTarget)
    setSelectedOrderNo(''); }}><aside className="online-orders-drawer" role="dialog" aria-modal="true" aria-labelledby="online-orders-title"><header><div><span>LIVE STOREFRONT</span><h2 id="online-orders-title">#{order.orderNo}</h2></div><button type="button" className="online-orders-close" onClick={() => setSelectedOrderNo('')} aria-label="Close order details"><X size={18}/></button></header><div className="online-orders-body">{error && <p className="online-order-error" role="alert">{error}</p>}<span className={`online-order-status status-${order.status.toLowerCase()}`}>{order.status}</span><h3 className="online-detail-heading">Customer & delivery</h3><dl className="online-order-details"><dt>Name</dt><dd>{order.customerName}</dd><dt>Phone / WhatsApp</dt><dd>{whatsappPhone || order.phone}</dd><dt>Email</dt><dd>{order.email || 'Not provided'}</dd><dt>City</dt><dd>{order.city}</dd><dt>Street address</dt><dd>{order.address}</dd><dt>Delivery notes</dt><dd>{order.deliveryNotes || 'None'}</dd><dt>Payment</dt><dd>{order.paymentMethod} · {order.paymentStatus}</dd><dt>Subtotal / discount</dt><dd>PKR {order.subtotalPkr.toLocaleString('en-PK')} / PKR {order.discountPkr.toLocaleString('en-PK')}</dd><dt>Total</dt><dd>PKR {order.totalPkr.toLocaleString('en-PK')}</dd></dl><h3 className="online-detail-heading">Ordered one of one pairs</h3>{order.items.map(shoe => <article className="online-detail-item" key={shoe.itemUid}><b>{shoe.brand} {shoe.model}</b><span>UID {shoe.itemUid} · EUR {shoe.size} · {shoe.conditionGrade || 'Grade unavailable'}</span><strong>PKR {shoe.pricePkr.toLocaleString('en-PK')}</strong></article>)}<label className="online-tracking-field"><span>Courier / tracking note</span><input value={trackingNote} onChange={event => setTrackingNote(event.target.value)} placeholder="Courier name or tracking ID"/></label>{order.trackingNote && <p className="online-current-tracking">Current: {order.trackingNote}</p>}<div className="online-order-actions"><button type="button" disabled={!whatsappPhone} title={!whatsappPhone ? 'A valid PK mobile number is required.' : 'Open WhatsApp with the current order status and UIDs.'} onClick={() => { if (!whatsappPhone) return; void window.fmIms.openCustomerWhatsApp(whatsappPhone, buildCustomerWhatsAppMessage(order)).catch(cause => setError(cause instanceof Error ? cause.message : 'Could not open WhatsApp.')); }}>WhatsApp Customer</button>{order.paymentMethod === 'RAAST' && order.paymentStatus !== 'PAID' && <button type="button" disabled={busy} onClick={() => void update({ action: 'CONFIRM_PAYMENT' })}>Confirm Raast Payment</button>}{order.status === 'PENDING' && (order.paymentMethod === 'COD' || order.paymentStatus === 'PAID') && <button type="button" disabled={busy} onClick={() => void update({ status: 'PACKING' })}>Confirm &amp; Mark Packing</button>}{order.status === 'PACKING' && <button type="button" disabled={busy} onClick={() => void update({ status: 'DISPATCHED', trackingNote })}>Mark Dispatched</button>}{order.status === 'DISPATCHED' && <button type="button" disabled={busy} onClick={() => void update({ status: 'COMPLETED', trackingNote })}>Mark Completed</button>}{['PENDING', 'PACKING', 'DISPATCHED'].includes(order.status) && <button type="button" className="danger" disabled={busy} onClick={() => window.confirm(`Cancel order ${order.orderNo}? Its pairs will return to stock.`) && void update({ status: 'CANCELLED', trackingNote })}>Cancel / Restock UID</button>}{['DISPATCHED', 'COMPLETED'].includes(order.status) && <button type="button" className="danger" disabled={busy} onClick={() => window.confirm(`Record a return for ${order.orderNo}? Its pairs will return to stock.`) && void update({ status: 'RETURNED', trackingNote })}>Return / Restock UID</button>}</div></div></aside></div>, document.body)}  </section>; }
function OnlineOrdersDrawer({ orders, onClose, onAction }: {
    orders: OnlineOrderSummary[];
    onClose: () => void;
    onAction: (orderNo: string, update: {
        status?: OnlineOrderStatus;
        action?: 'CONFIRM_PAYMENT';
        trackingNote?: string;
    }) => Promise<void>;
}) { const [trackingNote, setTrackingNote] = useState(''); const [busyOrder, setBusyOrder] = useState(''); const [error, setError] = useState(''); async function update(orderNo: string, payload: {
    status?: OnlineOrderStatus;
    action?: 'CONFIRM_PAYMENT';
    trackingNote?: string;
}) { setBusyOrder(orderNo); setError(''); try {
    await onAction(orderNo, payload);
}
catch (cause) {
    setError(cause instanceof Error ? cause.message : 'Could not update order.');
}
finally {
    setBusyOrder('');
} } const newest = [...orders].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)); return <div className="orders-backdrop" onMouseDown={event => { if (event.target === event.currentTarget)
    onClose(); }}>    <aside className="online-orders-drawer" role="dialog" aria-modal="true" aria-labelledby="online-orders-title">      <header><div><span>LIVE STOREFRONT</span><h2 id="online-orders-title">Online Orders</h2></div><button type="button" className="online-orders-close" onClick={onClose} aria-label="Close online orders"><X size={18}/></button></header>      <div className="online-orders-body">        {error && <p className="online-order-error" role="alert">{error}</p>}        {newest.length === 0 ? <div className="online-orders-empty"><ShoppingBag size={22}/><b>No online orders yet</b><span>New storefront orders will appear here live.</span></div> : newest.map(order => { const terminal = order.status === 'CANCELLED' || order.status === 'RETURNED' || order.status === 'COMPLETED'; return <article className="online-order-card" key={order.orderNo}>            <div className="online-order-heading"><div><b>#{order.orderNo}</b><small>{new Date(order.createdAt).toLocaleString()}</small></div><span className={`online-order-status status-${order.status.toLowerCase()}`}>{order.status}</span></div>            <div className="online-order-customer"><b>{order.customerName}</b><span>{order.city} · {order.paymentMethod}</span><strong>PKR {order.totalPkr.toLocaleString('en-PK')}</strong></div>            <div className="online-order-items">{order.items.map(item => <span key={item.itemUid}>{item.brand} {item.model} · EUR {item.size}</span>)}</div>            {order.paymentMethod === 'RAAST' && <p className={`online-payment-state ${order.paymentStatus === 'PAID' ? 'paid' : ''}`}>Bank transfer: {order.paymentStatus === 'PAID' ? 'confirmed' : 'awaiting verification'}</p>}            {!terminal && <div className="online-order-actions">              {order.paymentMethod === 'RAAST' && order.paymentStatus !== 'PAID' && <button type="button" disabled={busyOrder === order.orderNo} onClick={() => void update(order.orderNo, { action: 'CONFIRM_PAYMENT' })}>Confirm Payment</button>}              {order.status === 'PENDING' && (order.paymentMethod === 'COD' || order.paymentStatus === 'PAID') && <button type="button" disabled={busyOrder === order.orderNo} onClick={() => void update(order.orderNo, { status: 'PACKING' })}>Confirm &amp; Mark Packing</button>}              {order.status === 'PACKING' && <><input aria-label="Courier or rider note" value={trackingNote} onChange={event => setTrackingNote(event.target.value)} placeholder="Courier / rider note"/><button type="button" disabled={busyOrder === order.orderNo} onClick={() => void update(order.orderNo, { status: 'DISPATCHED', trackingNote })}>Mark Dispatched</button></>}              {order.status === 'DISPATCHED' && <button type="button" disabled={busyOrder === order.orderNo} onClick={() => void update(order.orderNo, { status: 'COMPLETED' })}>Mark Completed</button>}              {['PENDING', 'PACKING', 'DISPATCHED'].includes(order.status) && <button type="button" className="danger" disabled={busyOrder === order.orderNo} onClick={() => window.confirm(`Cancel order ${order.orderNo}? Its pairs will return to stock.`) && void update(order.orderNo, { status: 'CANCELLED' })}>Cancel / Restock UID</button>}              {['DISPATCHED', 'COMPLETED'].includes(order.status) && <button type="button" className="danger" disabled={busyOrder === order.orderNo} onClick={() => window.confirm(`Record a return for ${order.orderNo}? Its pairs will return to stock.`) && void update(order.orderNo, { status: 'RETURNED' })}>Return / Restock UID</button>}            </div>}            {terminal && <div className="online-order-closed">Order {order.status.toLowerCase()}{order.paymentStatus === 'PAID' ? ' · payment settled' : ''}</div>}          </article>; })}      </div>    </aside>  </div>; }
function Login({ onLogin, onLogout, }: {
    onLogin: (session: AuthSession) => void | Promise<void>;
    onLogout: () => void;
}) { const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [remember, setRemember] = useState(false); const [showPassword, setShowPassword] = useState(false); const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const submit = async (event: React.FormEvent<HTMLFormElement>) => { event.preventDefault(); setError(""); setBusy(true); try {
    await onLogin(await authService.login(email, password, remember));
}
catch (reason) {
    setError(reason instanceof Error ? reason.message : "Sign in failed. Please try again.");
}
finally {
    setBusy(false);
} }; return (<main className="login-view">      <button type="button" className="login-logout" onClick={onLogout}>        <LogOut size={14}/>        Logout      </button>      <section className="login-card" aria-label="FM IMS sign in">        <header className="login-brand">          <img src="/brand/fm-luxe-mark.png" alt="FM Luxe sole and monogram"/>          <div>            <h1>FM IMS</h1>            <p>FOOTWEAR OPERATIONS</p>          </div>        </header>        <div className="login-welcome">          <span>COUNTER ACCESS</span>          <h2>Welcome back</h2>          <p>Sign in to continue to your workspace.</p>        </div>        <form onSubmit={(event) => void submit(event)}>          <label className="login-field">            <span>Username or email</span>            <div>              <Mail size={16}/>              <input type="text" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="admin or name@example.com" required/>            </div>          </label>          <label className="login-field">            <span>Password</span>            <div>              <input type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" required/>              <button type="button" className="password-toggle" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>                {showPassword ? <EyeOff size={16}/> : <Eye size={16}/>}              </button>            </div>          </label>          <label className="remember-terminal">            <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)}/>            <span>Remember this counter terminal</span>          </label>          {error && (<p className="login-error" role="alert">              {error}            </p>)}          <button className="login-submit" type="submit" disabled={busy}>            {busy ? ("SIGNING IN…") : (<>                SIGN IN <kbd>ENTER</kbd>              </>)}          </button>        </form>        <footer className="login-footer">          <span>FM LUXE</span>          <i />          SECURE COUNTER SIGN IN        </footer>      </section>    </main>); }
function PageIntro({ screen }: {
    screen: Screen;
}) { const descriptions: Partial<Record<Screen, string>> = { Sale: "Scan a serialized footwear label to add an item to the sale.", "Online Orders": "Review customer details, update delivery status, and manage live storefront orders.", Items: "Manage unique footwear items, condition grades, serials, and bin locations.", "QR Label Studio": "Generate and print serialized QR labels for shoeboxes and hangtags.", Purchases: "Log supplier lots, allocate landed costs, and receive footwear into stock.", "Purchase Returns": "Process supplier claims for defective or mismatched footwear.", "Sales Return": "Inspect returned items and record the customer resolution.", }; return (<div className="page-intro">      <div>        <h1>{screen.toUpperCase()}</h1>        {descriptions[screen] && <p>{descriptions[screen]}</p>}      </div>         </div>); }
function Metric({ title, value, note, }: {
    title: string;
    value: string;
    note: string;
}) { return (<article className="metric-card">      <span>{title}</span>      <strong>{value}</strong>      <small>{note}</small>    </article>); }
function Button({ children, primary = false, onClick, disabled = false, }: {
    children: React.ReactNode;
    primary?: boolean;
    onClick?: () => void;
    disabled?: boolean;
}) { return (<button className={`button ${primary ? "primary" : "secondary"}`} disabled={disabled} onClick={onClick}>      {children}    </button>); }
function Card({ title, children, className = "", }: {
    title: string;
    children: React.ReactNode;
    className?: string;
}) { return (<section className={`panel ${className}`}>      <div className="panel-heading">        <h2>{title}</h2>      </div>      {children}    </section>); }
function Catalog({ query, setQuery, rows, selected, setSelected, onAction, }: {
    query: string;
    setQuery: (value: string) => void;
    rows: string[][];
    selected: string[];
    setSelected: (value: string[]) => void;
    onAction: (message: string) => void;
}) { const toggle = (id: string) => setSelected(selected.includes(id) ? selected.filter((value) => value !== id) : [...selected, id]); return (<>      <div className="metric-grid">        <Metric title="CATALOG ITEMS" value={`${rows.length} items`} note="Loaded from PostgreSQL"/>        <Metric title="IN STOCK" value={`${rows.filter((row) => row[6] === "IN STOCK").length} items`} note="Available to sell"/>        <Metric title="SOLD" value={`${rows.filter((row) => row[6] === "SOLD").length} items`} note="Recorded in inventory"/>      </div>      <div className="toolbar">        <label className="search-box">          <Search size={17}/>          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search UID, SKU, brand, model, bin…"/>        </label>        <Button disabled={selected.length === 0} onClick={() => void printUids(selected, onAction)}>          <Printer size={15}/> Print selected QR ({selected.length})        </Button>      </div>      <div className="table-panel">        <div className="table-caption">          Showing {rows.length} inventory items        </div>        <div className="table-wrap">          <table>            <thead>              <tr>                <th>                  <input type="checkbox" aria-label="Select visible items" checked={rows.length > 0 && rows.every((row) => selected.includes(row[0]))} onChange={(event) => setSelected(event.target.checked ? rows.map((row) => row[0]) : [])}/>                </th>                {["ITEM UID", "SKU / LOT", "BRAND & MODEL", "EU SIZE", "CONDITION GRADE", "STATUS", "COST (PKR)", "PRICE (PKR)", "BIN", "ACTIONS",].map((title) => (<th key={title}>{title}</th>))}              </tr>            </thead>            <tbody>              {rows.map((row) => (<tr key={row[0]}>                  <td>                    <input type="checkbox" checked={selected.includes(row[0])} aria-label={`Select ${row[0]}`} onChange={() => toggle(row[0])}/>                  </td>                  {[row[0], row[1], row[2], row[4], row[5], row[6], row[7], row[8], row[9],].map((cell, index) => (<td key={`${row[0]}-${index}`}>                      {index === 2 ? (<>{row[10] && <img className="catalog-thumb" src={row[10].replace(/^\//, "")} alt=""/>}                          <b>{cell}</b>                          <small className="subcell">{row[3]}</small>                        </>) : index === 4 ? (<span className="grade">{cell}</span>) : index === 5 ? (<Status value={cell}/>) : (cell)}                    </td>))}                  <td className="row-actions">                    <Button onClick={() => void printUids([row[0]], onAction)}>                      <Printer size={14}/> Print QR                    </Button>                    <button className="icon-button" aria-label={`Edit ${row[0]}`} onClick={() => onAction(`Editing ${row[0]}`)}>                      <SlidersHorizontal size={15}/>                    </button>                  </td>                </tr>))}            </tbody>          </table>          {rows.length === 0 && (<div className="empty-state">              No items match …“{query}”. Clear the search or check the              spelling.            </div>)}        </div>        <TableFooter count={rows.length} total={String(rows.length)}/>      </div>    </>); }
function Status({ value }: {
    value: string;
}) { return (<span className={`status ${value === "IN STOCK" || value === "CONNECTED" || value === "READY" ? "success" : value === "SOLD" ? "neutral" : "warning"}`}>      <i />      {value}    </span>); }
function TableFooter({ count, total }: {
    count: number;
    total: string;
}) { return <div className="table-footer"><span>{count} of {total} items</span></div>; }
function ScanBar() { return (<label className="scan-bar">      <QrCode size={23}/>      <input placeholder="Scan item QR / barcode… [F2 for manual lookup]"/>      <Status value="SCANNER READY (USB HID)"/>    </label>); }
type SaleItem = {
    itemUid: string;
    sku: string;
    name: string;
    color: string;
    size: string;
    unitPricePkr: number;
    quantity: number;
    availableQuantity: number;
};
const pendingSaleKey = "fm-ims.sale.pending.v1";
const lastCompletedSaleKey = "fm-ims.sale.last-completed.v1";
type LastCompletedSale = {
    receiptNumber: string;
    totalPkr: number;
    paymentMethod: "CASH" | "CREDIT";
    completedAt: string;
};
function readLastCompletedSale(): LastCompletedSale | null { try {
    const value = JSON.parse(window.localStorage.getItem(lastCompletedSaleKey) ?? "null") as Partial<LastCompletedSale> | null;
    return value && typeof value.receiptNumber === "string" && typeof value.totalPkr === "number" && (value.paymentMethod === "CASH" || value.paymentMethod === "CREDIT") && typeof value.completedAt === "string" ? value as LastCompletedSale : null;
}
catch {
    return null;
} }
function readPendingSale(): CompleteSaleRequest | null { try {
    const stored = window.localStorage.getItem(pendingSaleKey);
    if (!stored)
        return null;
    const parsed = CompleteSaleRequestSchema.safeParse(JSON.parse(stored));
    return parsed.success ? parsed.data : null;
}
catch {
    return null;
} }
const saleProduct = (item: InventoryItem): SaleItem => ({ itemUid: item.itemUid, sku: item.sku, name: `${item.brand} ${item.model}`.trim(), color: item.color, size: item.size, unitPricePkr: item.pricePkr, quantity: 1, availableQuantity: item.availableQuantity, });
const pkr = (amount: number) => `PKR ${amount.toLocaleString("en-PK")}`;
async function printUids(uids: string[], onAction: (message: string) => void) { if (!uids.length) return; try { const items = await Promise.all(uids.map(uid => window.fmIms.lookupInventory(uid))); const result = await window.fmIms.printLabels({ items, profile: '50 x 30 mm' }); onAction(result.warning ?? (result.mode === 'silent' ? `${items.length} QR label${items.length === 1 ? '' : 's'} printed.` : 'Label preview opened. Choose a printer or Save as PDF.')); } catch (error) { onAction(error instanceof Error ? error.message : 'Unable to print QR labels.'); } }
function scannerAlert() { try { const AudioContextType = window.AudioContext; const context = new AudioContextType(); const oscillator = context.createOscillator(); const gain = context.createGain(); oscillator.frequency.value = 760; gain.gain.value = 0.08; oscillator.connect(gain); gain.connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime + 0.14); oscillator.onended = () => void context.close(); } catch { /* Audio is optional on restricted devices. */ } }
const shoeThumb = (color: string) => { const backgrounds: Record<string, string> = { "Cream Black": "#e8dfd1", Grey: "#e7e6e2", "Nimbus Cloud": "#e2e5e7", "Infrared OG": "#eadfd9", "Mindful Vanilla": "#e9e4d8", }; const background = backgrounds[color] ?? "#e8dfd1"; const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 64"><rect width="80" height="64" rx="8" fill="${background}"/><path d="M12 40c7-2 12-12 17-21l8 3 9 12 17 5c5 2 8 4 8 8 0 3-3 5-8 5H20c-8 0-12-3-12-7 0-2 1-4 4-5Z" fill="#292723"/><path d="m29 28 8 5m-3-9 8 9m-1-4 6 6M17 47h52" fill="none" stroke="#faf8f5" stroke-width="2" stroke-linecap="round"/><path d="M20 52c9 2 30 2 47 0" fill="none" stroke="#7e7468" stroke-width="2"/></svg>`; return `data:image/svg+xml,${encodeURIComponent(svg)}`; };
function Sale({ inventory, onAction, onInventoryChanged }: {
    inventory: InventoryItem[];
    onAction: (message: string) => void;
    onInventoryChanged: () => void;
}) { const pendingSale = useRef<CompleteSaleRequest | null>(readPendingSale()); const [cart, setCart] = useState<SaleItem[]>(() => pendingSale.current?.items.map((item) => { const row = inventory.find((product) => product.itemUid === item.itemUid); return { ...item, sku: row?.sku ?? "", color: row?.color ?? "", availableQuantity: Math.max(row?.availableQuantity ?? 0, item.quantity) }; }) ?? []); const [scanValue, setScanValue] = useState(""); const [discountInput, setDiscountInput] = useState(() => String(pendingSale.current?.discountPercent ?? 0)); const [customerName, setCustomerName] = useState(() => pendingSale.current?.customerName ?? ""); const [customerPhone, setCustomerPhone] = useState(() => pendingSale.current?.customerPhone ?? ""); const [couponInput, setCouponInput] = useState(() => pendingSale.current?.couponCode ?? ""); const [couponCode, setCouponCode] = useState(() => pendingSale.current?.couponCode ?? ""); const [paymentMethod, setPaymentMethod] = useState<"CASH" | "CREDIT">(() => pendingSale.current?.paymentMethod ?? "CASH"); const [manualLookup, setManualLookup] = useState(false); const [submitting, setSubmitting] = useState(false); const [retryPending, setRetryPending] = useState(() => pendingSale.current !== null); const [paymentOpen, setPaymentOpen] = useState(false); const [cashReceivedInput, setCashReceivedInput] = useState(() => String(pendingSale.current?.cashReceivedPkr ?? "")); const [lastCompletedSale, setLastCompletedSale] = useState<LastCompletedSale | null>(readLastCompletedSale); const scanRef = useRef<HTMLInputElement>(null); const scanLocks = useRef(new Set<string>()); const cashInputRef = useRef<HTMLInputElement>(null); const quantityInputs = useRef<Record<string, HTMLInputElement | null>>({}); useEffect(() => { if (inventory.length === 0)
    return; setCart((current) => current.map((line) => { const item = inventory.find((candidate) => candidate.itemUid === line.itemUid); return item ? { ...line, sku: item.sku, color: item.color, availableQuantity: Math.max(item.availableQuantity, line.quantity) } : line; })); }, [inventory]); const subtotal = cart.reduce((sum, item) => sum + item.unitPricePkr * item.quantity, 0); const remotelyUnavailable = cart.filter((line) => { const live = inventory.find((item) => item.itemUid === line.itemUid); return live && live.status !== "IN_STOCK"; }); const discountPercent = Math.min(100, Math.max(0, Number(discountInput) || 0)); const discountPkr = Math.round((subtotal * discountPercent) / 100); const total = subtotal - discountPkr; const cashReceivedPkr = Math.max(0, Math.floor(Number(cashReceivedInput) || 0)); const changeDuePkr = Math.max(0, cashReceivedPkr - total); const cashValid = paymentMethod !== "CASH" || cashReceivedPkr >= total; const applyCoupon = () => { const code = couponInput.trim().toUpperCase(); const percent = code === "LUXE5" ? 5 : code === "FM10" ? 10 : 0; if (!percent) {
    onAction("Coupon not recognized. Try LUXE5 or FM10.");
    return;
} setCouponCode(code); setCouponInput(code); setDiscountInput(String(percent)); onAction(`${code} applied · ${percent}% discount`); }; useEffect(() => { scanRef.current?.focus(); const stopScanFocus = window.fmIms?.onScanFocus(() => scanRef.current?.focus()); const shortcuts = (event: KeyboardEvent) => { if (event.key === "F2") {
    event.preventDefault();
    setManualLookup(true);
    scanRef.current?.focus();
} if (event.key === "F12" || (event.key === "Enter" && (event.ctrlKey || event.metaKey))) {
    if (cart.length === 0 || submitting)
        return;
    event.preventDefault();
    event.stopPropagation();
    setCashReceivedInput(paymentMethod === "CASH" ? String(pendingSale.current?.cashReceivedPkr ?? "") : "0");
    setPaymentOpen(true);
} }; window.addEventListener("keydown", shortcuts, true); return () => { stopScanFocus?.(); window.removeEventListener("keydown", shortcuts, true); }; }, [cart.length, retryPending, submitting, paymentMethod, total]); useEffect(() => { if (!paymentOpen)
    return; if (paymentMethod === "CASH")
    cashInputRef.current?.focus(); const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape")
    setPaymentOpen(false); }; window.addEventListener("keydown", closeOnEscape); return () => window.removeEventListener("keydown", closeOnEscape); }, [paymentOpen, paymentMethod]); const addScannedItem = async (raw: string) => { const clean = raw.replace(/[\u0002\u0003\r\n]/g, '').trim().replace(/^(?:\]Q\d|UID\s*[:#-]?\s*)/i, '').replace(/\s+/g, ''); if (!clean) return; let lookup = clean; try { const payload: unknown = JSON.parse(clean); if (payload && typeof payload === 'object') { const record = payload as Record<string, unknown>; lookup = String(record.item_uid ?? record.itemUid ?? record.uid ?? record.sku ?? clean).trim(); } } catch { /* Plain scanner UID. */ } const scanKey = lookup.toLowerCase(); if (scanLocks.current.has(scanKey)) { scannerAlert(); onAction(lookup + ' is already being checked.'); setScanValue(''); return; } scanLocks.current.add(scanKey); let match: InventoryItem | null = null; try { match = await window.fmIms.lookupInventory(lookup); } catch { match = inventory.find(item => item.itemUid.toLowerCase() === lookup.toLowerCase() || item.sku.toLowerCase() === lookup.toLowerCase()) ?? null; } finally { scanLocks.current.delete(scanKey); } if (!match || match.status !== 'IN_STOCK' || match.availableQuantity < 1) { scannerAlert(); const reason = match?.status === 'RESERVED' ? 'reserved by an active online hold' : match?.status === 'SOLD' ? 'already sold' : match ? 'status is ' + match.status.replaceAll('_', ' ') : 'UID ' + lookup + ' was not found'; onAction('Cannot add ' + lookup + ': ' + reason + '.'); setScanValue(''); scanRef.current?.focus(); return; } const alreadyInCart = cart.some(item => item.itemUid === match!.itemUid); if (alreadyInCart) { scannerAlert(); onAction(match.itemUid + ' is already in this one-of-one sale cart.'); setScanValue(''); scanRef.current?.focus(); return; } setCart(current => [...current, saleProduct(match!)]); setScanValue(''); setManualLookup(false); scanRef.current?.focus(); }; async function completeSale() { if (submitting)
    return; if (cart.length === 0) {
    onAction("Scan at least one item before completing the sale");
    scanRef.current?.focus();
    return;
} if (remotelyUnavailable.length) {
    onAction(`Online order reserved ${remotelyUnavailable.map(item => item.itemUid).join(", ")}. Remove the unavailable pair before continuing.`);
    return;
} if (!cashValid)
    return; const request: CompleteSaleRequest = pendingSale.current ?? { client_txn_id: crypto.randomUUID(), items: cart.map(({ itemUid, name, size, unitPricePkr, quantity }) => ({ itemUid, name, size, unitPricePkr, quantity, })), discountPercent, ...(customerName.trim() ? { customerName: customerName.trim() } : {}), ...(customerPhone.trim() ? { customerPhone: customerPhone.trim() } : {}), ...(couponCode ? { couponCode } : {}), paymentMethod, cashReceivedPkr: paymentMethod === "CASH" ? cashReceivedPkr : 0, changeDuePkr: paymentMethod === "CASH" ? changeDuePkr : 0, }; pendingSale.current = request; window.localStorage.setItem(pendingSaleKey, JSON.stringify(request)); setRetryPending(true); setSubmitting(true); try {
    const receipt = await window.fmIms.completeSale(request);
    const completed = { receiptNumber: receipt.receiptNumber, totalPkr: receipt.totalPkr, paymentMethod: receipt.paymentMethod, completedAt: receipt.createdAt } satisfies LastCompletedSale;
    setLastCompletedSale(completed);
    window.localStorage.setItem(lastCompletedSaleKey, JSON.stringify(completed));
    try {
        await window.fmIms.printReceipt(receipt);
    }
    catch {
        onAction("Sale saved; receipt could not be sent to the printer.");
    }
    pendingSale.current = null;
    window.localStorage.removeItem(pendingSaleKey);
    setRetryPending(false);
    setCart([]);
    setDiscountInput("0");
    setCustomerName("");
    setCustomerPhone("");
    setCouponInput("");
    setCouponCode("");
    setPaymentMethod("CASH");
    setCashReceivedInput("");
    setPaymentOpen(false);
    onInventoryChanged();
    onAction(receipt.paymentMethod === "CREDIT" ? `Sale saved · ${receipt.receiptNumber} · ${pkr(receipt.balanceDuePkr)} balance due` : `Sale saved · ${receipt.receiptNumber} · ${pkr(receipt.totalPkr)} paid`);
    scanRef.current?.focus();
}
catch (error) {
    const message = error instanceof Error ? error.message : "Sale could not be saved.";
    onAction(message === "ALREADY_SOLD" || message === "STATUS_MISMATCH" ? `Sale is queued locally · sync conflict: ${message}` : `Sale not saved: ${message}`);
}
finally {
    setSubmitting(false);
} } return (<section className="sale-shell w-full max-w-none h-full overflow-hidden flex flex-col" aria-label="Sale checkout">      {remotelyUnavailable.length > 0 && <div className="sale-remote-warning" role="alert"><strong>Online reservation conflict</strong><span>{remotelyUnavailable.map(item => item.name).join(", ")} is no longer available for a walk-in sale. Remove it from this cart.</span></div>}      <div className={`sale-scan ${manualLookup ? "manual" : ""}`}>        <QrCode size={22}/>        <input ref={scanRef} disabled={retryPending} value={scanValue} onChange={(event) => setScanValue(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") {
    event.preventDefault();
    void addScannedItem(scanValue);
} }} placeholder={manualLookup ? "Enter item UID or SKU and press Enter" : "Scan item QR / barcode · F2 for manual lookup"} aria-label="Scan item QR or enter item UID"/>        <button type="button" className="manual-button" disabled={retryPending} onClick={() => { setManualLookup(true); scanRef.current?.focus(); }}>          F2 Manual lookup        </button>      </div>      <section className="sale-card">        <div className="sale-card-heading">          <h2>Sale Items</h2>          {lastCompletedSale && (<span className="sale-completed-marker" title={`Completed ${new Date(lastCompletedSale.completedAt).toLocaleString()}`}>              <CheckCircle2 size={13}/> Last sale: {lastCompletedSale.receiptNumber} · {pkr(lastCompletedSale.totalPkr)}            </span>)}          <span>            {cart.length} {cart.length === 1 ? "pair" : "pairs"}          </span>        </div>        <div className="sale-table-wrap">          <table className="sale-table">            <thead>              <tr>                <th>SR.</th>                <th>IMAGE</th>                <th>ITEM NAME</th>                <th>QTY</th>                <th>PRICE (PKR)</th>                <th>LINE TOTAL</th>              </tr>            </thead>            <tbody>              {cart.map((item) => (<tr key={item.itemUid}>                  <td className="sale-serial">{item.sku || item.itemUid}</td>                  <td>                    <img className="sale-thumb" src={shoeThumb(item.color)} alt={`${item.name} shoe thumbnail`}/>                  </td>                  <td className="sale-name-cell">                    <b>                      {item.name} · {item.color} · Size {item.size}                    </b>                    <span className="sale-description">{item.itemUid}</span>                  </td>                  <td className="sale-quantity">                    <input ref={(element) => { quantityInputs.current[item.itemUid] = element; }} aria-label={`Quantity for ${item.name}`} type="number" min={1} max={Math.min(99, item.availableQuantity)} value={item.quantity} disabled={retryPending || submitting} onChange={(event) => { const quantity = Math.max(1, Math.min(item.availableQuantity, 99, Math.floor(Number(event.target.value) || 1))); setCart((current) => current.map((line) => line.itemUid === item.itemUid ? { ...line, quantity } : line)); }}/>                  </td>                  <td className="sale-price">{pkr(item.unitPricePkr)}</td>                  <td className="sale-line-total">{pkr(item.unitPricePkr * item.quantity)}</td>                </tr>))}            </tbody>          </table>          {cart.length === 0 && (<div className="sale-empty">              <QrCode size={24}/>              <span>Scan an item to start a sale</span>            </div>)}        </div>        <div className="sale-checkout-footer">          <div className="sale-checkout-left">            <div className="sale-subtotal">              <span>Subtotal</span>              <strong>{pkr(subtotal)}</strong>            </div>            <div className="sale-customer-grid">              <label className="sale-form-field">                <span>Customer Name</span>                <input value={customerName} disabled={retryPending} onChange={(event) => setCustomerName(event.target.value)} placeholder="Customer name"/>              </label>              <label className="sale-form-field">                <span>Customer Phone</span>                <input value={customerPhone} disabled={retryPending} onChange={(event) => setCustomerPhone(event.target.value)} placeholder="Phone number"/>              </label>            </div>            <div className="sale-adjustment-grid">              <div className="sale-coupon">                <label htmlFor="coupon-code">Coupon Code</label>                <div>                  <input id="coupon-code" value={couponInput} disabled={retryPending} onChange={(event) => setCouponInput(event.target.value)} placeholder="Enter code"/>                  <button type="button" disabled={retryPending || !couponInput.trim()} onClick={applyCoupon}>                    Apply                  </button>                </div>                {couponCode && <small>{couponCode} applied</small>}              </div>              <label className="sale-discount-strip">                <span>Discount (%)</span>                <div className="sale-discount-control">                  <input type="number" min="0" max="100" step="0.1" value={discountInput} disabled={retryPending} onChange={(event) => setDiscountInput(event.target.value)} aria-label="Discount percent"/>                  <span className="sale-discount-deduction">PKR {pkr(discountPkr)}</span>                </div>              </label>            </div>          </div>          <div className="sale-total-action">            <fieldset className="sale-payments" disabled={retryPending}>              <legend>Payment method</legend>              <label className={paymentMethod === "CASH" ? "selected" : ""}>                <input type="radio" name="payment" value="CASH" checked={paymentMethod === "CASH"} onChange={() => setPaymentMethod("CASH")}/>                <Wallet size={14}/>                <span><b>CASH</b><small>Pay now</small></span>                {paymentMethod === "CASH" && <Check size={13}/>}              </label>              <label className={paymentMethod === "CREDIT" ? "selected" : ""}>                <input type="radio" name="payment" value="CREDIT" checked={paymentMethod === "CREDIT"} onChange={() => setPaymentMethod("CREDIT")}/>                <CreditCard size={14}/>                <span><b>CREDIT</b><small>Pay later</small></span>                {paymentMethod === "CREDIT" && <Check size={13}/>}              </label>            </fieldset>            <div className="total-cost">              <span>                <small>SALE TOTAL</small>TOTAL COST              </span>              <strong>{pkr(total)}</strong>            </div><button type="button" className="sale-checkout-open" disabled={cart.length === 0 || submitting} onClick={() => { setCashReceivedInput(paymentMethod === "CASH" ? String(pendingSale.current?.cashReceivedPkr ?? "") : "0"); setPaymentOpen(true); }}>{retryPending ? "Retry saved sale" : "Take payment"} <kbd>F12</kbd></button>{retryPending && <button type="button" className="sale-clear-pending" disabled={submitting} onClick={() => { pendingSale.current = null; window.localStorage.removeItem(pendingSaleKey); setRetryPending(false); setCart([]); setDiscountInput("0"); setCustomerName(""); setCustomerPhone(""); setCouponInput(""); setCouponCode(""); setPaymentMethod("CASH"); setCashReceivedInput(""); setPaymentOpen(false); setScanValue(""); onAction("Failed sale cleared. Scan the item again."); scanRef.current?.focus(); }}>Clear failed sale and start again</button>}          </div>        </div>      </section>      {paymentOpen && (<div className="payment-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget)
    setPaymentOpen(false); }}>          <section className="payment-modal" role="dialog" aria-modal="true" aria-labelledby="payment-title" onKeyDown={(event) => { if (event.key === "Enter" && cashValid && !submitting) {
    event.preventDefault();
    void completeSale();
} }}>            <header className="payment-modal-heading">              <div><h2 id="payment-title">Payment receipt</h2></div>              <button type="button" aria-label="Cancel payment" onClick={() => setPaymentOpen(false)}><X size={18}/></button>            </header>            <div className="payment-total"><span>Sale Total (PKR)</span><strong>{pkr(total)}</strong></div>            {paymentMethod === "CASH" ? (<label className="cash-received-field"><span>Cash Received</span><input ref={cashInputRef} type="number" min={0} step={1} inputMode="numeric" value={cashReceivedInput} disabled={retryPending || submitting} onChange={(event) => setCashReceivedInput(event.target.value)} aria-label="Cash received in PKR"/></label>) : <div className="cash-received-field credit-note"><span>Payment method</span><strong>CREDIT</strong></div>}            <div className={`change-due ${paymentMethod === "CASH" && !cashValid ? "insufficient" : ""}`}><span>{paymentMethod === "CASH" ? (changeDuePkr ? "Change Due (PKR)" : "Remaining / Change Due (PKR)") : "Balance Due (PKR)"}</span><strong>{pkr(paymentMethod === "CREDIT" ? total : cashValid ? changeDuePkr : total - cashReceivedPkr)}</strong></div>            {paymentMethod === "CASH" && !cashValid && <p className="payment-validation">Cash received is less than the sale total.</p>}            <footer className="payment-modal-actions"><button type="button" className="payment-cancel" onClick={() => setPaymentOpen(false)}>Cancel <kbd>Esc</kbd></button><button type="button" className="payment-submit" disabled={!cashValid || submitting} onClick={() => void completeSale()}>{submitting ? "Saving…" : "Complete Sale"}</button></footer>          </section>        </div>)}    </section>); }
function Field({ label, value }: {
    label: string;
    value: string;
}) { return (<label className="field">      <span>{label}</span>      <input defaultValue={value}/>    </label>); }
function Summary({ rows, total, totalLabel, }: {
    rows: string[][];
    total: string;
    totalLabel: string;
}) { return (<div className="summary-lines">      {rows.map((row) => (<div key={row[0]}>          <span>{row[0]}</span>          <b>{row[1]}</b>        </div>))}      <div className="summary-total">        <strong>{totalLabel}</strong>        <strong>{total}</strong>      </div>    </div>); }
function Labels({ products, onAction }: {
    products: string[][];
    onAction: (message: string) => void;
}) { return (<div className="split-layout">      <Card title="LABEL SETUP">        <Field label="Search footwear item" value=""/>        <Field label="Label format" value="Shoebox label · 50 x 30 mm"/>        <Button primary onClick={() => onAction("4 labels queued for printing")}>          Generate & print labels <kbd>F12</kbd>        </Button>      </Card>      <Card title="LABEL PREVIEW">        <div className="label-grid">          {products.slice(0, 4).map((row, index) => (<article className="print-label" key={row[0]}>              <div className="label-brand">                <b>FM Luxe</b>                <b>PKR {row[8]}</b>              </div>              <strong>                {row[2]} · {row[3]}              </strong>              <div className="label-code">                <QrCode size={50}/>                <span>                  UID: {row[0]}                  <br />                  PRICE: {row[8]} PKR                </span>              </div>            </article>))}        </div>      </Card>    </div>); }
type PurchaseDraftItem = {
    itemUid: string;
    sku: string;
    brand: string;
    model: string;
    size: string;
    color: string;
    conditionGrade: string;
    unitCostPkr: string;
    pricePkr: string;
    binLocation: string;
};
const emptyPurchaseItem = (): PurchaseDraftItem => ({ itemUid: "", sku: "", brand: "", model: "", size: "", color: "", conditionGrade: "A", unitCostPkr: "", pricePkr: "", binLocation: "" });
function Purchases({ onAction, onSaved }: {
    onAction: (message: string) => void;
    onSaved: () => void;
}) { const [supplier, setSupplier] = useState(""); const [supplierPhone, setSupplierPhone] = useState(""); const [sourceType, setSourceType] = useState<"WHOLESALE" | "CONSIGNMENT" | "LOCAL_PICKUP">("WHOLESALE"); const [paymentMethod, setPaymentMethod] = useState<"CASH" | "BANK_TRANSFER" | "CREDIT">("CASH"); const [paidAmount, setPaidAmount] = useState(""); const [purchaseNotes, setPurchaseNotes] = useState(""); const [qcVerified, setQcVerified] = useState(false); const [invoiceRef, setInvoiceRef] = useState(""); const [arrivalDate, setArrivalDate] = useState(new Date().toISOString().slice(0, 10)); const [freightCost, setFreightCost] = useState(""); const [cleaningCost, setCleaningCost] = useState(""); const [items, setItems] = useState<PurchaseDraftItem[]>([emptyPurchaseItem()]); const [saving, setSaving] = useState(false); const formRef = useRef<HTMLFormElement | null>(null); useEffect(() => { const onKeyDown = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); if (!saving) formRef.current?.requestSubmit(); } }; window.addEventListener('keydown', onKeyDown); return () => window.removeEventListener('keydown', onKeyDown); }, [saving]); const updateItem = (index: number, key: keyof PurchaseDraftItem, value: string) => setItems(current => current.map((item, row) => row === index ? { ...item, [key]: value } : item)); const total = items.reduce((sum, item) => sum + (Number(item.unitCostPkr) || 0), 0) + (Number(freightCost) || 0) + (Number(cleaningCost) || 0); const submitPurchase = async (event: React.FormEvent<HTMLFormElement>) => { event.preventDefault(); if (saving)
    return; const itemPayload = items.map(item => ({ ...item, unitCostPkr: Number(item.unitCostPkr), pricePkr: Number(item.pricePkr), binLocation: item.binLocation.trim() || null, existingItem: false, quantity: 1 as const, discountPercent: 0, discountPkr: 0, alias: "", category: "", classSilhouette: "", active: true })); if (new Set(itemPayload.map(item => item.itemUid.trim())).size !== itemPayload.length) {
    onAction("Each pair needs a unique UID.");
    return;
} setSaving(true); try {
    const result = await window.fmIms.createPurchase({ clientTxnId: crypto.randomUUID(), invoiceNo: "", godown: "Lahore Showroom", supplier, supplierPhone, supplierInvoiceDate: null, supplierAmountPkr: 0, grnNo: "", ntn: "", printBalance: true, discountPercent: 0, flatDiscountPkr: 0, miscPkr: 0, sourceType, paymentMethod, paidAmountPkr: Number(paidAmount) || 0, notes: purchaseNotes, qcVerified, invoiceRef, arrivalDate: arrivalDate || null, freightCostPkr: Number(freightCost) || 0, cleaningCostPkr: Number(cleaningCost) || 0, items: itemPayload });
    onAction(`Purchase received: ${result.itemCount} item${result.itemCount === 1 ? "" : "s"} · ${pkr(result.totalCostPkr)}`);
    setSupplier(""); setSupplierPhone(""); setSourceType("WHOLESALE"); setPaymentMethod("CASH"); setPaidAmount(""); setPurchaseNotes(""); setQcVerified(false);
    setInvoiceRef("");
    setFreightCost("");
    setCleaningCost("");
    setItems([emptyPurchaseItem()]);
    onSaved(); window.dispatchEvent(new Event('fm-purchase-created'));

}
catch (error) {
    onAction(error instanceof Error ? error.message : "Unable to save purchase.");
}
finally {
    setSaving(false);
} }; return <div className="purchases-shell">    <form ref={formRef} className="purchase-form" onSubmit={event => void submitPurchase(event)}>      <section className="purchase-section">        <div className="purchase-section-heading"><div><span>01</span><div><h2>Supplier & shipment</h2><p>Enter the supplier details for this incoming lot.</p></div></div></div>        <div className="purchase-fields purchase-shipment-fields">          <PurchaseField label="Supplier name" value={supplier} onChange={setSupplier} placeholder="Supplier or company" required/>          <PurchaseField label="Invoice / bale reference" value={invoiceRef} onChange={setInvoiceRef} placeholder="Invoice reference" required/>          <PurchaseField label="Arrival date" type="date" value={arrivalDate} onChange={setArrivalDate}/>          <PurchaseField label="Supplier phone" value={supplierPhone} onChange={setSupplierPhone} placeholder="+92 300 1234567"/>          <label className="purchase-field"><span>Source type</span><select value={sourceType} onChange={event => setSourceType(event.target.value as typeof sourceType)}><option value="WHOLESALE">Wholesale</option><option value="CONSIGNMENT">Consignment</option><option value="LOCAL_PICKUP">Local pickup</option></select></label>          <label className="purchase-field"><span>Payment method</span><select value={paymentMethod} onChange={event => setPaymentMethod(event.target.value as typeof paymentMethod)}><option value="CASH">Cash</option><option value="BANK_TRANSFER">Bank transfer</option><option value="CREDIT">Credit</option></select></label>          <PurchaseField label="Paid so far (PKR)" type="number" min="0" value={paidAmount} onChange={setPaidAmount} placeholder="0"/>          <PurchaseField label="Purchase notes" value={purchaseNotes} onChange={setPurchaseNotes} placeholder="Optional"/>          <label className="purchase-check-field"><input type="checkbox" checked={qcVerified} onChange={event => setQcVerified(event.target.checked)}/><span>QC verified by current staff member</span></label>        </div>      </section>      <section className="purchase-section">        <div className="purchase-section-heading"><div><span>02</span><div><h2>Footwear items</h2><p>Add one row for each serialized pair in this shipment.</p></div></div><button className="purchase-add-button" type="button" onClick={() => setItems(current => [...current, emptyPurchaseItem()])}><Plus size={14}/> Add item</button></div>        <div className="purchase-item-list">{items.map((item, index) => <div className="purchase-item-card" key={index}>          <div className="purchase-item-card-heading"><b>Item {String(index + 1).padStart(2, "0")}</b>{items.length > 1 && <button type="button" aria-label={`Remove item ${index + 1}`} onClick={() => setItems(current => current.filter((_, row) => row !== index))}><X size={15}/></button>}</div>          <div className="purchase-fields purchase-item-fields">            <PurchaseField label="Item UID / QR value" value={item.itemUid} onChange={value => updateItem(index, "itemUid", value)} placeholder="FM-LX-2026-101" required/>            <PurchaseField label="SKU" value={item.sku} onChange={value => updateItem(index, "sku", value)} placeholder="SKU-001" required/>            <PurchaseField label="Brand" value={item.brand} onChange={value => updateItem(index, "brand", value)} placeholder="Brand" required/>            <PurchaseField label="Model" value={item.model} onChange={value => updateItem(index, "model", value)} placeholder="Model" required/>            <PurchaseField label="Size" value={item.size} onChange={value => updateItem(index, "size", value)} placeholder="42" required/>            <PurchaseField label="Color" value={item.color} onChange={value => updateItem(index, "color", value)} placeholder="Black" required/>            <PurchaseField label="Condition grade" value={item.conditionGrade} onChange={value => updateItem(index, "conditionGrade", value)} placeholder="A" required/>            <PurchaseField label="Pair cost (PKR)" type="number" min="0" value={item.unitCostPkr} onChange={value => updateItem(index, "unitCostPkr", value)} placeholder="0" required/>            <PurchaseField label="Sale price (PKR)" type="number" min="0" value={item.pricePkr} onChange={value => updateItem(index, "pricePkr", value)} placeholder="0" required/>            <PurchaseField label="Bin location" value={item.binLocation} onChange={value => updateItem(index, "binLocation", value)} placeholder="Optional"/>          </div>        </div>)}</div>      </section>      <section className="purchase-section purchase-cost-section">        <div className="purchase-section-heading"><div><span>03</span><div><h2>Landed costs</h2><p>Freight and cleaning are distributed across this lot.</p></div></div></div>        <div className="purchase-fields purchase-cost-fields">          <PurchaseField label="Freight & duty (PKR)" type="number" min="0" value={freightCost} onChange={setFreightCost} placeholder="0"/>          <PurchaseField label="Cleaning cost (PKR)" type="number" min="0" value={cleaningCost} onChange={setCleaningCost} placeholder="0"/>        </div>        <div className="purchase-total-row"><span>Estimated lot cost</span><b>{pkr(total)}</b></div>      </section>      <footer className="purchase-submit-row"><span>Items are added to in-stock inventory when received.</span><button type="submit" className="purchase-submit-button" disabled={saving}>{saving ? "Saving purchase…" : "Receive purchase lot"}<ArrowLeftRight size={15}/></button></footer>    </form>    <PurchaseVoucherHistory onAction={onAction}/></div>; }
function PurchaseField({ label, value, onChange, type = "text", placeholder, required = false, min }: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    type?: string;
    placeholder?: string;
    required?: boolean;
    min?: string;
}) { return <label className="purchase-field"><span>{label}{required && <i aria-hidden="true">*</i>}</span><input type={type} min={min} value={value} placeholder={placeholder} required={required} onChange={event => onChange(event.target.value)}/></label>; }
function SalesReturns({ onAction }: {
    onAction: (message: string) => void;
}) { return (<div className="split-layout">      <Card title="SCANNED ITEM & QC INSPECTION">        <ScanBar />        <Field label="Item UID" value=""/>        <Field label="Condition" value="Premium+ · inspected"/>        <div className="check-list">          <label className="check-line">            <input type="checkbox"/>            Sole and upper inspected          </label>          <label className="check-line">            <input type="checkbox"/>            Original box and tags present          </label>        </div>      </Card>      <Card title="RETURN RESOLUTION & SETTLEMENT">        <Field label="Customer" value=""/>        <Field label="Resolution" value=""/>        <p className="body-copy">No sales return has been selected.</p>        <Button primary onClick={() => onAction("Sales return saved")}>          Confirm return & issue credit        </Button>      </Card>    </div>); }
function Ledger({ onAction }: {
    onAction: (message: string) => void;
}) {
    const [rows, setRows] = useState<StockLedgerRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [movementFilter, setMovementFilter] = useState("ALL");
    const [dateRange, setDateRange] = useState<"TODAY" | "7D" | "ALL">("ALL");

    const loadLedger = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams({ limit: "200" });
            if (search.trim()) params.set("search", search.trim());
            if (movementFilter !== "ALL") params.set("movement_type", movementFilter);
            if (dateRange === "TODAY") params.set("from", new Date().toISOString().slice(0, 10));
            else if (dateRange === "7D") params.set("from", new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10));
            const data = await window.fmIms.adminRequest<StockLedgerRow[]>(`/api/admin/stock-ledger?${params}`);
            setRows(Array.isArray(data) ? data : []);
        } catch (error) {
            onAction(error instanceof Error ? error.message : "Could not load stock ledger.");
            setRows([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        void loadLedger();
    }, [search, movementFilter, dateRange]);

    const tableRows = useMemo(() => rows.map((row) => [
        new Date(row.createdAt).toLocaleString("en-PK"),
        row.itemUid,
        row.movementType.replaceAll("_", " "),
        row.quantityDelta > 0 ? `+${row.quantityDelta}` : String(row.quantityDelta),
        row.referenceId ?? "—",
        `${row.brand ?? ""} ${row.model ?? ""}`.trim() || "—",
        row.createdBy ?? "system",
        row.payload ? JSON.stringify(row.payload) : "—",
    ]), [rows]);

    const exportCsv = () => {
        if (!tableRows.length) {
            onAction("No ledger rows to export.");
            return;
        }
        const headers = ["TIMESTAMP", "ITEM UID", "MOVEMENT TYPE", "QTY DELTA", "REFERENCE ID", "BRAND & MODEL", "OPERATOR", "SYSTEM NOTES"];
        const csvCell = (value: string) => `"${value.replaceAll('"', '""')}"`;
        const csv = [headers, ...tableRows].map((line) => line.map(csvCell).join(",")).join("\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `fm-luxe-stock-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
        onAction(`Exported ${tableRows.length} ledger row${tableRows.length === 1 ? "" : "s"} to CSV.`);
    };

    const pills = [
        { label: "All movements", value: "ALL" },
        { label: "Purchase", value: "PURCHASE_IN" },
        { label: "Sale", value: "SALE_OUT" },
        { label: "Sales Return", value: "SALES_RETURN" },
        { label: "Purchase Return", value: "PURCHASE_RETURN" },
    ];

    return (<>      <div className="toolbar">        <label className="search-box">          <Search size={16}/>          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search item UID, reference, operator…"/>        </label>        <select aria-label="Movement type" value={movementFilter} onChange={(event) => setMovementFilter(event.target.value)}>          <option value="ALL">Movement type: All</option>          <option value="PURCHASE_IN">Purchase In</option>          <option value="SALE_OUT">Sale Out</option>          <option value="SALES_RETURN">Sales Return</option>          <option value="PURCHASE_RETURN">Purchase Return</option>          <option value="ONLINE_ORDER_RESERVED">Online Reserved</option>          <option value="ONLINE_ORDER_CANCELLED">Online Cancelled</option>          <option value="ONLINE_ORDER_RETURNED">Online Returned</option>        </select>        <select aria-label="Date range" value={dateRange} onChange={(event) => setDateRange(event.target.value as "TODAY" | "7D" | "ALL")}>          <option value="ALL">Date: All time</option>          <option value="TODAY">Date: Today</option>          <option value="7D">Last 7 days</option>        </select>      </div>      <div className="table-panel">        <div className="ledger-actions">          {pills.map((pill) => (<button type="button" className={`pill ${movementFilter === pill.value ? "active" : ""}`} key={pill.value} onClick={() => setMovementFilter(pill.value)}>                {pill.label}              </button>))}          <span />          <Button onClick={exportCsv}>            <ArrowDownToLine size={15}/>            Export ledger CSV          </Button>          <Button primary onClick={() => void loadLedger()}>            {loading ? "Refreshing…" : "Refresh ledger"}          </Button>        </div>        <DataTable headers={["TIMESTAMP", "ITEM UID", "MOVEMENT TYPE", "QTY DELTA", "REFERENCE ID", "BRAND & MODEL", "OPERATOR", "SYSTEM NOTES",]} rows={tableRows}/>        {!loading && tableRows.length === 0 && <div className="empty-state">No stock movements match these filters.</div>}        <TableFooter count={tableRows.length} total={String(tableRows.length)}/>      </div>    </>);
}
function Hardware({ onAction }: {
    onAction: (message: string) => void;
}) { return (<>      <div className="tab-bar">        {["Devices & hardware", "Database & cloud sync", "Staff roles & permissions", "Print profiles",].map((x, i) => (<button className={i === 0 ? "active" : ""} key={x}>            {x}          </button>))}        <Button primary onClick={() => onAction("Settings saved")}>          Save settings <kbd>F10</kbd>        </Button>      </div>      <div className="split-layout">        <Card title="QR / BARCODE SCANNER (USB HID)">          <Status value="NOT CONFIGURED"/>          <p className="body-copy">Keyboard wedge · auto-focused scan input</p>          <Field label="Scan test box" value="Scan a test barcode or QR code"/>          <Button onClick={() => onAction("Scanner test ready")}>            Test scan link          </Button>        </Card>        <Card title="THERMAL RECEIPT PRINTER">          <Status value="NOT CONFIGURED"/>          <Field label="Selected printer" value=""/>          <Button onClick={() => onAction("Test receipt sent")}>            Print test receipt          </Button>        </Card>        <Card title="LABEL / STICKER PRINTER">          <Status value="NOT CONFIGURED"/>          <Field label="Selected printer" value=""/>        </Card>        <Card title="DATABASE & OFFLINE QUEUE">          <p className="body-copy">Connection details are loaded from backend/.env. Start the backend to check database connectivity.</p>          <Button onClick={() => onAction("Sync started")}>Sync now</Button>        </Card>      </div>      <div className="settings-footer">        <span>No hardware diagnostic has been run.</span>        <Button onClick={() => onAction("Default settings restored")}>          Restore defaults        </Button>        <Button primary onClick={() => onAction("Settings saved; restart requested")}>          Save changes & restart <kbd>F10</kbd>        </Button>      </div>    </>); }
function DataTable({ headers, rows }: {
    headers: string[];
    rows: string[][];
}) { return (<div className="table-wrap">      <table>        <thead>          <tr>            {headers.map((x) => (<th key={x}>{x}</th>))}          </tr>        </thead>        <tbody>          {rows.map((row, index) => (<tr key={`${row[0]}-${index}`}>              {row.map((cell, i) => (<td key={`${i}-${cell}`}>                  {cell === "PURCHASE" || cell === "SALE" || cell.includes("RETURN") || cell === "ADJUSTMENT" ? (<span className={`movement movement-${cell.toLowerCase().replaceAll(" ", "-")}`}>                      {cell}                    </span>) : (cell)}                </td>))}            </tr>))}        </tbody>      </table>    </div>); }




