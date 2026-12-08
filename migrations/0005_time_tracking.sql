ALTER TABLE license_entitlements
  ADD COLUMN IF NOT EXISTS device_limit INTEGER,
  ADD COLUMN IF NOT EXISTS employee_limit INTEGER;

ALTER TABLE license_entitlements
  DROP CONSTRAINT IF EXISTS license_entitlements_device_limit_check;

ALTER TABLE license_entitlements
  ADD CONSTRAINT license_entitlements_device_limit_check
  CHECK (device_limit IS NULL OR (device_limit >= 1 AND device_limit <= 1000000));

ALTER TABLE license_entitlements
  DROP CONSTRAINT IF EXISTS license_entitlements_employee_limit_check;

ALTER TABLE license_entitlements
  ADD CONSTRAINT license_entitlements_employee_limit_check
  CHECK (employee_limit IS NULL OR (employee_limit >= 1 AND employee_limit <= 1000000));
