'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

const sizeRows = [
  { eur: 39, uk: '5.5', us: '6.5', cm: '24.5' },
  { eur: 40, uk: '6.5', us: '7.5', cm: '25.2' },
  { eur: 41, uk: '7.5', us: '8.5', cm: '26.0' },
  { eur: 42, uk: '8.0', us: '9.0', cm: '26.7' },
  { eur: 43, uk: '9.0', us: '10.0', cm: '27.5' },
  { eur: 44, uk: '10.0', us: '11.0', cm: '28.2' },
  { eur: 45, uk: '11.0', us: '12.0', cm: '29.0' },
];

export default function SizeGuide() {
  const [selected, setSelected] = useState(42);
  useEffect(()=>{const hintedSize=Number(new URLSearchParams(location.search).get('size'));if(sizeRows.some(row=>row.eur===hintedSize))setSelected(hintedSize)},[]);
  return <main className="page-wrap size-guide-page">
    <header className="size-guide-heading"><span className="size-guide-kicker">FIND YOUR FIT</span><h1>Footwear Size Guide</h1><p>Find your exact fit across European, UK, US, and centimeter measurements for our 1-of-1 pairs.</p></header>
    <div className="size-guide-grid">
      <section className="size-chart-card">
        <div className="size-card-heading"><h2>MEASUREMENT CONVERSION</h2><p>Standard international footwear sizing chart</p></div>
        <div className="size-table-wrap"><table className="size-table"><thead><tr><th>EUR</th><th>UK</th><th>US</th><th>FOOT LENGTH (CM)</th></tr></thead><tbody>{sizeRows.map(row=><tr key={row.eur} className={selected===row.eur?'selected-size':''}><td><button onClick={()=>setSelected(row.eur)} aria-label={`Select EUR size ${row.eur}`} aria-pressed={selected===row.eur}>{row.eur}</button></td><td>{row.uk}</td><td>{row.us}</td><td>{row.cm} cm</td></tr>)}</tbody></table></div>
        <p className="size-chart-footnote">Sizes may vary slightly by brand. Contact the showroom for specific insole measurements.</p>
      </section>
      <aside className="size-guide-side">
        <section className="measure-card"><div className="size-card-heading"><h2>How to Measure</h2><p>Follow these 3 simple steps for an accurate fit:</p></div><div className="measure-content"><ol><li>Place foot flat on paper against a wall</li><li>Mark from heel to the tip of your longest toe</li><li>Measure distance in cm and match to the chart</li></ol><FootRuler/></div></section>
        <section className="fit-card"><div className="size-card-heading"><h2>Fit & Return Note</h2><p>Pre-owned fine leather conforms gently over time to the wearer’s foot. Each listing notes brand-specific sizing when applicable.</p></div><div className="return-note"><ReturnIcon/><div><b>4-Day Return Guarantee</b><p>Enjoy unworn size exchanges or store credit within 4 days of delivery.</p></div></div><Link className="size-shop-button" href={`/shop?size=${selected}`}>SHOP BY YOUR SIZE <SizeArrow/></Link></section>
      </aside>
    </div>
  </main>;
}

function FootRuler() { return <svg className="foot-ruler" viewBox="0 0 270 190" fill="none" aria-labelledby="foot-ruler-title" role="img"><title id="foot-ruler-title">Measure heel to toe on a ruler</title><path d="M42 132c-6-6-12-14-11-22 1-7 9-10 18-8 12 3 20 9 35 7 19-2 42-20 61-31 22-13 30-33 34-53l5-21h29l-3 54c-1 14 6 28 17 37 10 9 13 23 7 37H42Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M28 136h220M32 136v12m14-12v7m14-7v12m14-12v7m14-7v12m14-12v7m14-7v12m14-12v7m14-7v12m14-12v7m14-7v12m14-12v7m14-7v12m14-12v7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/><path d="M31 163h214m-8-6 8 6-8 6m-198-12-8 6 8 6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/><path d="M29 92v68m218-71v71" stroke="currentColor" strokeWidth="1.2" strokeDasharray="4 5"/><text x="84" y="184" fill="currentColor" fontSize="13" fontFamily="Inter, sans-serif">Heel-to-Toe (cm)</text></svg> }
function ReturnIcon(){return <svg className="size-return-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 11a8 8 0 1 1 2.3 5.7"/><path d="M4 5.5V11h5.5"/></svg>}
function SizeArrow(){return <svg className="size-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 18 18 6M7 6h11v11"/></svg>}
