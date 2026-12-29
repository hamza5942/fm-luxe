ALTER TABLE sales ADD COLUMN IF NOT EXISTS metadata JSONB;
UPDATE sales SET metadata = '{}'::jsonb WHERE metadata IS NULL;
ALTER TABLE sales ALTER COLUMN metadata SET DEFAULT '{}'::jsonb;
ALTER TABLE sales ALTER COLUMN metadata SET NOT NULL;
