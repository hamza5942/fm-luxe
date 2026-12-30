CREATE TABLE IF NOT EXISTS item_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Older databases may already have this table without its name constraint.
CREATE UNIQUE INDEX IF NOT EXISTS item_categories_name_uidx ON item_categories(name);
INSERT INTO item_categories(name)
SELECT DISTINCT category FROM inventory_items WHERE NULLIF(trim(category),'') IS NOT NULL
ON CONFLICT(name) DO NOTHING;
CREATE TABLE IF NOT EXISTS app_settings (
  setting_key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by TEXT
);
CREATE TABLE IF NOT EXISTS online_sales_returns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_txn_id UUID NOT NULL UNIQUE,
  order_no TEXT NOT NULL REFERENCES store_orders(order_no),
  item_uid TEXT NOT NULL REFERENCES inventory_items(item_uid),
  resolution TEXT NOT NULL CHECK (resolution IN ('CASH','CREDIT','EXCHANGE','RETURN_TO_STOCK')),
  amount_pkr INTEGER NOT NULL DEFAULT 0 CHECK (amount_pkr >= 0),
  reason TEXT NOT NULL,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(order_no,item_uid)
);
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS image_urls TEXT[] NOT NULL DEFAULT '{}';
-- Some existing installations created sales_returns before idempotent core setup.
-- CREATE TABLE IF NOT EXISTS does not add later columns to those installations.
ALTER TABLE sales_returns ADD COLUMN IF NOT EXISTS client_txn_id UUID;
UPDATE sales_returns SET client_txn_id=gen_random_uuid() WHERE client_txn_id IS NULL;
ALTER TABLE sales_returns ALTER COLUMN client_txn_id SET DEFAULT gen_random_uuid();
ALTER TABLE sales_returns ALTER COLUMN client_txn_id SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS sales_returns_client_txn_id_uidx ON sales_returns(client_txn_id);
ALTER TABLE sales_returns ADD COLUMN IF NOT EXISTS resolution TEXT;
ALTER TABLE sales_returns ADD COLUMN IF NOT EXISTS amount_pkr INTEGER;
ALTER TABLE sales_returns ADD COLUMN IF NOT EXISTS created_by TEXT;
UPDATE sales_returns SET resolution=COALESCE(resolution,'RETURN_TO_STOCK'),amount_pkr=COALESCE(amount_pkr,0);
ALTER TABLE sales_returns ALTER COLUMN resolution SET DEFAULT 'RETURN_TO_STOCK';
ALTER TABLE sales_returns ALTER COLUMN resolution SET NOT NULL;
ALTER TABLE sales_returns ALTER COLUMN amount_pkr SET DEFAULT 0;
ALTER TABLE sales_returns ALTER COLUMN amount_pkr SET NOT NULL;
-- Legacy sales tables can predate the lifecycle status field. Historical rows
-- represent completed counter sales and must be eligible for return lookup.
ALTER TABLE sales ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'COMPLETED';
UPDATE sales SET status='COMPLETED' WHERE status IS NULL;
ALTER TABLE sales ALTER COLUMN status SET DEFAULT 'COMPLETED';
ALTER TABLE sales ALTER COLUMN status SET NOT NULL;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS receipt_number TEXT;
UPDATE sales SET receipt_number='FM-LEGACY-'||replace(id::text,'-','') WHERE receipt_number IS NULL;
ALTER TABLE sales ALTER COLUMN receipt_number SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS sales_receipt_number_uidx ON sales(receipt_number);
ALTER TABLE sales ADD COLUMN IF NOT EXISTS client_txn_id UUID;
UPDATE sales SET client_txn_id=gen_random_uuid() WHERE client_txn_id IS NULL;
ALTER TABLE sales ALTER COLUMN client_txn_id SET DEFAULT gen_random_uuid();
ALTER TABLE sales ALTER COLUMN client_txn_id SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS sales_client_txn_id_uidx ON sales(client_txn_id);
ALTER TABLE sales ADD COLUMN IF NOT EXISTS created_by TEXT;
ALTER TABLE stock_movements DROP CONSTRAINT IF EXISTS stock_movements_movement_type_check;
ALTER TABLE stock_movements ADD CONSTRAINT stock_movements_movement_type_check CHECK (movement_type IN
  ('PURCHASE_IN','SALE_OUT','SALE_RETURN','SALES_RETURN_IN','PURCHASE_RETURN','PURCHASE_RETURN_OUT','ADJUSTMENT','ONLINE_RESERVE','ONLINE_ORDER_OUT'));
