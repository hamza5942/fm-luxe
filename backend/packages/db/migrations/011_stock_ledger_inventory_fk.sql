DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='stock_movements'::regclass
      AND confrelid='inventory_items'::regclass
      AND contype='f'
  ) THEN
    ALTER TABLE stock_movements
      ADD CONSTRAINT stock_movements_item_uid_fkey
      FOREIGN KEY (item_uid) REFERENCES inventory_items(item_uid);
  END IF;
END;
$$;
