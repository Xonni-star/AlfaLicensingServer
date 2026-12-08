'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createProduct,
  listProducts,
  updateProduct
} = require('../src/licensing/license-service');

test('ALFA product CRUD manages real product records', async () => {
  const records = [];
  const pool = {
    async query(sql, params) {
      if (sql.includes('INSERT INTO products')) {
        records.push({
          id: params[0],
          slug: params[1],
          name: params[2],
          status: 'aktiv'
        });
        return { rows: [] };
      }
      if (sql.includes('INSERT INTO license_audit_log')) return { rows: [] };
      if (sql.includes('FROM products ORDER BY')) return { rows: records };
      if (sql.includes('FROM products WHERE id=$1')) {
        return { rows: records.filter((record) => record.id === params[0]) };
      }
      if (sql.includes('UPDATE products')) {
        const record = records.find((item) => item.id === params[0]);
        record.slug = params[1];
        record.name = params[2];
        record.status = params[3];
        return { rows: [] };
      }
      throw new Error(`Unerwartete Abfrage: ${sql}`);
    }
  };

  const created = await createProduct(pool, {
    slug: 'wachtwerk-pro',
    name: 'Wachtwerk-Pro'
  }, {
    actor: 'admin@example.invalid',
    requestId: 'test-request'
  });
  assert.equal(created.slug, 'wachtwerk-pro');
  assert.equal(created.status, 'aktiv');

  const listed = await listProducts(pool);
  assert.equal(listed.length, 1);

  const updated = await updateProduct(pool, created.id, {
    name: 'Wachtwerk Professional',
    status: 'deaktiviert'
  }, {
    actor: 'admin@example.invalid',
    requestId: 'test-request'
  });
  assert.equal(updated.name, 'Wachtwerk Professional');
  assert.equal(updated.status, 'deaktiviert');
});
