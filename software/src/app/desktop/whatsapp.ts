import type { OnlineOrderSummary } from '@fm-ims/shared';

export function normalizePkWhatsAppNumber(input: string): string | null {
  let digits = input.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0')) digits = `92${digits.slice(1)}`;
  else if (digits.startsWith('3')) digits = `92${digits}`;
  return /^92\d{10}$/.test(digits) ? digits : null;
}

export function buildCustomerWhatsAppMessage(order: OnlineOrderSummary): string {
  const lines = [
    `Assalamu alaikum ${order.customerName},`,
    `FM LUXE order #${order.orderNo} update`,
    `Status: ${order.status}`,
    `UIDs: ${order.items.map(item => item.itemUid).join(', ') || 'Unavailable'}`,
  ];
  if (order.status === 'DISPATCHED' && order.trackingNote) lines.push(`Courier / tracking: ${order.trackingNote}`);
  lines.push('Please reply here if you need any help.');
  return lines.join('\n');
}
