import Database from 'better-sqlite3';
import { Pool } from 'pg';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { CompleteSaleRequest, SaleReceiptMetadata, SyncMutation } from '@fm-ims/shared';

let sharedPool: Pool | undefined;
export function createPostgresPool(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('DATABASE_URL is required');
  if (!sharedPool) {
    const sslEnabled = /^(1|true|require)$/i.test(process.env.PG_SSL ?? process.env.DB_SSL ?? process.env.DATABASE_SSL ?? 'false');
    sharedPool = new Pool({
      connectionString,
      max: 20,
      ssl: sslEnabled ? { rejectUnauthorized: !/^(0|false)$/i.test(process.env.PG_SSL_REJECT_UNAUTHORIZED ?? 'true') } : undefined,
    });
  }
  return sharedPool;
}

export async function closePostgresPool(): Promise<void> {
  if (sharedPool) { const pool = sharedPool; sharedPool = undefined; await pool.end(); }
}

export async function runPostgresMigrations(pool = createPostgresPool()): Promise<void> {
  for (const filename of ['001_initial.sql', '002_core.sql', '003_stock_reserved.sql', '004_sale_cash.sql', '005_purchase_cost_breakdown.sql', '006_sales_metadata.sql', '007_stock_movement_quantity_delta.sql', '008_storefront.sql', '009_online_order_sync.sql', '010_inventory_inspection_notes.sql', '011_stock_ledger_inventory_fk.sql', '012_sale_item_unique.sql', '013_order_status_lifecycle.sql', '015_purchase_vouchers.sql', '016_admin_operations.sql', '017_restore_uuid_id_defaults.sql', '018_purchase_item_master_web.sql']) {
    const migrationUrl = new URL(`../migrations/${filename}`, import.meta.url);
    await pool.query(await readFile(fileURLToPath(migrationUrl), 'utf8'));
  }
}

/** Durable local outbox for mutations made while the desktop is offline. */
export class OfflineQueue {
  private readonly db: Database.Database;
  constructor(filename: string) {
    this.db = new Database(filename);
    this.db.pragma('journal_mode = WAL');
    this.db.exec(`CREATE TABLE IF NOT EXISTS offline_queue (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL, payload TEXT NOT NULL,
      created_at TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending', last_error TEXT
    )`);
    this.ensureQueueColumns();
  }
  private ensureQueueColumns(): void {
    const columns = this.db.prepare('PRAGMA table_info(offline_queue)').all() as Array<{ name: string }>;
    if (!columns.some(column => column.name === 'status')) this.db.exec("ALTER TABLE offline_queue ADD COLUMN status TEXT NOT NULL DEFAULT 'pending'");
    if (!columns.some(column => column.name === 'last_error')) this.db.exec('ALTER TABLE offline_queue ADD COLUMN last_error TEXT');
  }
  enqueue(mutation: SyncMutation): void {
    this.db.prepare('INSERT INTO offline_queue (id, kind, payload, created_at) VALUES (?, ?, ?, ?)')
      .run(mutation.id, mutation.kind, JSON.stringify(mutation.payload), mutation.createdAt);
  }
  pending(limit = 100): SyncMutation[] {
    const rows = this.db.prepare("SELECT id, kind, payload, created_at FROM offline_queue WHERE status='pending' ORDER BY created_at,rowid LIMIT ?").all(limit) as Array<{id:string;kind:string;payload:string;created_at:string}>;
    return rows.map(row => ({ id: row.id, kind: row.kind, payload: JSON.parse(row.payload) as unknown, createdAt: row.created_at }));
  }
  acknowledge(ids: string[]): void {
    const remove = this.db.prepare('DELETE FROM offline_queue WHERE id = ?');
    this.db.transaction((entries: string[]) => entries.forEach(id => remove.run(id)))(ids);
  }
  markConflict(id: string, status: 'ALREADY_SOLD' | 'STATUS_MISMATCH', detail: string): void {
    this.db.prepare("UPDATE offline_queue SET status='conflict', last_error=?, attempts=attempts+1 WHERE id=? AND status='pending'").run(`${status}: ${detail}`, id);
  }
  conflicts(): Array<{ id: string; status: string; detail: string }> {
    const rows = this.db.prepare("SELECT id,last_error FROM offline_queue WHERE status='conflict' ORDER BY created_at,rowid").all() as Array<{ id: string; last_error: string | null }>;
    return rows.map(row => ({ id: row.id, status: row.last_error?.split(':',1)[0] ?? 'STATUS_MISMATCH', detail: row.last_error ?? 'Sync conflict' }));
  }
  close(): void { this.db.close(); }
}

/** Local transaction journal and outbox. Receipt and SALE_OUT are committed together. */
export class CheckoutStore {
  private readonly db: Database.Database;
  constructor(filename: string) {
    this.db = new Database(filename);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.db.exec(`CREATE TABLE IF NOT EXISTS offline_queue (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL, payload TEXT NOT NULL,
      created_at TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending', last_error TEXT
    );
    CREATE TABLE IF NOT EXISTS sale_receipts (
      client_txn_id TEXT PRIMARY KEY, receipt_number TEXT NOT NULL UNIQUE,
      metadata TEXT NOT NULL, created_at TEXT NOT NULL
    );`);
    this.ensureQueueColumns();
  }

  private ensureQueueColumns(): void {
    const columns = this.db.prepare('PRAGMA table_info(offline_queue)').all() as Array<{ name: string }>;
    if (!columns.some(column => column.name === 'status')) this.db.exec("ALTER TABLE offline_queue ADD COLUMN status TEXT NOT NULL DEFAULT 'pending'");
    if (!columns.some(column => column.name === 'last_error')) this.db.exec('ALTER TABLE offline_queue ADD COLUMN last_error TEXT');
  }

  completeSale(request: CompleteSaleRequest): SaleReceiptMetadata {
    const commit = this.db.transaction((): SaleReceiptMetadata => {
      const existing = this.db.prepare('SELECT metadata FROM sale_receipts WHERE client_txn_id = ?').get(request.client_txn_id) as { metadata: string } | undefined;
      if (existing) return JSON.parse(existing.metadata) as SaleReceiptMetadata;

      const subtotalPkr = request.items.reduce((sum, item) => sum + item.unitPricePkr * item.quantity, 0);
      const discountPkr = Math.round(subtotalPkr * request.discountPercent / 100);
      const createdAt = new Date().toISOString();
      const receipt: SaleReceiptMetadata = {
        receiptNumber: `FM-${createdAt.slice(0, 10).replaceAll('-', '')}-${request.client_txn_id.slice(0, 10).toUpperCase()}`,
        client_txn_id: request.client_txn_id,
        paymentMethod: request.paymentMethod,
        paymentStatus: request.paymentMethod === 'CREDIT' ? 'PAY_LATER_BALANCE_DUE' : 'PAID',
        cashReceivedPkr: request.cashReceivedPkr,
        changeDuePkr: request.changeDuePkr,
        customerName: request.customerName?.trim() || null,
        customerPhone: request.customerPhone?.trim() || null,
        couponCode: request.couponCode?.trim().toUpperCase() || null,
        subtotalPkr,
        discountPercent: request.discountPercent,
        discountPkr,
        totalPkr: subtotalPkr - discountPkr,
        balanceDuePkr: request.paymentMethod === 'CREDIT' ? subtotalPkr - discountPkr : 0,
        createdAt,
        lines: request.items.map(item => ({ ...item, lineTotalPkr: item.unitPricePkr * item.quantity }))
      };
      const mutation: SyncMutation = {
        id: request.client_txn_id,
        kind: 'SALE_OUT',
        payload: { movement_type: 'SALE_OUT', receipt },
        createdAt
      };
      this.db.prepare('INSERT INTO sale_receipts (client_txn_id, receipt_number, metadata, created_at) VALUES (?, ?, ?, ?)')
        .run(request.client_txn_id, receipt.receiptNumber, JSON.stringify(receipt), createdAt);
      this.db.prepare('INSERT INTO offline_queue (id, kind, payload, created_at) VALUES (?, ?, ?, ?)')
        .run(mutation.id, mutation.kind, JSON.stringify(mutation.payload), mutation.createdAt);
      return receipt;
    });
    return commit();
  }

  pending(limit = 100): SyncMutation[] {
    const rows = this.db.prepare("SELECT id, kind, payload, created_at FROM offline_queue WHERE status='pending' ORDER BY created_at,rowid LIMIT ?").all(limit) as Array<{id:string;kind:string;payload:string;created_at:string}>;
    return rows.map(row => ({ id: row.id, kind: row.kind, payload: JSON.parse(row.payload) as unknown, createdAt: row.created_at }));
  }

  acknowledge(ids: string[]): void {
    const remove = this.db.prepare('DELETE FROM offline_queue WHERE id = ?');
    this.db.transaction((entries: string[]) => entries.forEach(id => remove.run(id)))(ids);
  }

  markConflict(id: string, status: 'ALREADY_SOLD' | 'STATUS_MISMATCH', detail: string): void {
    this.db.prepare("UPDATE offline_queue SET status='conflict', last_error=?, attempts=attempts+1 WHERE id=? AND status='pending'").run(`${status}: ${detail}`, id);
  }

  conflicts(): Array<{ id: string; status: string; detail: string }> {
    const rows = this.db.prepare("SELECT id,last_error FROM offline_queue WHERE status='conflict' ORDER BY created_at,rowid").all() as Array<{ id: string; last_error: string | null }>;
    return rows.map(row => ({ id: row.id, status: row.last_error?.split(':',1)[0] ?? 'STATUS_MISMATCH', detail: row.last_error ?? 'Sync conflict' }));
  }

  close(): void { this.db.close(); }
}
