'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { listMigrations } = require('../src/db/migrate');

test('Migrationen sind versioniert und enthalten keine Demodaten', () => {
  const migrations = listMigrations(path.join(__dirname, '..', 'migrations'));
  assert.equal(migrations.length, 5);
  assert.equal(migrations[0].version, '0001_initial');
  assert.equal(migrations[1].version, '0002_products');
  assert.equal(migrations[2].version, '0003_product_keys');
  assert.equal(migrations[3].version, '0004_activation_limit');
  assert.equal(migrations[4].version, '0005_time_tracking');

  for (const migration of migrations) {
    assert.doesNotMatch(migration.sql, /\bINSERT\s+INTO\b/i);
  }

  for (const table of [
    'tenants',
    'licenses',
    'license_entitlements',
    'license_activations',
    'license_signing_keys',
    'license_revoke_events',
    'license_audit_log',
    'license_admin_users',
    'license_admin_sessions'
  ]) {
    assert.match(migrations[0].sql, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}`, 'i'));
  }
  assert.match(migrations[1].sql, /CREATE TABLE IF NOT EXISTS products/i);
  assert.match(migrations[1].sql, /ADD COLUMN IF NOT EXISTS product_id/i);
  assert.match(migrations[2].sql, /ADD COLUMN IF NOT EXISTS key_hash/i);
  assert.match(migrations[2].sql, /CREATE UNIQUE INDEX IF NOT EXISTS products_key_hash_idx/i);
  assert.match(migrations[3].sql, /ADD COLUMN IF NOT EXISTS activation_limit/i);
  assert.match(migrations[4].sql, /ADD COLUMN IF NOT EXISTS device_limit/i);
  assert.match(migrations[4].sql, /ADD COLUMN IF NOT EXISTS employee_limit/i);
});
