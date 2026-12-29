export type WhatsAppTrackingDetails = {
  orderNo: string;
  itemUids: string[];
  status: string;
  city: string;
  trackingUrl: string;
};

export function buildWhatsAppTrackingUrl({ orderNo, itemUids, status, city, trackingUrl }: WhatsAppTrackingDetails): string {
  const phone = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '';
  if (!/^92\d{10}$/.test(phone)) return '/info#contact';

  const message = [
    `FM LUXE order tracking: #${orderNo}`,
    `UIDs: ${itemUids.length ? itemUids.join(', ') : 'Unavailable'}`,
    `Status: ${status}`,
    `City: ${city}`,
    `Track order: ${trackingUrl}`,
  ].join('\n');

  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}
