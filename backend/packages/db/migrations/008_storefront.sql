ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS image_urls JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS store_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_token UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  item_uid TEXT NOT NULL REFERENCES inventory_items(item_uid),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','RELEASED','EXPIRED','CONVERTED')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS store_one_active_hold_per_item
  ON store_reservations(item_uid) WHERE status='ACTIVE';
CREATE INDEX IF NOT EXISTS store_reservations_expiry_idx ON store_reservations(expires_at) WHERE status='ACTIVE';

CREATE TABLE IF NOT EXISTS store_coupons (
  code TEXT PRIMARY KEY,
  discount_percent NUMERIC(5,2) NOT NULL CHECK (discount_percent >= 0 AND discount_percent <= 100),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  minimum_subtotal_pkr NUMERIC(12,2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS store_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_no TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  city TEXT NOT NULL,
  address TEXT NOT NULL,
  delivery_notes TEXT,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('COD','RAAST')),
  coupon_code TEXT REFERENCES store_coupons(code),
  subtotal_pkr NUMERIC(12,2) NOT NULL,
  discount_pkr NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_pkr NUMERIC(12,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'CONFIRMED',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS store_order_items (
  order_id UUID NOT NULL REFERENCES store_orders(id) ON DELETE CASCADE,
  item_uid TEXT NOT NULL REFERENCES inventory_items(item_uid),
  unit_price_pkr NUMERIC(12,2) NOT NULL,
  brand TEXT NOT NULL,
  model TEXT NOT NULL,
  size TEXT NOT NULL,
  condition_grade TEXT,
  PRIMARY KEY(order_id,item_uid)
);
ALTER TABLE store_reservations ADD COLUMN IF NOT EXISTS order_id UUID REFERENCES store_orders(id);
