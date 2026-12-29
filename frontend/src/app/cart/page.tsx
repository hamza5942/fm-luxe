'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useStore, ProductPhoto, Countdown, money } from '../site';

export default function Cart() {
  const { holds, remove, coupon, applyCoupon, removeCoupon } = useStore();
  const subtotal = holds.reduce((sum, hold) => sum + hold.item.pricePkr, 0);
  const discount = Math.round(subtotal * (coupon?.discountPercent || 0) / 100);
  const soon = holds.reduce((expires, hold) => Math.min(expires, hold.expiresAt), Infinity);

  return (
    <main className="page-wrap cart-page">
      <div className="cart-title-row">
        <div>
          <span className="eyebrow">YOUR SELECTION</span>
          <h1>Your Bag <small>({holds.length} {holds.length === 1 ? 'item' : 'items'})</small></h1>
        </div>
        <Link className="cart-continue-top" href="/shop">Continue shopping <span aria-hidden="true">↗</span></Link>
      </div>

      {holds.length === 0 ? (
        <div className="cart-empty glass-panel">
          <span className="cart-empty-icon" aria-hidden="true"><BagIcon /></span>
          <span className="eyebrow">YOUR BAG IS WAITING</span>
          <h2>Find a pair that feels like yours.</h2>
          <p>Every pair is individually inspected and available only once.</p>
          <Link className="button dark" href="/shop">EXPLORE FOOTWEAR <span aria-hidden="true">↗</span></Link>
        </div>
      ) : (
        <div className="cart-layout">
          <section className="cart-items" aria-label="Reserved items">
            <div className="hold-banner">
              <span className="hold-clock" aria-hidden="true"><ClockIcon /></span>
              <span>Items reserved for <strong><Countdown until={soon} /></strong> — complete checkout to secure your 1-of-1 pairs.</span>
            </div>

            {holds.map(({ item, token }) => (
              <article className="cart-item glass-panel" key={token}>
                <Link className="cart-image" href={`/product/${encodeURIComponent(item.itemUid)}`} aria-label={`View ${item.brand} ${item.model}`}>
                  <ProductPhoto item={item} />
                </Link>
                <div className="cart-description">
                  <span className="cart-brand">{item.brand}</span>
                  <h2><Link href={`/product/${encodeURIComponent(item.itemUid)}`}>{item.model}</Link></h2>
                  <p>EUR {item.size} <i /> Grade {item.conditionGrade || 'A'} <i /> UID: {item.itemUid}</p>
                  <span className="cart-reserved"><span aria-hidden="true" /> 1 OF 1 <i>·</i> RESERVED</span>
                </div>
                <div className="cart-price">
                  <strong>{money(item.pricePkr)}</strong>
                  <button className="cart-remove" onClick={() => remove(token)} aria-label={`Remove ${item.model} from bag`}>
                    <TrashIcon /> Remove
                  </button>
                </div>
              </article>
            ))}
          </section>

          <aside className="cart-summary glass-panel">
            <h2>ORDER SUMMARY</h2>
            <Coupon subtotal={subtotal} applied={coupon} apply={applyCoupon} clear={removeCoupon} />
            <div className="cart-summary-lines">
              <div><span>Subtotal</span><b>{money(subtotal)}</b></div>
              <div><span>Discount{coupon ? ` · ${coupon.code}` : ''}</span><b>− {money(discount)}</b></div>
              <div><span>Lahore Dispatch / Delivery</span><span className="cart-delivery">Calculated at checkout</span></div>
            </div>
            <div className="cart-total"><strong>TOTAL</strong><strong>{money(subtotal - discount)}</strong></div>
            <Link className="button dark cart-checkout" href="/checkout">PROCEED TO CHECKOUT <span aria-hidden="true">→</span></Link>
            <Link className="cart-continue" href="/shop"><span aria-hidden="true">←</span> Continue Shopping</Link>
          </aside>
        </div>
      )}
    </main>
  );
}

function Coupon({ subtotal, applied, apply, clear }: {
  subtotal: number;
  applied: { code: string; discountPercent: number } | null;
  apply: (code: string, subtotal: number) => Promise<void>;
  clear: () => void;
}) {
  const [value, setValue] = useState(applied?.code || '');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    try {
      await apply(value, subtotal);
      setNotice('Coupon applied');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Unable to apply this coupon');
    } finally {
      setBusy(false);
    }
  }

  return <div className="cart-coupon-wrap">
    <form className="cart-coupon" onSubmit={event => { event.preventDefault(); void submit(); }}>
      <input aria-label="Coupon code" placeholder="Coupon Code" value={value} onChange={event => setValue(event.target.value)} />
      {applied
        ? <button type="button" onClick={() => { clear(); setValue(''); setNotice(''); }}>Remove</button>
        : <button type="submit" disabled={busy || !value.trim()}>{busy ? 'Applying…' : 'Apply'}</button>}
    </form>
    {notice && <p className="cart-coupon-note" role="status">{notice}</p>}
  </div>;
}

function ClockIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="13" r="8.5"/><path d="M12 8v5l3 2M9 2h6M12 2v2M18.5 5.5 20 4"/></svg>;
}

function TrashIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-.8 13H6.8L6 7m4 4v5m4-5v5"/></svg>;
}

function BagIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 8h16l1 13H3L4 8Z"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/></svg>;
}
