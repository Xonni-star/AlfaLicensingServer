'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createProduct,
  listProducts,
  updateProduct
} = require('../src/licensing/license-service');
const {
  generateProductKey,
  hmacProductKey,
  isValidProductKey
} = require('../src/crypto/product-key');

test('Generated product keys use a documented format and HMAC does not retain plaintext', () => {
  const first = generateProductKey('Wachtwerk-Pro');
  const second = generateProductKey('Wachtwerk-Pro');
  assert.equal(isValidProductKey(first), true);
  assert.match(first, /^ALFA-[A-Z0-9]{2,8}-[A-Z2-7]{25,27}$/);
  assert.notEqual(first, second);

  const secret = 'validation-product-key-secret-at-least-32';
  const hash = hmacProductKey(secret, first);
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.equal(hash.includes(first), false);
  assert.equal(hash, hmacProductKey(secret, first));
  assert.notEqual(hash, hmacProductKey(`${secret}-different`, first));
});

test('ALFA product CRUD manages real product records', async () => {
  const records = [];
  const auditDetails = [];
  const pool = {
    async query(sql, params) {
      if (sql.includes('INSERT INTO products')) {
        records.push({
          id: params[0],
          slug: params[1],
          name: params[2],
          status: 'aktiv',
          key_hash: params[3],
          key_prefix: params[4]
        });
        return { rows: [] };
      }
      if (sql.includes('INSERT INTO license_audit_log')) {
        auditDetails.push(params[4]);
        return { rows: [] };
      }
      if (sql.includes('FROM products ORDER BY')) return { rows: records };
      if (sql.includes('FROM products WHERE id=$1')) {
        return { rows: records.filter((record) => record.id === params[0]) };
      }
      if (sql.includes('UPDATE products')) {
        const record = records.find((item) => item.id === params[0]);
        record.name = params[1];
        record.status = params[2];
        return { rows: [] };
      }
      throw new Error(`Unerwartete Abfrage: ${sql}`);
    }
  };

  const created = await createProduct(pool, {
    productKeyHmacSecret: 'validation-product-key-secret-at-least-32'
  }, {
    name: 'Wachtwerk-Pro'
  }, {
    actor: 'admin@example.invalid',
    requestId: 'test-request'
  });
  assert.equal(isValidProductKey(created.oneTimeKey), true);
  assert.equal(created.keyPrefix.startsWith('ALFA-'), true);
  assert.equal(created.status, 'aktiv');
  assert.equal(JSON.stringify(auditDetails).includes(created.oneTimeKey), false);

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

test('Product key uniqueness collision retries generation', async () => {
  let insertAttempts = 0;
  const pool = {
    async query(sql) {
      if (sql.includes('INSERT INTO products')) {
        insertAttempts++;
        if (insertAttempts === 1) {
          const error = new Error('duplicate key');
          error.code = '23505';
          throw error;
        }
        return { rows: [] };
      }
      if (sql.includes('INSERT INTO license_audit_log')) return { rows: [] };
      throw new Error(`Unerwartete Abfrage: ${sql}`);
    }
  };

  const created = await createProduct(pool, {
    productKeyHmacSecret: 'validation-product-key-secret-at-least-32'
  }, {
    name: 'Wachtwerk-Pro'
  }, {
    actor: 'admin@example.invalid',
    requestId: 'collision-test'
  });
  assert.equal(insertAttempts, 2);
  assert.equal(isValidProductKey(created.oneTimeKey), true);
});
