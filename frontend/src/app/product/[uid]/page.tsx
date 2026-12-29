'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ProductPhoto, money, useStore } from '../../site';

export default function Product() {
  const { uid } = useParams<{ uid: string }>();
  const { items, add } = useStore();
  const item = items.find(product => product.itemUid === decodeURIComponent(uid));
  const [view, setView] = useState(0);
  const [message, setMessage] = useState('');

  if (!item) return <main className="page-wrap product-not-found"><div className="empty-state"><span>PAIR NOT FOUND</span><p>This pair may have left the collection.</p><Link className="text-link" href="/shop">Return to the collection <ProductArrow/></Link></div></main>;

  return <main className="page-wrap product-detail-page">
    <nav className="product-crumb" aria-label="Breadcrumb"><Link href="/shop">Shop</Link><span>/</span><span>{item.brand}</span><span>/</span><b>{item.model}</b></nav>
    <div className="product-detail-grid">
      <section className="product-gallery" aria-label="Product gallery">
        <div className="product-gallery-main"><ProductPhoto item={item} index={view}/><span className="product-gallery-index">0{view+1} / 04</span></div>
        <div className="product-thumbnails">{[0,1,2,3].map(index=><button type="button" onClick={()=>setView(index)} className={view===index?'is-active':''} aria-label={`Show product view ${index+1}`} aria-pressed={view===index} key={index}><ProductPhoto item={item} index={index}/></button>)}</div>
      </section>
      <section className="product-info-glass">
        <span className="product-brand">{item.brand}</span>
        <h1>{item.model}</h1>
        <div className="product-badges"><span className="product-uid">UID: {item.itemUid}</span><span className={`product-live ${item.status.toLowerCase()}`}><i/>{item.status==='IN_STOCK'?'IN STOCK — 1 OF 1':item.status}</span></div>
        <strong className="product-detail-price">{money(item.pricePkr)}</strong>
        <div className="product-size"><span>EUR SIZE</span><b>{item.size}</b><p>One pair available in this exact size.</p><Link href="/size-guide">Size Guide & Measurements <ProductArrow/></Link></div>
        <div className="product-condition"><b>Grade {item.conditionGrade||'A'} <span>·</span> Individually inspected</b><p>Visible wear and condition are reviewed by our showroom team before listing.</p></div>
        <button className="product-add-button" disabled={item.status!=='IN_STOCK'} onClick={()=>add(item).then(()=>{setMessage('Reserved for 15 minutes.');location.href='/cart'}).catch(error=>setMessage(error instanceof Error?error.message:'Could not reserve this pair.'))}><ProductBag/> {item.status==='IN_STOCK'?'ADD TO BAG':'CURRENTLY UNAVAILABLE'}</button>
        <p className="product-hold-copy">Reserves this pair for 15 minutes in your bag.</p>
        {message&&<p className="product-feedback" role="status">{message}</p>}
        <div className="product-accordions"><details><summary><span className="accordion-plus"/><span><b>Authenticity Guarantee</b><small>Carefully checked by our in-house team</small></span></summary><p>Every pair is reviewed by our team for materials, construction and identifying details before it joins the collection.</p></details><details><summary><span className="accordion-plus"/><span><b>Shipping & Lahore Dispatch</b><small>Carefully packed from our Lahore showroom</small></span></summary><p>Delivery timing and charges are confirmed with you when your order is placed.</p></details><details><summary><span className="accordion-plus"/><span><b>Returns & Exchanges</b><small>Review our policy before placing an order</small></span></summary><p>See our <Link href="/info#returns">returns and exchange policy</Link> or contact the showroom if you need help.</p></details></div>
      </section>
    </div>
  </main>;
}

function ProductArrow(){return <svg className="product-inline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h13M12 5l7 7-7 7"/></svg>}
function ProductBag(){return <svg className="product-bag-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5.5 8h13l1 13h-15l1-13Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>}
