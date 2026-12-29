import QRCode from 'qrcode';
import type { ProductQrPayload, ReceiptPayload } from '@fm-ims/shared';

export interface LabelProfile { id: string; name: string; widthMm: number; heightMm: number; dpi: 203 | 300 | 600; barcode: 'qr' | 'code128' }
export const labelProfiles: LabelProfile[] = [
  { id: 'shoe-box-50x30', name: 'Shoe box · 50 × 30 mm', widthMm: 50, heightMm: 30, dpi: 203, barcode: 'qr' },
  { id: 'shelf-40x25', name: 'Shelf · 40 × 25 mm', widthMm: 40, heightMm: 25, dpi: 203, barcode: 'code128' }
];
export interface LabelPrinter { print(imageDataUrl: string, profile: LabelProfile): Promise<void> }
export async function printProductLabel(payload: ProductQrPayload, profile: LabelProfile, printer: LabelPrinter) {
  const image = await QRCode.toDataURL(JSON.stringify(payload), { margin: 1, errorCorrectionLevel: 'M' });
  return printer.print(image, profile);
}

export interface EscPosTransport { write(data: Uint8Array): Promise<void> }
const encoder = new TextEncoder();
/** ESC/POS receipt text driver. A transport is supplied by the host OS/printer adapter. */
export class EscPosReceiptDriver {
  constructor(private readonly transport: EscPosTransport) {}
  async print(receipt: ReceiptPayload): Promise<void> {
    const lines = [ '\x1b@', '\x1ba\x01', 'FM LUXE', 'INVENTORY RECEIPT', `#${receipt.receiptNumber}`, '\x1ba\x00', '-'.repeat(32),
      ...receipt.lines.map(line => `${line.quantity} x ${line.name}\n  ${line.sku}  ${(line.quantity * line.unitPrice).toFixed(2)}`),
      '-'.repeat(32), `TOTAL ${receipt.currency} ${receipt.total.toFixed(2)}`, '\nThank you', '\n\n\n', '\x1dV\x00' ];
    await this.transport.write(encoder.encode(lines.join('\n')));
  }
}
