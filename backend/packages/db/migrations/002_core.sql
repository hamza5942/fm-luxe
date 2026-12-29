CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('ADMIN','EMPLOYEE')),
  full_name TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS inventory_items (
  item_uid TEXT PRIMARY KEY,
  product_id TEXT,
  sku TEXT NOT NULL,
  brand TEXT NOT NULL,
  model TEXT NOT NULL,
  size TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '',
  condition_grade TEXT NOT NULL DEFAULT 'UNRATED',
  status TEXT NOT NULL DEFAULT 'IN_STOCK' CHECK (status IN ('IN_STOCK','SOLD','RETURNED','DAMAGED','QUARANTINED')),
  unit_cost_pkr INTEGER NOT NULL DEFAULT 0 CHECK (unit_cost_pkr >= 0),
  price_pkr INTEGER NOT NULL CHECK (price_pkr >= 0),
  bin_location TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
UPDATE users SET active = is_active;

ALTER TABLE products ADD COLUMN IF NOT EXISTS sku TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS name TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS size TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS color TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS quantity INTEGER NOT NULL DEFAULT 0;
ALTER TABLE products ADD COLUMN IF NOT EXISTS price NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE products ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE products ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE products ADD COLUMN IF NOT EXISTS brand TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS model TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS eur_size NUMERIC;
ALTER TABLE products ADD COLUMN IF NOT EXISTS base_price_pkr NUMERIC(12,2) NOT NULL DEFAULT 0;
UPDATE products SET
  sku = CASE WHEN sku = '' THEN 'LEGACY-' || id::text ELSE sku END,
  name = CASE WHEN name = '' THEN COALESCE(NULLIF(concat_ws(' ', brand, model), ''), sku) ELSE name END,
  size = CASE WHEN size = '' THEN COALESCE(eur_size::text, '') ELSE size END,
  price = CASE WHEN price = 0 THEN base_price_pkr ELSE price END;
CREATE UNIQUE INDEX IF NOT EXISTS products_sku_compat_idx ON products(sku);

ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS sku TEXT NOT NULL DEFAULT '';
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS brand TEXT NOT NULL DEFAULT '';
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS model TEXT NOT NULL DEFAULT '';
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS size TEXT NOT NULL DEFAULT '';
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS color TEXT NOT NULL DEFAULT '';
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS condition_grade TEXT NOT NULL DEFAULT 'UNRATED';
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS unit_cost_pkr INTEGER NOT NULL DEFAULT 0;
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS price_pkr INTEGER NOT NULL DEFAULT 0;
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS sale_price_pkr NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS bin_location TEXT;
UPDATE inventory_items i SET
  sku = CASE WHEN i.sku = '' THEN COALESCE(NULLIF(p.sku, ''), 'LEGACY-' || i.item_uid) ELSE i.sku END,
  brand = CASE WHEN i.brand = '' THEN p.brand ELSE i.brand END,
  model = CASE WHEN i.model = '' THEN COALESCE(NULLIF(p.model, ''), p.name) ELSE i.model END,
  size = CASE WHEN i.size = '' THEN COALESCE(NULLIF(p.eur_size::text, ''), p.size) ELSE i.size END,
  color = CASE WHEN i.color = '' THEN p.color ELSE i.color END,
  price_pkr = CASE WHEN i.price_pkr = 0 THEN COALESCE(NULLIF(i.sale_price_pkr, 0)::integer, round(p.price)::integer, 0) ELSE i.price_pkr END
FROM products p WHERE i.product_id::text = p.id::text;
CREATE UNIQUE INDEX IF NOT EXISTS inventory_items_uid_compat_idx ON inventory_items(item_uid);
CREATE INDEX IF NOT EXISTS inventory_items_status_idx ON inventory_items(status, brand, size);

CREATE TABLE IF NOT EXISTS stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_txn_id UUID NOT NULL UNIQUE,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('PURCHASE_IN','SALE_OUT','SALE_RETURN','PURCHASE_RETURN','ADJUSTMENT')),
  item_uid TEXT REFERENCES inventory_items(item_uid),
  quantity_delta INTEGER NOT NULL,
  reference_id TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS stock_movements_created_idx ON stock_movements(created_at DESC);
CREATE OR REPLACE FUNCTION reject_stock_movement_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'stock_movements is append-only'; END;
$$;
DROP TRIGGER IF EXISTS stock_movements_append_only ON stock_movements;
CREATE TRIGGER stock_movements_append_only BEFORE UPDATE OR DELETE ON stock_movements
FOR EACH ROW EXECUTE FUNCTION reject_stock_movement_mutation();

CREATE TABLE IF NOT EXISTS purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_txn_id UUID NOT NULL UNIQUE,
  supplier TEXT NOT NULL,
  invoice_ref TEXT NOT NULL,
  arrival_date DATE,
  total_cost_pkr INTEGER NOT NULL DEFAULT 0 CHECK (total_cost_pkr >= 0),
  status TEXT NOT NULL DEFAULT 'RECEIVED' CHECK (status IN ('DRAFT','RECEIVED','CANCELLED')),
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS purchase_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id UUID NOT NULL REFERENCES purchases(id),
  item_uid TEXT NOT NULL UNIQUE REFERENCES inventory_items(item_uid),
  unit_cost_pkr INTEGER NOT NULL CHECK (unit_cost_pkr >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS purchase_returns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_txn_id UUID NOT NULL UNIQUE,
  purchase_id UUID REFERENCES purchases(id),
  supplier TEXT NOT NULL,
  debit_note_ref TEXT,
  total_credit_pkr INTEGER NOT NULL DEFAULT 0 CHECK (total_credit_pkr >= 0),
  reason TEXT NOT NULL,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS purchase_return_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_return_id UUID NOT NULL REFERENCES purchase_returns(id),
  item_uid TEXT NOT NULL REFERENCES inventory_items(item_uid),
  debit_value_pkr INTEGER NOT NULL CHECK (debit_value_pkr >= 0),
  reason TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_txn_id UUID NOT NULL UNIQUE,
  receipt_number TEXT NOT NULL UNIQUE,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('CASH','CREDIT')),
  subtotal_pkr INTEGER NOT NULL CHECK (subtotal_pkr >= 0),
  discount_percent NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (discount_percent BETWEEN 0 AND 100),
  discount_pkr INTEGER NOT NULL DEFAULT 0 CHECK (discount_pkr >= 0),
  coupon_code TEXT,
  total_pkr INTEGER NOT NULL CHECK (total_pkr >= 0),
  customer_name TEXT,
  customer_phone TEXT,
  status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('COMPLETED','VOIDED','RETURNED')),
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sale_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id UUID NOT NULL REFERENCES sales(id),
  item_uid TEXT NOT NULL REFERENCES inventory_items(item_uid),
  item_name TEXT NOT NULL,
  size TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity = 1),
  unit_price_pkr INTEGER NOT NULL CHECK (unit_price_pkr >= 0),
  UNIQUE (sale_id, item_uid)
);
CREATE INDEX IF NOT EXISTS sale_items_item_uid_idx ON sale_items(item_uid);
CREATE TABLE IF NOT EXISTS sales_returns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_txn_id UUID NOT NULL UNIQUE,
  sale_id UUID NOT NULL REFERENCES sales(id),
  item_uid TEXT NOT NULL REFERENCES inventory_items(item_uid),
  resolution TEXT NOT NULL CHECK (resolution IN ('CASH','CREDIT','EXCHANGE','RETURN_TO_STOCK')),
  amount_pkr INTEGER NOT NULL CHECK (amount_pkr >= 0),
  reason TEXT NOT NULL,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (sale_id, item_uid)
);

CREATE TABLE IF NOT EXISTS label_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_txn_id UUID NOT NULL UNIQUE,
  profile TEXT NOT NULL,
  item_uids TEXT[] NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sync_mutations (
  id UUID PRIMARY KEY,
  kind TEXT NOT NULL,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  synced_at TIMESTAMPTZ
);
