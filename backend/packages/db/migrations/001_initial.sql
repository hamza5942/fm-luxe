CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL, size TEXT NOT NULL, color TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  price NUMERIC(12,2) NOT NULL CHECK (price >= 0), status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','draft','archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS inventory_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(), product_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('receive','sale','transfer','adjustment','return')),
  quantity INTEGER NOT NULL, note TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS inventory_movements_product_created_idx ON inventory_movements(product_id, created_at DESC);
CREATE TABLE IF NOT EXISTS sync_mutations (
  id UUID PRIMARY KEY, kind TEXT NOT NULL, payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL, synced_at TIMESTAMPTZ
);
