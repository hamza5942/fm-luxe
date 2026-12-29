ALTER TABLE purchases
  ADD COLUMN IF NOT EXISTS freight_cost_pkr INTEGER NOT NULL DEFAULT 0 CHECK (freight_cost_pkr >= 0),
  ADD COLUMN IF NOT EXISTS cleaning_cost_pkr INTEGER NOT NULL DEFAULT 0 CHECK (cleaning_cost_pkr >= 0);
