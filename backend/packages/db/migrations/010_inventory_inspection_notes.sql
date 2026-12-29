ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS inspection_notes TEXT;
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS category TEXT;
