import { z } from 'zod';
export declare const ProductStatus: z.ZodEnum<["active", "draft", "archived"]>;
export declare const InventoryMovementType: z.ZodEnum<["receive", "sale", "transfer", "adjustment", "return"]>;
export declare const SyncStatus: z.ZodEnum<["pending", "synced", "failed"]>;
export declare const ProductSchema: z.ZodObject<{
    id: z.ZodString;
    sku: z.ZodString;
    name: z.ZodString;
    size: z.ZodString;
    color: z.ZodString;
    quantity: z.ZodNumber;
    price: z.ZodNumber;
    status: z.ZodEnum<["active", "draft", "archived"]>;
}, "strip", z.ZodTypeAny, {
    id: string;
    sku: string;
    name: string;
    size: string;
    color: string;
    quantity: number;
    price: number;
    status: "active" | "draft" | "archived";
}, {
    id: string;
    sku: string;
    name: string;
    size: string;
    color: string;
    quantity: number;
    price: number;
    status: "active" | "draft" | "archived";
}>;
export type Product = z.infer<typeof ProductSchema>;
export declare const InventoryMovementSchema: z.ZodObject<{
    id: z.ZodString;
    productId: z.ZodString;
    type: z.ZodEnum<["receive", "sale", "transfer", "adjustment", "return"]>;
    quantity: z.ZodNumber;
    note: z.ZodOptional<z.ZodString>;
    createdAt: z.ZodString;
}, "strip", z.ZodTypeAny, {
    id: string;
    quantity: number;
    type: "receive" | "sale" | "transfer" | "adjustment" | "return";
    productId: string;
    createdAt: string;
    note?: string | undefined;
}, {
    id: string;
    quantity: number;
    type: "receive" | "sale" | "transfer" | "adjustment" | "return";
    productId: string;
    createdAt: string;
    note?: string | undefined;
}>;
export type InventoryMovement = z.infer<typeof InventoryMovementSchema>;
export interface ProductQrPayload {
    v: 1;
    type: 'product';
    sku: string;
    size: string;
    color: string;
}
export interface ReceiptLine {
    sku: string;
    name: string;
    quantity: number;
    unitPrice: number;
}
export interface ReceiptPayload {
    receiptNumber: string;
    createdAt: string;
    lines: ReceiptLine[];
    total: number;
    currency: string;
}
export declare const SyncMutationSchema: z.ZodObject<{
    id: z.ZodString;
    kind: z.ZodString;
    payload: z.ZodUnknown;
    createdAt: z.ZodString;
}, "strip", z.ZodTypeAny, {
    id: string;
    createdAt: string;
    kind: string;
    payload?: unknown;
}, {
    id: string;
    createdAt: string;
    kind: string;
    payload?: unknown;
}>;
export type SyncMutation = z.infer<typeof SyncMutationSchema>;
