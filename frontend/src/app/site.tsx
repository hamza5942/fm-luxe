'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type Item = { itemUid: string; sku?: string; brand: string; model: string; size: string; color?: string; conditionGrade?: string; status: 'IN_STOCK'|'RESERVED'|'SOLD'|'PENDING_VERIFICATION'; pricePkr: number; imageUrls?: string[] };
export type Hold = { item: Item; token: string; expiresAt: number };
export type Order = { orderNo: string; city: string; subtotalPkr:number; discountPkr:number; totalPkr:number; status:'PENDING'|'PACKING'|'DISPATCHED'|'COMPLETED'|'CANCELLED'|'RETURNED'; trackingNote?:string|null; createdAt:string; updatedAt?:string; items:Item[] };
export const API = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:4100').replace(/\/$/, '');
const supportNumber = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '').replace(/\D/g,'');
export const SUPPORT_URL = supportNumber ? `https://wa.me/${supportNumber}` : '/info#contact';
export function getStoreSessionId(){let id=localStorage.getItem('fm-store-session');if(!id){id=crypto.randomUUID();localStorage.setItem('fm-store-session',id)}return id}
type Coupon={code:string;discountPercent:number};
const StoreContext = createContext<{items:Item[]; holds:Hold[]; coupon:Coupon|null; applyCoupon:(code:string,subtotal:number)=>Promise<void>; removeCoupon:()=>void; clearBag:()=>void; remove:(token:string)=>void; add:(item:Item)=>Promise<void>; refresh:()=>void}>({items:[],holds:[],coupon:null,applyCoupon:async()=>{},removeCoupon:()=>{},clearBag:()=>{},remove:()=>{},add:async()=>{},refresh:()=>{}});
export const useStore=()=>useContext(StoreContext);
export const money=(value:number)=>`PKR ${new Intl.NumberFormat('en-PK',{maximumFractionDigits:0}).format(value||0)}`;

export function SiteShell({children}:{children:ReactNode}) {
  const pathname=usePathname();
  const [items,setItems]=useState<Item[]>([]); const [holds,setHolds]=useState<Hold[]>([]); const [coupon,setCoupon]=useState<Coupon|null>(null); const [ready,setReady]=useState(false);
  const refresh=useCallback(()=>{fetch(`${API}/api/public/catalog`).then(r=>{if(!r.ok)throw new Error();return r.json() as Promise<Item[]>}).then(setItems).catch(()=>setItems([]))},[]);
  useEffect(()=>{try{setHolds(JSON.parse(localStorage.getItem('fm-holds')||'[]'));setCoupon(JSON.parse(localStorage.getItem('fm-coupon')||'null'))}catch{} setReady(true);refresh();const timer=setInterval(refresh,45000);let socket:WebSocket|undefined;let reconnectTimer=0;let delay=800;let active=true;const connect=()=>{if(!active)return;socket=new WebSocket(`${API.replace(/^http/,'ws')}/ws/stock`);socket.onopen=()=>{delay=800};socket.onmessage=e=>{try{const v=JSON.parse(String(e.data));const uid=v.uid||v.itemUid;const status=v.status;if((v.type==='item:status_changed'||v.type==='stock.update')&&uid&&['IN_STOCK','RESERVED','SOLD','PENDING_VERIFICATION'].includes(status)){setItems(old=>old.map(i=>i.itemUid===uid?{...i,status}:i));setHolds(old=>old.map(h=>h.item.itemUid===uid?{...h,item:{...h.item,status}}:h))}if(v.type==='order:created'||v.type==='order:updated')window.dispatchEvent(new CustomEvent('fm:order-event',{detail:v}))}catch{}};socket.onclose=()=>{if(active){reconnectTimer=window.setTimeout(connect,delay);delay=Math.min(delay*2,12000)}};socket.onerror=()=>socket?.close()};connect();return()=>{active=false;clearInterval(timer);clearTimeout(reconnectTimer);socket?.close()}},[refresh]);
  useEffect(()=>{if(ready){localStorage.setItem('fm-holds',JSON.stringify(holds));localStorage.setItem('fm-coupon',JSON.stringify(coupon))}},[holds,coupon,ready]);
  const remove=useCallback((token:string)=>{setHolds(old=>old.filter(h=>h.token!==token));fetch(`${API}/api/store/reservations/${token}`,{method:'DELETE'}).catch(()=>{})},[]);
  const add=useCallback(async(item:Item)=>{
    const existing=holds.find(hold=>hold.item.itemUid===item.itemUid&&hold.expiresAt>Date.now());
    if(existing)return;
    let response:Response;
    try{response=await fetch(`${API}/api/reservations`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({uid:item.itemUid,sessionId:getStoreSessionId()})})}
    catch{throw new Error(`Cannot reach FM Luxe API at ${API}. Start the backend with npm run dev:api.`)}
    const data=await response.json().catch(()=>null) as {token?:string;expiresAt?:string;error?:string;message?:string}|null;
    if(!response.ok){
      const detail=data?.message||data?.error;
      if(response.status===404)throw new Error(`The API at ${API} does not have the storefront reservation route. Stop the old backend process, then run npm run dev:api.`);
      throw new Error(detail==='ITEM_UNAVAILABLE'?'This pair has just been reserved or sold. Please choose another pair.':detail||`Reservation failed (HTTP ${response.status}).`);
    }
    if(!data?.token||!data.expiresAt)throw new Error('The API returned an incomplete reservation. Restart the current backend and try again.');
    setHolds(old=>[...old.filter(hold=>hold.item.itemUid!==item.itemUid),{item:{...item,status:'RESERVED'},token:data.token!,expiresAt:new Date(data.expiresAt!).getTime()}]);
    setItems(old=>old.map(i=>i.itemUid===item.itemUid?{...i,status:'RESERVED'}:i))
  },[holds]);
  const applyCoupon=useCallback(async(code:string,subtotal:number)=>{const r=await fetch(`${API}/api/store/coupons/validate`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code,subtotalPkr:subtotal})});const data=await r.json();if(!r.ok)throw new Error(data.error||'COUPON_INVALID');setCoupon({code:data.code,discountPercent:data.discountPercent})},[]);
  const removeCoupon=useCallback(()=>setCoupon(null),[]);
  const clearBag=useCallback(()=>{setHolds([]);setCoupon(null)},[]);
  const value=useMemo(()=>({items,holds,coupon,applyCoupon,removeCoupon,clearBag,remove,add,refresh}),[items,holds,coupon,applyCoupon,removeCoupon,clearBag,remove,add,refresh]);
  return <StoreContext.Provider value={value}><header className={`nav glass-nav ${pathname==='/'?'home-nav':''}`}><div className="nav-inner"><Link href="/" className="logo"><img src="/logo.png" alt="" /><span className="logo-wordmark"><b>FM LUXE</b><small>PRE-OWNED FOOTWEAR</small></span></Link><nav aria-label="Primary navigation"><Link href="/shop" aria-current={pathname==='/shop'?'page':undefined}>Shop</Link><Link href="/shop?sort=new">New Drops</Link><Link href="/size-guide" aria-current={pathname==='/size-guide'?'page':undefined}>Size Guide</Link><Link href="/info" aria-current={pathname==='/info'?'page':undefined}>Info</Link><Link href="/info#contact">Contact</Link></nav><div className="navtools"><form action="/shop"><HeaderIcon kind="search"/><input name="q" aria-label="Search footwear" placeholder="Search pairs, EUR size..." /></form><Link aria-label="Client account" href="/info#contact"><HeaderIcon kind="person"/></Link><Link aria-label={`Shopping bag, ${holds.length} items`} className="bag-link" href="/cart"><HeaderIcon kind="bag"/><b>{holds.length}</b></Link></div><button className="menu-toggle" aria-label="Menu" onClick={()=>document.querySelector('.nav nav')?.classList.toggle('nav-open')}>☰</button></div></header>{pathname!=='/'&&<div className="nav-spacer"/>}{children}<footer className="footer"><div className="footer-top"><section><b>FM LUXE</b><p>Curated 1-of-1 luxury pre-owned footwear showroom in Gulberg III, Lahore, Pakistan.</p></section><section><b>LAHORE SHOWROOM</b><p>12:00 PM – 9:00 PM Daily</p><Link href="/info#contact">WhatsApp Concierge Support →</Link></section><nav aria-label="Footer navigation"><b>QUICK LINKS</b><div><Link href="/shop">Shop</Link><Link href="/size-guide">Size Guide</Link><Link href="/info">Info</Link><Link href="/info#contact">Contact</Link></div></nav></div><div className="footer-bottom"><span>© {new Date().getFullYear()} FM LUXE Lahore · fmluxe.com</span><span>All pairs 1-of-1 & authenticated in-house</span></div></footer></StoreContext.Provider>;
}

function HeaderIcon({kind}:{kind:'search'|'person'|'bag'}) {
  if(kind==='search')return <svg className="header-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg>;
  if(kind==='person')return <svg className="header-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="7.5" r="3.4"/><path d="M5.4 21v-1.2a6.6 6.6 0 0 1 13.2 0V21"/></svg>;
  return <svg className="header-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5.5 8h13l1 13h-15l1-13Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>;
}

export function ProductPhoto({item,index=0}:{item?:Item;index?:number}) { const src=item?.imageUrls?.[index]||item?.imageUrls?.[0]; return <div className={`product-photo photo-${index%4}`} role="img" aria-label={`${item?.brand||'Curated'} ${item?.model||'footwear'} studio view`}>{src?<img className="catalog-image" src={src} alt={`${item?.brand||''} ${item?.model||'footwear'} view ${index+1}`}/>:<><span className="photo-kicker">FM LUXE · CURATED</span><div className="shoe-shape"><i/><b/><em/></div></>}</div> }
export function Badge({status}:{status:Item['status']}) { return <span className={`badge ${status.toLowerCase()}`}>{status==='IN_STOCK'?'IN STOCK':status}</span> }
export function Card({item}:{item:Item}) { return <article className="product-card"><Link href={`/product/${encodeURIComponent(item.itemUid)}`} className="card-photo"><ProductPhoto item={item}/><Badge status={item.status}/></Link><div className="card-meta"><div><span className="eyebrow">{item.brand}</span><h3><Link href={`/product/${encodeURIComponent(item.itemUid)}`}>{item.model}</Link></h3><p>EUR {item.size} <span>·</span> Grade {item.conditionGrade||'A'}</p></div><strong>{money(item.pricePkr)}</strong></div></article> }
export function Countdown({until}:{until:number}) { const [now,setNow]=useState(Date.now()); useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(id)},[]);const seconds=Math.max(0,Math.floor((until-now)/1000));return <b>{String(Math.floor(seconds/60)).padStart(2,'0')}:{String(seconds%60).padStart(2,'0')}</b> }
