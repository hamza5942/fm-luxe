import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import './editorial.css';
import './icons.css';
import './product-detail.css';
import './size-guide.css';
import './cart-page.css';
import './checkout-page.css';
import './confirmation-page.css';
import './policy-page.css';
import { SiteShell } from './site';

export const metadata: Metadata = {
  title: 'FM Luxe — Pre-owned Footwear',
  description: 'Authenticity verified, one-of-one pre-owned footwear, curated in Lahore.',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <html lang="en"><body><SiteShell>{children}</SiteShell></body></html>;
}
