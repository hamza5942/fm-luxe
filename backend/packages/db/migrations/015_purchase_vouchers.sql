CREATE SEQUENCE IF NOT EXISTS purchase_no_seq;

ALTER TABLE purchases
  ADD COLUMN IF NOT EXISTS purchase_no TEXT,
  ADD COLUMN IF NOT EXISTS supplier_phone TEXT,
  ADD COLUMN IF NOT EXISTS source_type TEXT NOT NULL DEFAULT 'UNSPECIFIED',
  ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'UNSPECIFIED',
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'UNPAID',
  ADD COLUMN IF NOT EXISTS paid_amount_pkr INTEGER NOT NULL DEFAULT 0 CHECK (paid_amount_pkr >= 0),
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS qc_verified_by TEXT;

WITH numbered AS (
  SELECT id, 'PUR-' || to_char(created_at, 'YYYY') || '-' || lpad(row_number() OVER (PARTITION BY to_char(created_at, 'YYYY') ORDER BY created_at, id)::text, 4, '0') AS purchase_no
  FROM purchases WHERE purchase_no IS NULL
)
UPDATE purchases p SET purchase_no=n.purchase_no FROM numbered n WHERE n.id=p.id;

ALTER TABLE purchases ALTER COLUMN purchase_no SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS purchases_purchase_no_uidx ON purchases(purchase_no);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='purchases_source_type_check') THEN
    ALTER TABLE purchases ADD CONSTRAINT purchases_source_type_check CHECK (source_type IN ('WHOLESALE','CONSIGNMENT','LOCAL_PICKUP','UNSPECIFIED'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='purchases_payment_method_check') THEN
    ALTER TABLE purchases ADD CONSTRAINT purchases_payment_method_check CHECK (payment_method IN ('CASH','BANK_TRANSFER','CREDIT','UNSPECIFIED'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='purchases_payment_status_check') THEN
    ALTER TABLE purchases ADD CONSTRAINT purchases_payment_status_check CHECK (payment_status IN ('PAID','PARTIAL','UNPAID'));
  END IF;
END $$;

SELECT setval('purchase_no_seq', COALESCE((SELECT MAX(substring(purchase_no FROM '[0-9]+$')::bigint) FROM purchases), 1), EXISTS(SELECT 1 FROM purchases));
