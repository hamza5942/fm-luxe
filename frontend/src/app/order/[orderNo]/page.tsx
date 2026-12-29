'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { useParams } from 'next/navigation';
import { API, ProductPhoto, money, SUPPORT_URL, type Order } from '../../site';
import { buildWhatsAppTrackingUrl } from '../../../lib/whatsapp';

const tracking = [
  ['Pending', 'Awaiting showroom confirmation in Lahore'],
  ['Packing', 'At the showroom'],
  ['Dispatched', 'Via courier from Lahore'],
  ['Completed', 'Delivered to your doorstep'],
];
const trackingIndex: Record<NonNullable<Order['status']>, number> = {
  PENDING: 0, PACKING: 1, DISPATCHED: 2, COMPLETED: 3, CANCELLED: -1, RETURNED: 3,
};

export default function Confirmation() {
  const { orderNo } = useParams<{ orderNo: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadOrder() {
      try {
        const saved = localStorage.getItem(`fm-order-${orderNo}`);
        const response = await fetch(`${API}/api/orders/${encodeURIComponent(orderNo)}`);
        const data = await response.json().catch(() => null);
        if (!response.ok) throw new Error(data?.message || data?.error || 'Order details could not be found.');
        if (active) { const safeOrder = toTrackingOrder(data); setOrder(safeOrder); localStorage.setItem(`fm-order-${orderNo}`, JSON.stringify(safeOrder)); }
      } catch (cause) {
        const saved = localStorage.getItem(`fm-order-${orderNo}`);
        if (active && saved) setOrder(toTrackingOrder(JSON.parse(saved)));
        else if (active) setError(cause instanceof Error ? cause.message : 'Order details could not be loaded.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadOrder();
    return () => { active = false; };
  }, [orderNo]);

  useEffect(() => {
    let active = true;
    let socket: WebSocket | undefined;
    let reconnectTimer = 0;
    let delay = 800;
    const connect = () => {
      if (!active) return;
      const room = encodeURIComponent(`order:${orderNo}`);
      socket = new WebSocket(`${API.replace(/^http/, 'ws')}/ws/stock?room=${room}`);
      socket.onopen = () => { delay = 800; };
      socket.onmessage = event => {
        try {
          const detail = JSON.parse(String(event.data)) as Record<string, unknown>;
          if (detail.type !== 'order:updated' || String(detail.order_no ?? detail.orderNo ?? '') !== orderNo) return;
          const status = String(detail.status ?? '') as NonNullable<Order['status']>;
          if (!['PENDING', 'PACKING', 'DISPATCHED', 'COMPLETED', 'CANCELLED', 'RETURNED'].includes(status)) return;
          setOrder(current => current ? { ...current, status, trackingNote: String(detail.tracking_note ?? detail.trackingNote ?? current.trackingNote ?? '') || null, updatedAt: String(detail.updated_at ?? detail.updatedAt ?? new Date().toISOString()) } : current);
        } catch { /* Ignore malformed WebSocket messages. */ }
      };
      socket.onclose = () => { if (active) { reconnectTimer = window.setTimeout(connect, delay); delay = Math.min(delay * 2, 12000); } };
      socket.onerror = () => socket?.close();
    };
    connect();
    return () => { active = false; clearTimeout(reconnectTimer); socket?.close(); };
  }, [orderNo]);
  useEffect(() => { if (order) localStorage.setItem(`fm-order-${orderNo}`, JSON.stringify(order)); }, [order, orderNo]);

  if (loading) return <main className="page-wrap confirmation-page"><div className="confirmation-message"><span className="eyebrow">ORDER DETAILS</span><p>Loading your confirmation…</p></div></main>;
  if (!order) return (
    <main className="page-wrap confirmation-page">
      <div className="confirmation-unavailable glass-panel"><span className="eyebrow">ORDER DETAILS</span><h1>We couldn’t load this order.</h1><p>{error || 'Check the order link or contact the showroom for help.'}</p><Link className="button dark" href="/shop">RETURN TO SHOP <span aria-hidden="true">↗</span></Link></div>
    </main>
  );

  return (
    <main className="page-wrap confirmation-page">
      <nav className="confirmation-steps glass-panel" aria-label="Order progress">
        <Link href="/cart">Bag</Link><span aria-hidden="true">â€”</span><Link href="/checkout">Checkout</Link><span aria-hidden="true">â€”</span><b aria-current="step">Confirmation</b>
        <a className="confirmation-help" href={SUPPORT_URL}><PhoneIcon/> Need Help? Contact Showroom</a>
      </nav>

      <header className="confirmation-message">
        <span className="confirmation-check"><CheckIcon/></span>
        <h1>{order.status === 'PENDING' ? 'Thank You - Order Received' : 'Thank You - Order Update'}</h1>
        <span className="confirmation-order-number">ORDER #{order.orderNo}</span>
        <p>{order.status === 'PENDING' ? 'Your order is waiting for showroom confirmation. Your selected 1-of-1 pairs are held for you.' : 'Synced live with our Lahore showroom. Your order details update as the team prepares it.'}</p>
      </header>

      {order.status === 'PENDING' && <p className='order-status-notice pending' role='status'>Your order is Pending - awaiting showroom confirmation in Lahore.</p>}
      {(order.status === 'CANCELLED' || order.status === 'RETURNED') && <p className="order-status-notice" role="status">This order has been {order.status.toLowerCase()}. Contact the showroom if you need help.</p>}
      <section className={`tracking-timeline glass-panel progress-${(order.status || 'PENDING').toLowerCase()}`} aria-label="Order tracking">
        {tracking.map(([title, detail], index) => (
          <div className={index <= trackingIndex[order.status || 'PENDING'] ? 'tracking-step current' : 'tracking-step'} key={title}>
            <span className="tracking-dot">{index <= trackingIndex[order.status || 'PENDING'] ? <CheckIcon/> : null}</span>
            <b>{index + 1}. {title}</b>
            <small>{index === 0 ? 'Placed ' + new Date(order.createdAt).toLocaleDateString('en-PK', { day: 'numeric', month: 'short' }) : index === 2 && ['DISPATCHED', 'COMPLETED'].includes(order.status || '') ? order.trackingNote || detail : detail}</small>
          </div>
        ))}
      </section>

      <div className="confirmation-details-grid">
        <section className="confirmation-card glass-panel">
          <h2>DELIVERY DETAILS</h2>
          <div className="confirmation-card-content">
            <Detail label="Delivery city">{order.city}</Detail>
            <Detail label="Order total">{money(order.totalPkr)}</Detail>
            <Detail label="Estimated delivery">Usually 24-48 hours after dispatch</Detail>
            <a className="button outline confirmation-whatsapp" href={buildWhatsAppTrackingUrl({ orderNo: order.orderNo, itemUids: order.items.map(item => item.itemUid), status: order.status, city: order.city, trackingUrl: `${window.location.origin}/order/${encodeURIComponent(order.orderNo)}` })} target="_blank" rel="noreferrer"><WhatsAppIcon/> Track via WhatsApp Support</a>
          </div>
        </section>

        <section className="confirmation-card glass-panel">
          <h2>ORDER RECEIPT</h2>
          <div className="confirmation-card-content">
            <p className="receipt-count">{order.items.length} SECURED 1-OF-1 {order.items.length === 1 ? 'ITEM' : 'ITEMS'}</p>
            <div className="confirmation-receipt-items">
              {order.items.map(item => (
                <article className="confirmation-receipt-item" key={item.itemUid}>
                  <div className="confirmation-receipt-photo"><ProductPhoto item={item}/></div>
                  <div><span>{item.brand}</span><b>{item.model}</b><small>EUR {item.size} <i/> UID: {item.itemUid}</small></div>
                  <strong>{money(item.pricePkr)}</strong>
                </article>
              ))}
            </div>
            <div className="confirmation-receipt-lines">
              <div><span>Subtotal</span><b>{money(order.subtotalPkr)}</b></div>
              {order.discountPkr > 0 && <div><span>Discount</span><b>− {money(order.discountPkr)}</b></div>}
              <div><span>Lahore Dispatch</span><b>FREE</b></div>
            </div>
            <div className="confirmation-receipt-total"><strong>TOTAL</strong><strong>{money(order.totalPkr)}</strong></div>
          </div>
        </section>
      </div>

      <Link className="confirmation-continue" href="/shop"><span aria-hidden="true">←</span> Continue Shopping to Catalog</Link>
    </main>
  );
}

function toTrackingOrder(value: unknown): Order {
  const data = value as Record<string, unknown>;
  const status = String(data.status ?? 'PENDING') as Order['status'];
  const items = Array.isArray(data.items) ? data.items : [];
  const customer = data.customer as Record<string, unknown> | undefined;
  return {
    orderNo: String(data.order_no ?? data.orderNo ?? ''),
    city: String(data.city ?? customer?.city ?? ''),
    status: ['PENDING', 'PACKING', 'DISPATCHED', 'COMPLETED', 'CANCELLED', 'RETURNED'].includes(status) ? status : 'PENDING',
    trackingNote: String(data.tracking_note ?? data.trackingNote ?? '') || null,
    subtotalPkr: Number(data.subtotal_pkr ?? data.subtotalPkr ?? 0),
    discountPkr: Number(data.discount_pkr ?? data.discountPkr ?? 0),
    totalPkr: Number(data.total_pkr ?? data.totalPkr ?? 0),
    createdAt: String(data.created_at ?? data.createdAt ?? new Date().toISOString()),
    updatedAt: String(data.updated_at ?? data.updatedAt ?? '') || undefined,
    items: items.map(value => {
      const item = value as Record<string, unknown>;
      return {
        itemUid: String(item.uid ?? item.itemUid ?? ''), sku: '', brand: String(item.brand ?? ''), model: String(item.model ?? ''),
        size: String(item.eur_size ?? item.size ?? ''), color: '',
        conditionGrade: typeof item.conditionGrade === 'string' ? item.conditionGrade : undefined,
        status: 'IN_STOCK', pricePkr: Number(item.price_pkr ?? item.pricePkr ?? 0),
      };
    }),
  };
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return <div className="confirmation-detail"><b>{label}</b><p>{children}</p></div>;
}

function CheckIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 2.6 2.6L16.5 9"/></svg>;
}

function PhoneIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 3.5 4.5 5c-.8.5-.7 2.4.2 4.5a19 19 0 0 0 9.8 9.8c2.1.9 4 .9 4.5.2l1.5-2.5-4.2-2.1-1.7 1.7a15 15 0 0 1-6.7-6.7l1.7-1.7L7 3.5Z"/></svg>;
}

function WhatsAppIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 11.5a8.2 8.2 0 0 1-12.2 7.1L4 20l1.4-3.6A8.2 8.2 0 1 1 20 11.5Z"/><path d="M8 8.2c.3-.5.6-.5.9-.5h.5c.2 0 .4.1.5.4l.7 1.6c.1.2.1.4-.1.6l-.5.6c-.2.2-.2.4 0 .7.6 1 1.4 1.7 2.4 2.2.2.1.4.1.6-.1l.7-.8c.2-.2.4-.2.6-.1l1.5.7c.3.1.4.3.4.5 0 .3-.2 1.1-.7 1.5-.4.4-1 .6-1.6.5-1-.1-2.2-.6-3.5-1.7-1.6-1.4-2.6-3.1-2.8-4.2-.2-.8.1-1.5.4-1.9Z"/></svg>;
}
