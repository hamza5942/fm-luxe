import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, MessageCircle, PackageCheck, Printer, RefreshCw, Search, Truck } from 'lucide-react';
import type { OnlineOrderStatus, OnlineOrderSummary } from '@fm-ims/shared';
import { buildCustomerWhatsAppMessage, normalizePkWhatsAppNumber } from './whatsapp';

type StatusFilter = 'ALL' | OnlineOrderStatus;
type OrderAction = { status: OnlineOrderStatus; label: string };

const filters: StatusFilter[] = ['ALL', 'PENDING', 'PACKING', 'DISPATCHED', 'COMPLETED', 'CANCELLED', 'RETURNED'];
const transitions: Record<OnlineOrderStatus, OrderAction[]> = {
  PENDING: [{ status: 'PACKING', label: 'Start packing' }, { status: 'CANCELLED', label: 'Cancel order' }],
  PACKING: [{ status: 'DISPATCHED', label: 'Mark dispatched' }, { status: 'CANCELLED', label: 'Cancel order' }, { status: 'RETURNED', label: 'Mark returned' }],
  DISPATCHED: [{ status: 'COMPLETED', label: 'Mark completed' }, { status: 'CANCELLED', label: 'Cancel order' }, { status: 'RETURNED', label: 'Mark returned' }],
  COMPLETED: [{ status: 'RETURNED', label: 'Mark returned' }],
  CANCELLED: [],
  RETURNED: [],
};

const money = (value: number) => `PKR ${Math.round(value).toLocaleString('en-PK')}`;
const label = (value: string) => value.replaceAll('_', ' ');
const dateTime = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
};

export default function OnlineOrdersPage({ onAction }: { onAction: (message: string) => void }) {
  const [orders, setOrders] = useState<OnlineOrderSummary[]>([]);
  const [selectedOrderNo, setSelectedOrderNo] = useState<string | null>(null);
  const [filter, setFilter] = useState<StatusFilter>('ALL');
  const [query, setQuery] = useState('');
  const [trackingNote, setTrackingNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setError('');
    try {
      const result = await window.fmIms.listOnlineOrders();
      setOrders(result);
      setSelectedOrderNo((current) => current && result.some((order) => order.orderNo === current) ? current : result[0]?.orderNo ?? null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load online orders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const selected = orders.find((order) => order.orderNo === selectedOrderNo) ?? null;
  useEffect(() => { setTrackingNote(selected?.trackingNote ?? ''); }, [selected?.orderNo, selected?.trackingNote]);

  const visibleOrders = useMemo(() => {
    const term = query.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesStatus = filter === 'ALL' || order.status === filter;
      const matchesText = !term || [order.orderNo, order.customerName, order.phone, order.city, ...order.items.map((item) => item.itemUid)].some((value) => value.toLowerCase().includes(term));
      return matchesStatus && matchesText;
    });
  }, [filter, orders, query]);

  const update = async (payload: { status?: OnlineOrderStatus; action?: 'CONFIRM_PAYMENT' }) => {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      await window.fmIms.updateOnlineOrder(selected.orderNo, { ...payload, trackingNote: trackingNote.trim() || undefined });
      await refresh();
      onAction(payload.action ? `Payment confirmed for ${selected.orderNo}` : `Order ${selected.orderNo} updated`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update this online order.');
    } finally {
      setBusy(false);
    }
  };

  const printOrder = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const result = await window.fmIms.printReceipt({ kind: 'online-order', order: selected });
      onAction(result.warning ?? `Print slip opened for ${selected.orderNo}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to print the order slip.');
    } finally {
      setBusy(false);
    }
  };

  const contactCustomer = async () => {
    if (!selected) return;
    const phone = normalizePkWhatsAppNumber(selected.phone);
    if (!phone) {
      setError('This order does not have a valid Pakistani WhatsApp number.');
      return;
    }
    try {
      await window.fmIms.openCustomerWhatsApp(phone, buildCustomerWhatsAppMessage(selected));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to open WhatsApp.');
    }
  };

  const paymentPending = selected?.paymentMethod === 'RAAST' && selected.paymentStatus !== 'PAID';

  return (
    <section className="online-orders-page" aria-label="Online orders workspace">
      <div className="online-orders-toolbar">
        <label className="search-box">
          <Search size={16} />
          <input aria-label="Search online orders" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search order, customer, phone, or item UID" />
        </label>
        <button className="button" type="button" onClick={() => { setLoading(true); void refresh(); }} disabled={loading || busy}>
          <RefreshCw size={14} /> Refresh orders
        </button>
      </div>

      <div className="online-order-filters" role="group" aria-label="Filter orders by status">
        {filters.map((status) => (
          <button key={status} type="button" className={`pill ${filter === status ? 'active' : ''}`} onClick={() => setFilter(status)}>
            {status === 'ALL' ? `All (${orders.length})` : `${label(status)} (${orders.filter((order) => order.status === status).length})`}
          </button>
        ))}
      </div>

      {error && <p className="online-order-error" role="alert">{error}</p>}

      <div className="online-orders-layout">
        <section className="online-order-list panel" aria-label="Order list">
          <header className="panel-heading"><h2>ORDERS</h2><span>{visibleOrders.length} shown</span></header>
          <div className="online-order-list-scroll">
            {loading ? <p className="empty-state" role="status">Loading online orders…</p> : visibleOrders.length === 0 ? <p className="empty-state">{orders.length ? 'No orders match this filter.' : 'No online orders have been placed yet.'}</p> : visibleOrders.map((order) => (
              <button key={order.orderNo} type="button" className={`online-order-row ${selectedOrderNo === order.orderNo ? 'selected' : ''}`} onClick={() => setSelectedOrderNo(order.orderNo)}>
                <span className="online-order-row-main"><strong>{order.orderNo}</strong><small>{order.customerName} · {order.city}</small></span>
                <span className={`online-order-status status-${order.status.toLowerCase()}`}>{label(order.status)}</span>
                <span className="online-order-row-foot"><small>{dateTime(order.createdAt)}</small><strong>{money(order.totalPkr)}</strong></span>
              </button>
            ))}
          </div>
        </section>

        <section className="online-order-detail panel" aria-label="Selected order details">
          {!selected ? <p className="empty-state">Choose an order to view details and available actions.</p> : <>
            <header className="online-order-detail-heading">
              <div><small>ONLINE ORDER</small><h2>{selected.orderNo}</h2><p>Placed {dateTime(selected.createdAt)}</p></div>
              <span className={`online-order-status status-${selected.status.toLowerCase()}`}>{label(selected.status)}</span>
            </header>
            <div className="online-order-detail-actions">
              <button className="button" type="button" onClick={() => void printOrder()} disabled={busy}><Printer size={14} /> Print slip</button>
              <button className="button" type="button" onClick={() => void contactCustomer()} disabled={busy}><MessageCircle size={14} /> WhatsApp customer</button>
            </div>
            <div className="online-order-detail-grid">
              <div className="online-order-section">
                <h3>CUSTOMER & DELIVERY</h3>
                <strong>{selected.customerName}</strong>
                <p>{selected.phone}{selected.email ? ` · ${selected.email}` : ''}</p>
                <p>{selected.address}</p>
                <p>{selected.city}</p>
                {selected.deliveryNotes && <p className="online-order-note">Note: {selected.deliveryNotes}</p>}
              </div>
              <div className="online-order-section">
                <h3>PAYMENT</h3>
                <strong>{selected.paymentMethod} · {label(selected.paymentStatus)}</strong>
                <p>Subtotal: {money(selected.subtotalPkr)}</p>
                {selected.discountPkr > 0 && <p>Discount: −{money(selected.discountPkr)}</p>}
                <p className="online-order-total">Total: {money(selected.totalPkr)}</p>
              </div>
            </div>
            <div className="online-order-items">
              <h3>ITEMS ({selected.items.length})</h3>
              {selected.items.map((item) => <div className="online-order-item" key={item.itemUid}>
                <div><strong>{item.brand} {item.model}</strong><small>UID {item.itemUid} · Size {item.size}{item.conditionGrade ? ` · ${item.conditionGrade}` : ''}</small></div>
                <strong>{money(item.pricePkr)}</strong>
              </div>)}
            </div>
            <label className="online-order-tracking">
              Courier / tracking note
              <input maxLength={500} value={trackingNote} onChange={(event) => setTrackingNote(event.target.value)} placeholder="Optional tracking number or note" />
            </label>
            {paymentPending && selected.status !== 'CANCELLED' && selected.status !== 'RETURNED' && <div className="online-order-payment-alert">
              <span>Raast payment is awaiting confirmation. Confirm it before packing.</span>
              <button className="button primary" type="button" onClick={() => void update({ action: 'CONFIRM_PAYMENT' })} disabled={busy}><Check size={14} /> Confirm payment</button>
            </div>}
            <div className="online-order-status-actions">
              <h3>ORDER ACTIONS</h3>
              <div>{transitions[selected.status].map((action) => <button key={action.status} className={`button ${action.status === 'CANCELLED' ? 'online-order-danger' : 'primary'}`} type="button" onClick={() => void update({ status: action.status })} disabled={busy || (action.status === 'PACKING' && paymentPending)}>
                {action.status === 'PACKING' ? <PackageCheck size={14} /> : action.status === 'DISPATCHED' ? <Truck size={14} /> : null}
                {action.label}
              </button>)}</div>
              {paymentPending && selected.status === 'PENDING' && <small>Confirm the Raast payment to enable packing.</small>}
            </div>
          </>}
        </section>
      </div>
    </section>
  );
}
