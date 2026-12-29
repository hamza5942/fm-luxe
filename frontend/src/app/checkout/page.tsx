'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { API, getStoreSessionId, useStore, Countdown, ProductPhoto, money, type Order } from '../site';

export default function Checkout() {
  const { holds, coupon, clearBag } = useStore();
  const router = useRouter();
  const [payment, setPayment] = useState<'COD' | 'RAAST'>('COD');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const soon = holds.reduce((expires, hold) => Math.min(expires, hold.expiresAt), Infinity);
  const subtotal = holds.reduce((sum, hold) => sum + hold.item.pricePkr, 0);
  const discount = Math.round(subtotal * (coupon?.discountPercent || 0) / 100);
  const total = subtotal - discount;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!holds.length || busy) return;
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const customer = {
      name: String(form.get('name') || '').trim(),
      phone: String(form.get('phone') || '').trim(),
      email: String(form.get('email') || '').trim(),
      city: String(form.get('city') || '').trim(),
      address: String(form.get('address') || '').trim(),
      notes: String(form.get('notes') || '').trim(),
    };

    try {
      const response = await fetch(`${API}/api/orders`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId: getStoreSessionId(), customerName: customer.name, phone: customer.phone, email: customer.email, city: customer.city, address: customer.address, notes: customer.notes, paymentMethod: payment, couponCode: coupon?.code, items: holds.map(hold => ({ uid: hold.item.itemUid })) }),
      });
      const data = await response.json().catch(() => null) as (Order & { error?: string; message?: string }) | null;
      if (!response.ok) {
        if (response.status === 409) throw new Error('A reservation has expired or is no longer available. Return to your bag and reserve the pair again.');
        if (response.status === 404) throw new Error(`The FM Luxe API at ${API} does not have the current checkout route. Restart the backend with npm run dev:api.`);
        throw new Error(data?.message || data?.error || `Could not place order (HTTP ${response.status}).`);
      }
      if (!data?.orderNo) throw new Error('The API did not return an order number. Please contact the showroom before trying again.');
      localStorage.setItem(`fm-order-${data.orderNo}`, JSON.stringify(data));
      clearBag();
      router.push(`/order/${encodeURIComponent(data.orderNo)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not place order. Please try again.');
      setBusy(false);
    }
  }

  if (!holds.length) return (
    <main className="page-wrap checkout-wrap">
      <div className="checkout-empty glass-panel">
        <span className="eyebrow">YOUR BAG IS EMPTY</span>
        <h1>Choose your pair first.</h1>
        <p>Your reserved footwear will appear here before checkout.</p>
        <Link href="/shop" className="button dark">EXPLORE FOOTWEAR <span aria-hidden="true">↗</span></Link>
      </div>
    </main>
  );

  return (
    <main className="page-wrap checkout-wrap">
      <nav className="checkout-steps glass-panel" aria-label="Checkout progress">
        <Link href="/cart" className="checkout-step done">Bag</Link>
        <span className="step-divider" aria-hidden="true">—</span>
        <span className="checkout-step active" aria-current="step">Checkout</span>
        <span className="step-divider" aria-hidden="true">—</span>
        <span className="checkout-step pending">Confirmation</span>
        <div className="checkout-hold"><LockIcon/><span>Secure checkout · Items held</span><Countdown until={soon}/></div>
      </nav>

      <form className="checkout-layout checkout-reference-layout" onSubmit={submit}>
        <section className="checkout-form checkout-form-card glass-panel">
          <fieldset>
            <legend><span>1.</span> CONTACT INFORMATION</legend>
            <label>Full Name<input required name="name" placeholder="Your full name" autoComplete="name"/></label>
            <label>Phone / WhatsApp Number<div className="phone-input"><input required name="phone" type="tel" placeholder="+92 300 1234567" autoComplete="tel"/><WhatsAppIcon/></div></label>
            <label>Email Address <span>(Optional)</span><input name="email" type="email" placeholder="you@example.com" autoComplete="email"/></label>
          </fieldset>

          <fieldset>
            <legend><span>2.</span> DELIVERY DETAILS</legend>
            <label>City<select name="city" defaultValue="Lahore"><option value="Lahore">Lahore</option><option value="Karachi">Karachi</option><option value="Islamabad">Islamabad</option><option value="Other">Other</option></select></label>
            <label>Street Address / Area<input required name="address" placeholder="House, street, area" autoComplete="street-address"/></label>
            <label>Delivery Notes <span>(Optional)</span><input name="notes" placeholder="Any delivery instructions"/></label>
          </fieldset>

          <fieldset className="checkout-payment-fieldset">
            <legend><span>3.</span> PAYMENT METHOD</legend>
            <div className="payment-options">
              <label className={payment === 'COD' ? 'chosen' : ''}>
                <input type="radio" name="paymentMethod" value="COD" checked={payment === 'COD'} onChange={() => setPayment('COD')}/>
                <span><b>Cash on Delivery (COD)</b><small>Pay in cash upon delivery to your doorstep.</small></span>
              </label>
              <label className={payment === 'RAAST' ? 'chosen' : ''}>
                <input type="radio" name="paymentMethod" value="RAAST" checked={payment === 'RAAST'} onChange={() => setPayment('RAAST')}/>
                <span><b>Bank Transfer / Raast</b><small>Transfer details shared after order placement.</small></span>
              </label>
            </div>
          </fieldset>
          {error && <p className="checkout-error" role="alert">{error}</p>}
        </section>

        <aside className="checkout-summary checkout-summary-card glass-panel">
          <div className="checkout-summary-heading"><div><h2>ORDER SUMMARY</h2><p>({holds.length} {holds.length === 1 ? 'item' : 'items'})</p></div></div>
          <p className="checkout-reserved-count">{holds.length} reserved 1-of-1 {holds.length === 1 ? 'item' : 'items'}</p>
          <div className="checkout-items">
            {holds.map(({ item, token }) => (
              <article className="checkout-item" key={token}>
                <div className="checkout-item-photo"><ProductPhoto item={item}/></div>
                <div className="checkout-item-info"><span>{item.brand}</span><b>{item.model}</b><small>EUR {item.size} <i/> UID: {item.itemUid}</small></div>
                <strong>{money(item.pricePkr)}</strong>
              </article>
            ))}
          </div>
          <div className="checkout-totals">
            <div><span>Subtotal</span><b>{money(subtotal)}</b></div>
            <div><span>Discount{coupon ? ` · ${coupon.code}` : ''}</span><b>− {money(discount)}</b></div>
            <div><span>Lahore Same-Day Delivery</span><b>FREE</b></div>
          </div>
          <div className="checkout-grand-total"><strong>TOTAL</strong><strong>{money(total)}</strong></div>
          <button className="button dark checkout-place-order" disabled={busy}>
            {busy ? 'PLACING ORDER…' : `PLACE ORDER (${money(total)})`}
          </button>
          <p className="checkout-sync-note">Order syncs with the FM Luxe showroom. We’ll contact you to confirm delivery.</p>
        </aside>
      </form>
    </main>
  );
}

function LockIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/></svg>;
}

function WhatsAppIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-label="WhatsApp"><path d="M20 11.5a8.2 8.2 0 0 1-12.2 7.1L4 20l1.4-3.6A8.2 8.2 0 1 1 20 11.5Z"/><path d="M8 8.2c.3-.5.6-.5.9-.5h.5c.2 0 .4.1.5.4l.7 1.6c.1.2.1.4-.1.6l-.5.6c-.2.2-.2.4 0 .7.6 1 1.4 1.7 2.4 2.2.2.1.4.1.6-.1l.7-.8c.2-.2.4-.2.6-.1l1.5.7c.3.1.4.3.4.5 0 .3-.2 1.1-.7 1.5-.4.4-1 .6-1.6.5-1-.1-2.2-.6-3.5-1.7-1.6-1.4-2.6-3.1-2.8-4.2-.2-.8.1-1.5.4-1.9Z"/></svg>;
}
