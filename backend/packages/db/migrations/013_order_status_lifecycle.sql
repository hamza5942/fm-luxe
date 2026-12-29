ALTER TABLE store_orders ALTER COLUMN status SET DEFAULT 'PENDING';
ALTER TABLE store_orders ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE store_orders
SET status = CASE status
  WHEN 'CONFIRMED' THEN 'PENDING'
  WHEN 'DELIVERED' THEN 'COMPLETED'
  ELSE status
END,
updated_at = now()
WHERE status IN ('CONFIRMED','DELIVERED');

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'store_orders_status_check') THEN
    ALTER TABLE store_orders ADD CONSTRAINT store_orders_status_check
      CHECK (status IN ('PENDING','PACKING','DISPATCHED','COMPLETED','CANCELLED','RETURNED'));
  END IF;
END $$;
