ALTER TABLE products
  ADD COLUMN IF NOT EXISTS key_hash TEXT,
  ADD COLUMN IF NOT EXISTS key_prefix TEXT;

UPDATE products
   SET status='deaktiviert',
       key_prefix='Nicht verfuegbar'
 WHERE key_hash IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS products_key_hash_idx
  ON products (key_hash)
  WHERE key_hash IS NOT NULL;
