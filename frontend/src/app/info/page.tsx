'use client';

import { useState, type FormEvent } from 'react';
import { SUPPORT_URL } from '../site';

const tabs = [
  ['grading', 'Authenticity & Grading'],
  ['shipping', 'Shipping & Dispatch'],
  ['returns', 'Returns & Exchanges'],
  ['contact', 'Contact Showroom'],
];

export default function Info() {
  const [sent, setSent] = useState(false);

  function sendInquiry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name') || '').trim();
    const phone = String(form.get('phone') || '').trim();
    const message = String(form.get('message') || '').trim();
    const text = `FM Luxe showroom inquiry\nName: ${name}\nPhone / WhatsApp: ${phone}\nMessage: ${message}`;
    const destination = SUPPORT_URL.startsWith('https://')
      ? `${SUPPORT_URL}?text=${encodeURIComponent(text)}`
      : `mailto:contact@fmluxe.com?subject=${encodeURIComponent('FM Luxe showroom inquiry')}&body=${encodeURIComponent(text)}`;
    window.open(destination, '_blank', 'noopener,noreferrer');
    setSent(true);
  }

  return (
    <main className="page-wrap policy-page">
      <header className="policy-heading">
        <span className="eyebrow">FM LUXE · LAHORE</span>
        <h1>Policies &amp; Showroom Information</h1>
        <p>Everything you need to know about grading, authenticity, dispatch, and contacting our Lahore team.</p>
      </header>

      <nav className="policy-tabs" aria-label="Policy sections">
        {tabs.map(([id, label], index) => <a className={index === 0 ? 'selected' : ''} href={`#${id}`} key={id}>{label}</a>)}
      </nav>

      <div className="policy-layout">
        <div className="policy-main-column">
          <section id="grading" className="policy-card policy-grading">
            <h2>Condition Grading Scale</h2>
            <p className="policy-subtitle">Our standard 1-of-1 footwear condition grading</p>
            <div className="grade-table-wrap">
              <table className="policy-grade-table">
                <tbody>
                  <tr><th scope="row">Grade A+ <span>· Like New</span></th><td>Virtually unworn, original structure intact, negligible to zero wear.</td></tr>
                  <tr><th scope="row">Grade A <span>· Excellent</span></th><td>Minor surface signs, light sole wear, immaculate uppers.</td></tr>
                  <tr><th scope="row">Grade B <span>· Very Good</span></th><td>Gentle signs of wear, light creasing, fully structural with ample life.</td></tr>
                </tbody>
              </table>
            </div>
          </section>

          <section id="authenticity" className="policy-card policy-copy-card">
            <h2>Authenticity Guarantee</h2>
            <p className="policy-subtitle">100% Genuine Certified</p>
            <p>Every pair undergoes in-house inspection before it is listed. We review construction, brand details, stitching, materials, and serial markings, and reject items that do not meet our authenticity checks.</p>
          </section>

          <section id="shipping" className="policy-card policy-copy-card">
            <h2>Shipping &amp; Returns</h2>
            <p className="policy-subtitle">Dispatch &amp; Exchange Summary</p>
            <ul className="policy-list">
              <li><b>Lahore Dispatch:</b> Same-day showroom dispatch, with local delivery timing confirmed after order placement.</li>
              <li><b>Nationwide Delivery:</b> Delivery timing and courier details are confirmed by the showroom for your address.</li>
              <li id="returns"><b>4-Day Return Guarantee:</b> Unworn exchanges or store credit can be requested within 4 days of delivery. Contact the showroom to arrange an inspection.</li>
            </ul>
          </section>
        </div>

        <aside id="contact" className="policy-contact-card">
          <h2>Contact &amp; Showroom</h2>
          <div className="showroom-fact"><LocationIcon/><div><b>Showroom Address</b><p>Plot 18-C, Commercial Area, Phase 5, DHA, Lahore, Pakistan</p></div></div>
          <div className="showroom-fact"><ClockIcon/><div><b>Operating Hours</b><p>12:00 PM — 9:00 PM Daily</p></div></div>
          <div className="showroom-contact-actions">
            <a className="button dark policy-whatsapp" href={SUPPORT_URL} target={SUPPORT_URL.startsWith('https://') ? '_blank' : undefined} rel="noreferrer"><WhatsAppIcon/> Message on WhatsApp</a>
            <a className="policy-email" href="mailto:contact@fmluxe.com">Email: contact@fmluxe.com</a>
          </div>
          <div className="policy-inquiry">
            <h3>QUICK INQUIRY</h3>
            <form onSubmit={sendInquiry}>
              <div className="inquiry-two-fields">
                <label>Full Name<input name="name" placeholder="Enter your name" autoComplete="name" required/></label>
                <label>Phone / WhatsApp<input name="phone" type="tel" placeholder="+92 300 1234567" autoComplete="tel" required/></label>
              </div>
              <label>Message<textarea name="message" placeholder="How can we assist you with sizing, authenticity, or visits?" rows={4} required/></label>
              <button className="button dark" type="submit">SEND INQUIRY <span aria-hidden="true">↗</span></button>
              {sent && <p className="inquiry-status" role="status">Your message is ready to send in a new tab.</p>}
            </form>
          </div>
        </aside>
      </div>
    </main>
  );
}

function LocationIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.3"/></svg>;
}

function ClockIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/></svg>;
}

function WhatsAppIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 11.5a8.2 8.2 0 0 1-12.2 7.1L4 20l1.4-3.6A8.2 8.2 0 1 1 20 11.5Z"/><path d="M8 8.2c.3-.5.6-.5.9-.5h.5c.2 0 .4.1.5.4l.7 1.6c.1.2.1.4-.1.6l-.5.6c-.2.2-.2.4 0 .7.6 1 1.4 1.7 2.4 2.2.2.1.4.1.6-.1l.7-.8c.2-.2.4-.2.6-.1l1.5.7c.3.1.4.3.4.5 0 .3-.2 1.1-.7 1.5-.4.4-1 .6-1.6.5-1-.1-2.2-.6-3.5-1.7-1.6-1.4-2.6-3.1-2.8-4.2-.2-.8.1-1.5.4-1.9Z"/></svg>;
}
