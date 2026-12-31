-- Older installations can have these UUID columns without their original defaults.
-- CREATE TABLE IF NOT EXISTS does not restore defaults on an existing table.
ALTER TABLE products ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE inventory_movements ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE users ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE stock_movements ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE purchases ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE purchase_items ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE purchase_returns ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE purchase_return_items ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE sales ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE sale_items ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE sales_returns ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE label_batches ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE store_reservations ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE store_orders ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE store_payment_events ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE item_categories ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE online_sales_returns ALTER COLUMN id SET DEFAULT gen_random_uuid();
