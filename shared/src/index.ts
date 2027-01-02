import { z } from 'zod';

export const ProductStatus = z.enum(['active', 'draft', 'archived']);
export const InventoryMovementType = z.enum(['receive', 'sale', 'transfer', 'adjustment', 'return']);
export const SyncStatus = z.enum(['pending', 'synced', 'failed']);
export const UserRole = z.enum(['ADMIN', 'EMPLOYEE']);
export const StockStatus = z.enum(['IN_STOCK', 'RESERVED', 'SOLD', 'PENDING_VERIFICATION']);
export const StockUpdateSchema = z.object({
  type: z.literal('stock.update'),
  itemUid: z.string().min(1),
  status: StockStatus,
  updatedAt: z.string().datetime()
});
export type StockStatus = z.infer<typeof StockStatus>;
export type StockUpdate = z.infer<typeof StockUpdateSchema>;
export const OnlineOrderStatus = z.enum(['PENDING','PACKING','DISPATCHED','COMPLETED','CANCELLED','RETURNED']);
export type OnlineOrderStatus = z.infer<typeof OnlineOrderStatus>;
export const OnlineOrderSummarySchema = z.object({
  orderNo: z.string(), customerName: z.string(), phone: z.string(), email: z.string().nullable(), city: z.string(), address: z.string(), deliveryNotes: z.string().nullable(),
  subtotalPkr: z.number(), discountPkr: z.number(),
  paymentMethod: z.enum(['COD','RAAST']), paymentStatus: z.string(), totalPkr: z.number(),
  status: OnlineOrderStatus, trackingNote: z.string().nullable(), createdAt: z.string(), updatedAt: z.string().optional(),
  items: z.array(z.object({ itemUid: z.string(), brand: z.string(), model: z.string(), size: z.string(), conditionGrade: z.string().nullable(), pricePkr: z.number() }))
});
export type OnlineOrderSummary = z.infer<typeof OnlineOrderSummarySchema>;
export const InventoryCatalogItemSchema = z.object({
  itemUid: z.string(), sku: z.string(), brand: z.string(), model: z.string(),
  size: z.string(), color: z.string(), conditionGrade: z.string(),
  status: z.enum(['IN_STOCK', 'RESERVED', 'SOLD', 'PENDING_VERIFICATION', 'RETURNED', 'DAMAGED', 'QUARANTINED']),
  unitCostPkr: z.number().int().nonnegative(), pricePkr: z.number().int().nonnegative(),
  binLocation: z.string().nullable(), availableQuantity: z.number().int().nonnegative(), imageUrls: z.array(z.string()).optional()
});
export type InventoryCatalogItem = z.infer<typeof InventoryCatalogItemSchema>;

export const PurchaseRequestSchema = z.object({
  clientTxnId: z.string().uuid(),
  invoiceNo: z.string().trim().max(120).optional().default(''),
  godown: z.string().trim().max(120).optional().default('Lahore Showroom'),
  supplier: z.string().trim().min(1).max(160),
  supplierPhone: z.string().trim().max(40).optional().default(''),
  supplierInvoiceDate: z.string().date().nullable().optional().default(null),
  supplierAmountPkr: z.number().int().nonnegative().optional().default(0),
  grnNo: z.string().trim().max(120).optional().default(''),
  ntn: z.string().trim().max(40).optional().default(''),
  printBalance: z.boolean().optional().default(true),
  discountPercent: z.number().min(0).max(100).optional().default(0),
  flatDiscountPkr: z.number().int().nonnegative().optional().default(0),
  miscPkr: z.number().int().nonnegative().optional().default(0),
  sourceType: z.enum(['WHOLESALE','CONSIGNMENT','LOCAL_PICKUP']).optional().default('WHOLESALE'),
  paymentMethod: z.enum(['CASH','BANK_TRANSFER','CREDIT']).optional().default('CASH'),
  paidAmountPkr: z.number().int().nonnegative().optional().default(0),
  notes: z.string().trim().max(1000).optional().default(''),
  qcVerified: z.boolean().optional().default(false),
  invoiceRef: z.string().trim().min(1).max(120),
  arrivalDate: z.string().date().nullable(),
  freightCostPkr: z.number().int().nonnegative(),
  cleaningCostPkr: z.number().int().nonnegative(),
  items: z.array(z.object({
    itemUid: z.string().trim().regex(/^FM-LX-[A-Z0-9]{4}-[A-Z0-9]{3}$/i, 'UID must use the FM-LX-XXXX-XXX format'), sku: z.string().trim().min(1).max(100),
    brand: z.string().trim().min(1).max(100), model: z.string().trim().min(1).max(160),
    size: z.string().trim().min(1).max(24), color: z.string().trim().min(1).max(60),
    conditionGrade: z.string().trim().min(1).max(40), unitCostPkr: z.number().int().nonnegative(),
    pricePkr: z.number().int().nonnegative(), binLocation: z.string().trim().max(80).nullable(),
    existingItem: z.boolean().optional().default(false), quantity: z.literal(1).optional().default(1),
    discountPercent: z.number().min(0).max(100).optional().default(0),
    discountPkr: z.number().int().nonnegative().optional().default(0),
    alias: z.string().trim().max(160).optional().default(''),
    category: z.string().trim().max(100).optional().default(''),
    classSilhouette: z.string().trim().max(120).optional().default(''),
    active: z.boolean().optional().default(true)
  })).min(1).max(200).refine(items => new Set(items.map(item => item.itemUid)).size === items.length, 'Item UIDs must be unique in a purchase')
});
export type PurchaseRequest = z.infer<typeof PurchaseRequestSchema>;
export interface PurchaseRecord { purchaseId: string; supplier: string; invoiceRef: string; arrivalDate: string | null; itemUid: string; brand: string; model: string; size: string; conditionGrade: string; unitCostPkr: number; totalCostPkr: number; createdAt: string }
export const ItemMasterRequestSchema = z.object({
  itemUid: z.string().trim().regex(/^FM-LX-[A-Z0-9]{4}-[A-Z0-9]{3}$/i).optional().or(z.literal('')),
  sku: z.string().trim().min(1).max(100), model: z.string().trim().min(1).max(160),
  brand: z.string().trim().min(1).max(100), category: z.string().trim().min(1).max(100),
  classSilhouette: z.string().trim().max(120).optional().default(''),
  size: z.string().trim().min(1).max(24), color: z.string().trim().max(60).optional().default(''),
  conditionGrade: z.enum(['A+ • Like New','A • Excellent','B • Very Good']),
  unitCostPkr: z.number().int().nonnegative(), pricePkr: z.number().int().nonnegative(),
  saleDiscountPercent: z.number().min(0).max(100).optional().default(0),
  alias: z.string().trim().max(160).optional().default(''), supplier: z.string().trim().max(160).optional().default(''),
  active: z.boolean().optional().default(true),
  status: z.enum(['IN_STOCK','RESERVED','SOLD','RETURNED','DAMAGED','QUARANTINED']).optional().default('IN_STOCK'),
  binLocation: z.string().trim().max(80).nullable().optional().default(null)
});
export type ItemMasterRequest = z.infer<typeof ItemMasterRequestSchema>;
export interface PurchaseVoucher {
  purchase_no: string; created_at: string; supplier_name: string; supplier_phone: string | null; source_type: string;
  payment_method: string; payment_status: string; notes: string | null; total_cost_pkr: number; paid_amount_pkr: number;
  balance_due_pkr: number; qc_verified_by: string | null;
  items: Array<{ uid: string; brand: string; model: string; eur_size: string; condition_grade: string; cost_pkr: number; retail_price_pkr: number }>;
}
export const PurchaseReturnRequestSchema = z.object({
  clientTxnId: z.string().uuid(), purchaseId: z.string().uuid(), debitNoteRef: z.string().trim().max(120).nullable(),
  reason: z.string().trim().min(1).max(300),
  items: z.array(z.object({ itemUid: z.string().trim().min(1), debitValuePkr: z.number().int().nonnegative(), reason: z.string().trim().min(1).max(300) })).min(1).max(200)
    .refine(items => new Set(items.map(item => item.itemUid)).size === items.length, 'Item UIDs must be unique in a return')
});
export type PurchaseReturnRequest = z.infer<typeof PurchaseReturnRequestSchema>;
export interface PurchaseReturnRecord { returnId: string; purchaseId: string; supplier: string; debitNoteRef: string | null; totalCreditPkr: number; reason: string; itemUid: string; brand: string; model: string; size: string; debitValuePkr: number; createdAt: string }
export const SalesReturnRequestSchema = z.object({
  clientTxnId: z.string().uuid(), itemUid: z.string().trim().min(1),
  resolution: z.enum(['CASH', 'CREDIT', 'EXCHANGE', 'RETURN_TO_STOCK']),
  amountPkr: z.number().int().nonnegative(), reason: z.string().trim().min(1).max(300)
});
export type SalesReturnRequest = z.infer<typeof SalesReturnRequestSchema>;
export interface SalesReturnRecord { returnId: string; receiptNumber: string; itemUid: string; brand: string; model: string; size: string; resolution: string; amountPkr: number; reason: string; createdAt: string }

export const ProductSchema = z.object({
  id: z.string().uuid(), sku: z.string().min(1), name: z.string().min(1),
  size: z.string().min(1), color: z.string().min(1), quantity: z.number().int().nonnegative(),
  price: z.number().nonnegative(), status: ProductStatus
});
export type Product = z.infer<typeof ProductSchema>;

export const InventoryMovementSchema = z.object({
  id: z.string().uuid(), productId: z.string().uuid(), type: InventoryMovementType,
  quantity: z.number().int(), note: z.string().optional(), createdAt: z.string().datetime()
});
export type InventoryMovement = z.infer<typeof InventoryMovementSchema>;

export interface ProductQrPayload { v: 1; type: 'product'; sku: string; size: string; color: string }
export interface ReceiptLine { sku: string; name: string; quantity: number; unitPrice: number }
export interface ReceiptPayload { receiptNumber: string; createdAt: string; lines: ReceiptLine[]; total: number; currency: string }

export const CompleteSaleRequestSchema = z.object({
  client_txn_id: z.string().uuid(),
  items: z.array(z.object({
    itemUid: z.string().min(1), name: z.string().min(1), size: z.string().min(1),
    unitPricePkr: z.number().int().nonnegative(), quantity: z.number().int().min(1).max(99).default(1)
  })).min(1).refine(items => new Set(items.map(item => item.itemUid)).size === items.length, 'Each item UID can appear only once in a sale'),
  discountPercent: z.number().min(0).max(100),
  customerName: z.string().trim().max(160).optional(),
  customerPhone: z.string().trim().max(40).optional(),
  couponCode: z.string().trim().max(48).optional(),
  paymentMethod: z.enum(['CASH', 'CREDIT']),
  cashReceivedPkr: z.number().int().nonnegative().default(0),
  changeDuePkr: z.number().int().nonnegative().default(0)
}).superRefine((sale, context) => {
  const subtotal = sale.items.reduce((sum, item) => sum + item.unitPricePkr * item.quantity, 0);
  const total = subtotal - Math.round(subtotal * sale.discountPercent / 100);
  if (sale.paymentMethod === 'CASH' && sale.cashReceivedPkr < total) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['cashReceivedPkr'], message: 'Cash received must cover the sale total' });
  }
  const expectedChange = sale.paymentMethod === 'CASH' ? sale.cashReceivedPkr - total : 0;
  if (sale.changeDuePkr !== expectedChange) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['changeDuePkr'], message: 'Change due does not match cash received and sale total' });
  }
});
export type CompleteSaleRequest = z.infer<typeof CompleteSaleRequestSchema>;

export interface SaleReceiptMetadata {
  receiptNumber: string;
  client_txn_id: string;
  paymentMethod: 'CASH' | 'CREDIT';
  cashReceivedPkr: number;
  changeDuePkr: number;
  paymentStatus: 'PAID' | 'PAY_LATER_BALANCE_DUE';
  customerName: string | null;
  customerPhone: string | null;
  couponCode: string | null;
  subtotalPkr: number;
  discountPercent: number;
  discountPkr: number;
  totalPkr: number;
  balanceDuePkr: number;
  createdAt: string;
  lines: Array<{ itemUid: string; name: string; size: string; quantity: number; unitPricePkr: number; lineTotalPkr: number }>;
}

export const SyncMutationSchema = z.object({ id: z.string().uuid(), kind: z.string(), payload: z.unknown(), createdAt: z.string().datetime() });
export type SyncMutation = z.infer<typeof SyncMutationSchema>;
