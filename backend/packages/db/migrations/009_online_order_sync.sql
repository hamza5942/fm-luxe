ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS reserved_by TEXT;
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS reserved_until TIMESTAMPTZ;
ALTER TABLE inventory_items DROP CONSTRAINT IF EXISTS inventory_items_status_check;
ALTER TABLE inventory_items ADD CONSTRAINT inventory_items_status_check
  CHECK (status IN ('IN_STOCK','RESERVED','SOLD','PENDING_VERIFICATION','RETURNED','DAMAGED','QUARANTINED'));

ALTER TABLE store_reservations ADD COLUMN IF NOT EXISTS reserved_by TEXT;
ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'COD_DUE';
ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS tracking_note TEXT;
ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS store_payment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES store_orders(id),
  event_type TEXT NOT NULL CHECK (event_type IN ('RAAST_PAYMENT_CONFIRMED','COD_COLLECTED')),
  amount_pkr NUMERIC(12,2) NOT NULL CHECK (amount_pkr >= 0),
  note TEXT,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (order_id, event_type)
);
