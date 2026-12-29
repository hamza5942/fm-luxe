import { z } from "zod";
export const ProductStatus = z.enum(["active", "draft", "archived"]);
export const InventoryMovementType = z.enum([
  "receive",
  "sale",
  "transfer",
  "adjustment",
  "return",
]);
export const SyncStatus = z.enum(["pending", "synced", "failed"]);
export const ProductSchema = z.object({
  id: z.string().uuid(),
  sku: z.string().min(1),
  name: z.string().min(1),
  size: z.string().min(1),
  color: z.string().min(1),
  quantity: z.number().int().nonnegative(),
  price: z.number().nonnegative(),
  status: ProductStatus,
});
export const InventoryMovementSchema = z.object({
  id: z.string().uuid(),
  productId: z.string().uuid(),
  type: InventoryMovementType,
  quantity: z.number().int(),
  note: z.string().optional(),
  createdAt: z.string().datetime(),
});
export const SyncMutationSchema = z.object({
  id: z.string().uuid(),
  kind: z.string(),
  payload: z.unknown(),
  createdAt: z.string().datetime(),
});
//# sourceMappingURL=index.js.map
