import { useEffect, useState } from 'react';
import { Printer, QrCode, RefreshCw, Save, ScanLine } from 'lucide-react';

type PrinterOption = { name: string; displayName: string; isDefault: boolean; status: number };
type Settings = { labelPrinter: string; receiptPrinter: string; purchasePrinter: string; receiptWidthMm: 58 | 80; scanThresholdMs: number };
const defaults: Settings = { labelPrinter: '', receiptPrinter: '', purchasePrinter: '', receiptWidthMm: 80, scanThresholdMs: 50 };
function parseScan(raw: string) {
  const value = raw.replace(/[\u0002\u0003\r\n]/g, '').trim();
  try { const json: unknown = JSON.parse(value); if (json && typeof json === 'object') { const record = json as Record<string, unknown>; return String(record.item_uid ?? record.itemUid ?? record.uid ?? record.sku ?? value).trim(); } } catch { /* Most scanners send a plain UID. */ }
  return value.replace(/^(?:uid|fm\s*luxe)\s*[:#-]?\s*/i, '').replace(/\s+/g, '').toUpperCase();
}

export function HardwareSettings({ onAction }: { onAction: (message: string) => void }) {
  const [settings, setSettings] = useState<Settings>(defaults);
  const [printers, setPrinters] = useState<PrinterOption[]>([]);
  const [rawScan, setRawScan] = useState('');
  const [parsed, setParsed] = useState('');
  const [scanMessage, setScanMessage] = useState('Scan a label and press Enter to verify the UID and current stock status.');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyPrint, setBusyPrint] = useState<'label' | 'receipt' | ''>('');
  const load = async () => {
    setLoading(true);
    try { setSettings(await window.fmIms.getHardwareSettings()); }
    catch (error) { onAction(error instanceof Error ? error.message : 'Could not load saved hardware settings.'); }
    try { setPrinters(await window.fmIms.listPrinters()); }
    catch (error) { setPrinters([]); onAction(error instanceof Error ? error.message : 'Could not load printers from Electron.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const save = async () => { setSaving(true); try { setSettings(await window.fmIms.saveHardwareSettings(settings)); onAction('Printer and scanner settings saved.'); } catch (error) { onAction(error instanceof Error ? error.message : 'Could not save hardware settings.'); } finally { setSaving(false); } };
  const testPrint = async (kind: 'label' | 'receipt') => { setBusyPrint(kind); try { await window.fmIms.saveHardwareSettings(settings); const result = await window.fmIms.testPrint(kind); onAction(result.warning ?? (result.mode === 'silent' ? `${kind === 'label' ? 'Label' : 'Receipt'} test sent to printer.` : 'Print preview opened. Choose a printer or Save as PDF.')); } catch (error) { onAction(error instanceof Error ? error.message : 'Print test failed.'); } finally { setBusyPrint(''); } };
  const verifyScan = async () => {
    const uid = parseScan(rawScan); setParsed(uid);
    if (!uid) { setScanMessage('No scan data received.'); return; }
    try { const item = await window.fmIms.lookupInventory(uid); setScanMessage(`${item.itemUid} · ${item.brand} ${item.model} · ${item.status.replaceAll('_', ' ')}`); }
    catch (error) { setScanMessage(error instanceof Error ? error.message : 'Item lookup failed.'); }
  };
  const printerSelect = (label: string, value: string, update: (value: string) => void) => <label className="hardware-field"><span>{label}</span><select value={value} onChange={event => update(event.target.value)}><option value="">System print preview / PDF</option>{printers.map(printer => <option key={printer.name} value={printer.name}>{printer.displayName || printer.name}{printer.isDefault ? ' · Default' : ''}</option>)}</select></label>;
  return <section className="hardware-settings-page">
    <header className="hardware-settings-head"><div><span>DEVICE WORKFLOWS</span><h2>Printer & Scanner Settings</h2><p>Choose a printer for each job. Leave it blank to open the system print dialog and Save as PDF.</p></div><button type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={14}/>{loading ? 'Checking…' : 'Refresh devices'}</button></header>
    <div className="hardware-settings-grid">
      <section className="hardware-settings-card"><header><QrCode size={18}/><div><h3>Label Printer</h3><p>QR stickers for 40 × 25 mm and 50 × 30 mm stock.</p></div></header>{printerSelect('DEFAULT LABEL PRINTER', settings.labelPrinter, labelPrinter => setSettings(current => ({ ...current, labelPrinter })))}<button type="button" className="hardware-test-button" disabled={busyPrint !== ''} onClick={() => void testPrint('label')}><Printer size={14}/>{busyPrint === 'label' ? 'Sending…' : 'Test label print'}</button></section>
      <section className="hardware-settings-card"><header><Printer size={18}/><div><h3>Receipt Printer</h3><p>Thermal slips for counter sales and online orders.</p></div></header>{printerSelect('DEFAULT RECEIPT PRINTER', settings.receiptPrinter, receiptPrinter => setSettings(current => ({ ...current, receiptPrinter })))}<label className="hardware-field"><span>RECEIPT PAPER WIDTH</span><select value={settings.receiptWidthMm} onChange={event => setSettings(current => ({ ...current, receiptWidthMm: Number(event.target.value) as 58 | 80 }))}><option value={58}>58 mm</option><option value={80}>80 mm</option></select></label><button type="button" className="hardware-test-button" disabled={busyPrint !== ''} onClick={() => void testPrint('receipt')}><Printer size={14}/>{busyPrint === 'receipt' ? 'Sending…' : 'Test receipt print'}</button></section>
      <section className="hardware-settings-card"><header><Printer size={18}/><div><h3>Purchase Record Printer</h3><p>A4 purchase receiving records.</p></div></header>{printerSelect('DEFAULT A4 PURCHASE PRINTER', settings.purchasePrinter, purchasePrinter => setSettings(current => ({ ...current, purchasePrinter })))}</section>
      <section className="hardware-settings-card"><header><ScanLine size={18}/><div><h3>USB / HID Scanner</h3><p>Keyboard wedge input with rapid scan detection.</p></div></header><label className="hardware-field"><span>MAXIMUM INTER-KEY DELAY (MS)</span><input type="number" min={20} max={200} value={settings.scanThresholdMs} onChange={event => setSettings(current => ({ ...current, scanThresholdMs: Math.max(20, Math.min(200, Number(event.target.value) || 50)) }))}/></label><label className="hardware-field"><span>TEST SCAN · RAW INPUT</span><input value={rawScan} onChange={event => setRawScan(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); void verifyScan(); } }} placeholder="Scan QR or barcode, then press Enter"/></label><div className="hardware-scan-result"><small>PARSED UID</small><b>{parsed || 'Waiting for scan'}</b><span>{scanMessage}</span></div></section>
    </div>
    <footer className="hardware-settings-footer"><span>{printers.length} printer{printers.length === 1 ? '' : 's'} detected{printers.length === 0 ? ' · system preview remains available' : ''}</span><button type="button" className="hardware-save-button" onClick={() => void save()} disabled={saving}><Save size={14}/>{saving ? 'Saving…' : 'Save settings'}</button></footer>
  </section>;
}
