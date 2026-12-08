CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'aktiv',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT products_status_check CHECK (status IN ('aktiv','deaktiviert'))
);

CREATE UNIQUE INDEX IF NOT EXISTS products_slug_idx ON products (slug);
CREATE INDEX IF NOT EXISTS products_status_idx ON products (status);

ALTER TABLE licenses
  ADD COLUMN IF NOT EXISTS product_id TEXT REFERENCES products(id);

CREATE INDEX IF NOT EXISTS licenses_product_idx ON licenses (product_id);
