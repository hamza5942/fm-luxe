import Link from 'next/link';
import { API, ProductPhoto, money, type Item } from './site';

const studioImage = '/images/sneakers/grey-navy-running-sneaker.jpeg';
const silhouettes = [
  { title: 'Everyday Sneakers', note: 'Easy pairs for daily wear', size: 'EUR 39–45', image: '/images/sneakers/cream-casual-sneaker.jpeg' },
  { title: 'Running & Joggers', note: 'Comfortable, sport-ready styles', size: 'EUR 39–45', image: '/images/sneakers/navy-cream-jogger.jpeg' },
  { title: 'Casual Trainers', note: 'Relaxed colours and versatile fits', size: 'EUR 39–45', image: '/images/sneakers/olive-running-sneaker.jpeg' },
];
const emptyShowcase = [
  { image: '/images/sneakers/cream-casual-sneaker.jpeg', title: 'Clean everyday sneakers', alt: 'Cream casual sneakers' },
  { image: '/images/sneakers/navy-cream-jogger.jpeg', title: 'Comfort joggers', alt: 'Navy and cream running joggers' },
  { image: '/images/sneakers/olive-running-sneaker.jpeg', title: 'Casual runners', alt: 'Olive casual running sneakers' },
  { image: '/images/sneakers/tan-casual-chukka.jpeg', title: 'Relaxed casual pairs', alt: 'Tan casual shoes' },
];

async function catalog(): Promise<Item[]> {
  try { const response = await fetch(`${API}/api/public/catalog`, { next: { revalidate: 30 } }); return response.ok ? response.json() : []; }
  catch { return []; }
}

export default async function Home() {
  const arrivals = (await catalog()).filter(item => item.status === 'IN_STOCK').slice(0, 4);
  return <main id="top" className="editorial-home">
    <section className="home-hero"><div className="home-hero-copy"><span className="home-kicker">AUTHENTIC · CURATED · 1-OF-1</span><h1>Casual Sneakers, Picked for You</h1><p>Discover individually inspected sneakers, joggers, and casual shoes. Every pair is graded, photographed, and available as a one-of-one find.</p><div className="home-actions"><Link className="home-primary" href="/shop">EXPLORE DROPS <HomeIcon kind="arrow"/></Link><Link href="#grading" className="home-secondary">How Grading Works <HomeIcon kind="arrow"/></Link></div></div><div className="home-hero-image"><img src={studioImage} alt="Grey and navy casual running sneakers"/></div></section>
    <section id="trust" className="home-trust"><div className="trust-item"><HomeIcon kind="verified"/><div><h2>AUTHENTICITY VERIFIED</h2><p>14-point material, stitching & serial check.</p></div></div><div className="trust-item"><HomeIcon kind="sparkle"/><div><h2>GRADED CONDITION</h2><p>Honest Grade A+, A & B outsole scoring.</p></div></div><div className="trust-item"><HomeIcon kind="return"/><div><h2>RETURN GUARANTEE</h2><p>7-Day Unworn Exchange with tags intact.</p></div></div><div className="trust-item"><HomeIcon kind="delivery"/><div><h2>LAHORE DISPATCH</h2><p>Same-day Lahore courier & nationwide COD.</p></div></div></section>
    <section id="arrivals" className="home-section"><div className="home-section-head"><div><h2>FEATURED ARRIVALS</h2><p>Freshly authenticated 1-of-1 drops · Only one of each size available</p></div><Link href="/shop">VIEW FULL ARCHIVE <HomeIcon kind="arrow"/></Link></div>{arrivals.length?<div className="home-arrivals">{arrivals.map(item=><ArrivalCard key={item.itemUid} item={item}/>)}</div>:<><div className="editorial-showcase">{emptyShowcase.map((piece,i)=><Link href="/shop" className={`showcase-piece showcase-piece-${i+1}`} key={piece.title}><img src={piece.image} alt={piece.alt}/><span>{piece.title}</span><i><HomeIcon kind="arrow"/></i></Link>)}</div><div className="showcase-note"><span>THE NEXT DROP</span><p>New one-of-one pairs appear here as they are added to the collection.</p><Link href="/shop">Browse available pairs <HomeIcon kind="arrow"/></Link></div></>}</section>
    <section id="silhouettes" className="home-section home-silhouettes"><div className="home-section-head"><div><h2>SHOP BY STYLE</h2><p>Explore casual sneakers and joggers across European sizing.</p></div></div><div className="silhouette-grid">{silhouettes.map(category=><Link href="/shop" className="silhouette-card" key={category.title}><div className="silhouette-photo"><img src={category.image} alt={`Curated ${category.title.toLowerCase()}`}/><i><HomeIcon kind="arrow"/></i></div><div className="silhouette-copy"><div><h3>{category.title}</h3><p>{category.note}</p></div><span>{category.size}</span></div></Link>)}</div></section>
    <section id="grading" className="home-section home-grading"><div className="grading-copy"><div><span className="home-kicker">TRANSPARENT STANDARDS</span><h2>Inside Our Grading</h2></div><div className="grade-table"><div><b>Grade A+ <small>(Like New)</small></b><p>Unworn or tried on indoors only. Zero outsole wear, crisp uppers, and original box or dust bags included.</p></div><div><b>Grade A <small>(Excellent)</small></b><p>Lightly worn 1–3 times. Minimal heel or sole scuffing, supple leather with negligible creasing.</p></div><div><b>Grade B <small>(Very Good)</small></b><p>Honest everyday patina with 80%+ outsole life remaining. Professionally conditioned and sanitized in studio.</p></div></div></div><article className="promise-card"><HomeIcon kind="verified"/><h3>Return Guarantee & Authenticity Promise</h3><p>Try your 1-of-1 pair indoors on clean carpet. If the fit isn’t right, return or exchange within 7 days of Lahore or nationwide delivery.</p><ul><li><span><HomeIcon kind="check"/></span> Unworn outsole inspection upon return</li><li><span><HomeIcon kind="check"/></span> Original FM Luxe security tags & packaging intact</li><li><span><HomeIcon kind="check"/></span> 7-day unworn exchange or instant store credit</li></ul><Link href="/info">READ FULL POLICY <HomeIcon kind="arrow"/></Link></article></section>
  </main>;
}

function ArrivalCard({item}:{item:Item}) { return <article className="arrival-card"><Link href={`/product/${encodeURIComponent(item.itemUid)}`} className="arrival-photo"><ProductPhoto item={item}/></Link><div className="arrival-details"><div className="arrival-brand"><span>{item.brand}</span><span className="arrival-stock">IN STOCK</span></div><Link href={`/product/${encodeURIComponent(item.itemUid)}`} className="arrival-name">{item.model}</Link><div className="arrival-size">EUR {item.size}<span>•</span>Grade {item.conditionGrade||'A'}</div><div className="arrival-price"><b>{money(item.pricePkr)}</b><Link href={`/product/${encodeURIComponent(item.itemUid)}`}>VIEW ITEM</Link></div></div></article> }

function HomeIcon({kind}:{kind:'arrow'|'verified'|'sparkle'|'return'|'delivery'|'check'}) {
  const common={className:`home-icon ${kind==='verified'?'home-icon-large':''}`,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:'1.6',strokeLinecap:'round' as const,strokeLinejoin:'round' as const,'aria-hidden':true as const};
  if(kind==='arrow')return <svg {...common}><path d="M5 12h13M12 5l7 7-7 7"/></svg>;
  if(kind==='verified')return <svg {...common}><path d="M12 3 20 6v5.5c0 4.6-3.2 7.8-8 9.5-4.8-1.7-8-4.9-8-9.5V6l8-3Z"/><path d="m8.5 11.8 2.2 2.2 4.8-5"/></svg>;
  if(kind==='sparkle')return <svg {...common}><path d="m12 3 1.8 6.2L20 11l-6.2 1.8L12 19l-1.8-6.2L4 11l6.2-1.8L12 3Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z"/></svg>;
  if(kind==='return')return <svg {...common}><path d="M3.8 11a8.2 8.2 0 1 1 2.4 6"/><path d="M3.5 5.5v5.8h5.8M12 7v5l3.2 2"/></svg>;
  if(kind==='delivery')return <svg {...common}><path d="m3 12 18-8-6.8 17-3.1-6-8.1-3Z"/><path d="m11.1 15 4.4-5"/></svg>;
  return <svg {...common}><path d="m5 12 4.5 4.5L19 7"/></svg>;
}
