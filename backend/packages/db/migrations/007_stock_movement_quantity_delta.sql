DROP TRIGGER IF EXISTS stock_movements_append_only ON stock_movements;
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS quantity_delta INTEGER;
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS delta INTEGER;
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS reference_id TEXT;
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS payload JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS created_by TEXT;
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'stock_movements'
      AND column_name = 'quantity'
  ) THEN
    EXECUTE 'UPDATE stock_movements SET quantity_delta = quantity WHERE quantity_delta IS NULL';
  END IF;
END $$;
UPDATE stock_movements SET quantity_delta = 0 WHERE quantity_delta IS NULL;
UPDATE stock_movements SET delta = quantity_delta WHERE delta IS NULL;
ALTER TABLE stock_movements ALTER COLUMN quantity_delta SET DEFAULT 0;
ALTER TABLE stock_movements ALTER COLUMN quantity_delta SET NOT NULL;
ALTER TABLE stock_movements ALTER COLUMN delta SET DEFAULT 0;
ALTER TABLE stock_movements ALTER COLUMN delta SET NOT NULL;
CREATE TRIGGER stock_movements_append_only BEFORE UPDATE OR DELETE ON stock_movements
FOR EACH ROW EXECUTE FUNCTION reject_stock_movement_mutation();
