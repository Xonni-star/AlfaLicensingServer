'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { listMigrations } = require('../src/db/migrate');

test('Migrationen sind versioniert und enthalten keine Demodaten', () => {
  const migrations = listMigrations(path.join(__dirname, '..', 'migrations'));
  assert.equal(migrations.length, 2);
  assert.equal(migrations[0].version, '0001_initial');
  assert.equal(migrations[1].version, '0002_products');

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
});
