ALTER TABLE licenses
  ADD COLUMN IF NOT EXISTS activation_limit INTEGER;

ALTER TABLE licenses
  DROP CONSTRAINT IF EXISTS licenses_activation_limit_check;

ALTER TABLE licenses
  ADD CONSTRAINT licenses_activation_limit_check
  CHECK (activation_limit IS NULL OR (activation_limit >= 1 AND activation_limit <= 1000000));
