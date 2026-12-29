ALTER TABLE inventory_items DROP CONSTRAINT IF EXISTS inventory_items_status_check;
ALTER TABLE inventory_items ADD CONSTRAINT inventory_items_status_check
  CHECK (status IN ('IN_STOCK','RESERVED','SOLD','RETURNED','DAMAGED','QUARANTINED'));
