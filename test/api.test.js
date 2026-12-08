'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { createApp } = require('../src/app');
const { requireCsrf, requireSameOrigin } = require('../src/middleware/csrf');

function createServer(pool, overrides = {}) {
  const privateKey = crypto.generateKeyPairSync('ed25519').privateKey;
  const publicKey = crypto.createPublicKey(privateKey).export({ type: 'spki', format: 'pem' }).toString();
  const config = {
    signingPrivateKey: privateKey,
    signingPublicKeyPem: publicKey,
    signingKeyId: 'test-key',
    publicOrigin: '',
    publicBasePath: '/lizens/alfa/server',
    cookiePath: '/',
    cookieSecure: false,
    sessionHours: 8,
    productKeyHmacSecret: 'validation-product-key-secret-at-least-32',
    ...overrides
  };
  const app = createApp({ pool, config });
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      resolve({ server, url: `http://127.0.0.1:${server.address().port}`, config });
    });
  });
}

test('Health endpoint reports database availability', async () => {
  const pool = {
    async query(sql) {
      if (sql.includes('SELECT 1')) return { rows: [{ '?column?': 1 }] };
      throw new Error(`Unerwartete Abfrage: ${sql}`);
    }
  };
  const { server, url } = await createServer(pool);
  try {
    const response = await fetch(`${url}/api/health`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.offlineGraceDays, 7);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Public key endpoint exposes only active signing key metadata', async () => {
  const pool = {
    async query(sql, params) {
      if (sql.includes('FROM license_signing_keys')) {
        assert.deepEqual(params, ['test-key']);
        return {
          rows: [{
            kid: 'test-key',
            algorithm: 'Ed25519',
            public_key_pem: '-----BEGIN PUBLIC KEY-----\ntest\n-----END PUBLIC KEY-----',
            status: 'aktiv'
          }]
        };
      }
      throw new Error(`Unerwartete Abfrage: ${sql}`);
    }
  };
  const { server, url } = await createServer(pool);
  try {
    const response = await fetch(`${url}/api/v1/public-key/test-key`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.kid, 'test-key');
    assert.equal(body.algorithm, 'Ed25519');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Activation endpoint requires the signed artifact without bearer authentication', async () => {
  const pool = { async query() { return { rows: [] }; } };
  const { server, url } = await createServer(pool);
  try {
    const response = await fetch(`${url}/api/v1/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    assert.equal(response.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Status endpoint requires the signed artifact without bearer authentication', async () => {
  const pool = { async query() { return { rows: [] }; } };
  const { server, url } = await createServer(pool);
  try {
    const response = await fetch(`${url}/api/v1/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ installationId: 'unknown-installation-id' })
    });
    assert.equal(response.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Exact public base path serves health, admin and assets', async () => {
  const pool = {
    async query(sql) {
      if (sql.includes('SELECT 1')) return { rows: [{ '?column?': 1 }] };
      throw new Error(`Unerwartete Abfrage: ${sql}`);
    }
  };
  const { server, url } = await createServer(pool);
  try {
    const health = await fetch(`${url}/lizens/alfa/server/api/health`);
    assert.equal(health.status, 200);

    const admin = await fetch(`${url}/lizens/alfa/server/admin`);
    assert.equal(admin.status, 200);
    const html = await admin.text();
    assert.match(html, /\/lizens\/alfa\/server\/app\.css/);
    assert.match(html, /value="time_tracking"/);
    assert.match(html, /Geräte-Limit/);
    assert.match(html, /Mitarbeiter-Limit/);
    assert.doesNotMatch(html, /__ALFA_BASE_PATH__/);

    const asset = await fetch(`${url}/lizens/alfa/server/app.css`);
    assert.equal(asset.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Local root remains available for listen-port testing', async () => {
  const pool = {
    async query(sql) {
      if (sql.includes('SELECT 1')) return { rows: [{ '?column?': 1 }] };
      throw new Error(`Unerwartete Abfrage: ${sql}`);
    }
  };
  const { server, url } = await createServer(pool);
  try {
    const health = await fetch(`${url}/api/health`);
    assert.equal(health.status, 200);
    const admin = await fetch(`${url}/admin`);
    assert.equal(admin.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Admin login sets an exact base-path cookie', async () => {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync('validation-admin-password', salt, 64, {
    N: 2 ** 15,
    r: 8,
    p: 1,
    maxmem: 96 * 1024 * 1024
  }).toString('hex');
  const passwordHash = `scrypt$32768$8$1$${salt}$${hash}`;
  const pool = {
    async query(sql) {
      if (sql.includes('FROM license_admin_users')) {
        return {
          rows: [{
            id: 'admin-primary',
            email: 'admin@example.invalid',
            password_hash: passwordHash,
            status: 'aktiv'
          }]
        };
      }
      if (sql.includes('INSERT INTO license_admin_sessions')) return { rows: [] };
      throw new Error(`Unerwartete Abfrage: ${sql}`);
    }
  };
  const { server, url } = await createServer(pool, {
    publicOrigin: 'https://alfasecuritysoft.de/lizens/alfa/server',
    cookiePath: '/lizens/alfa/server',
    cookieSecure: true
  });
  try {
    const response = await fetch(`${url}/lizens/alfa/server/admin/api/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://alfasecuritysoft.de/lizens/alfa/server'
      },
      body: JSON.stringify({
        email: 'admin@example.invalid',
        password: 'validation-admin-password'
      })
    });
    assert.equal(response.status, 200);
    const setCookie = response.headers.get('set-cookie') || '';
    assert.match(setCookie, /Path=\/lizens\/alfa\/server/);
    assert.match(setCookie, /HttpOnly/i);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Admin product HTTP endpoint generates and returns a one-time product key', async () => {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync('validation-admin-password', salt, 64, {
    N: 2 ** 15,
    r: 8,
    p: 1,
    maxmem: 96 * 1024 * 1024
  }).toString('hex');
  const passwordHash = `scrypt$32768$8$1$${salt}$${hash}`;
  let csrfToken = '';
  let auditDetail = null;
  const pool = {
    async query(sql, params) {
      if (sql.includes('FROM license_admin_users')) {
        return {
          rows: [{
            id: 'admin-primary',
            email: 'admin@example.invalid',
            password_hash: passwordHash,
            status: 'aktiv'
          }]
        };
      }
      if (sql.includes('INSERT INTO license_admin_sessions')) return { rows: [] };
      if (sql.includes('DELETE FROM license_admin_sessions')) return { rows: [] };
      if (sql.includes('FROM license_admin_sessions s')) {
        return {
          rows: [{
            sid_hash: 'session-hash',
            user_id: 'admin-primary',
            csrf_token: csrfToken,
            expires_at: new Date(Date.now() + 3600000),
            email: 'admin@example.invalid',
            status: 'aktiv'
          }]
        };
      }
      if (sql.includes('INSERT INTO products')) return { rows: [] };
      if (sql.includes('INSERT INTO license_audit_log')) {
        auditDetail = params[4];
        return { rows: [] };
      }
      throw new Error(`Unerwartete Abfrage: ${sql}`);
    }
  };
  const { server, url } = await createServer(pool, {
    publicOrigin: 'https://alfasecuritysoft.de/lizens/alfa/server',
    cookiePath: '/lizens/alfa/server',
    cookieSecure: false,
    productKeyHmacSecret: 'validation-product-key-secret-at-least-32'
  });
  try {
    const login = await fetch(`${url}/lizens/alfa/server/admin/api/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://alfasecuritysoft.de/lizens/alfa/server'
      },
      body: JSON.stringify({
        email: 'admin@example.invalid',
        password: 'validation-admin-password'
      })
    });
    assert.equal(login.status, 200);
    const loginBody = await login.json();
    csrfToken = loginBody.csrfToken;
    const setCookie = login.headers.get('set-cookie') || '';
    const sidMatch = setCookie.match(/ls_admin_sid=([^;]+)/);
    assert.ok(sidMatch);

    const create = await fetch(`${url}/lizens/alfa/server/admin/api/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrfToken,
        Cookie: `ls_admin_sid=${sidMatch[1]}`,
        Origin: 'https://alfasecuritysoft.de/lizens/alfa/server'
      },
      body: JSON.stringify({ name: 'Wachtwerk-Pro' })
    });
    assert.equal(create.status, 201);
    const body = await create.json();
    assert.match(body.product.oneTimeKey, /^ALFA-[A-Z0-9]{2,8}-[A-Z2-7]{25,27}$/);
    assert.equal(JSON.stringify(auditDetail).includes(body.product.oneTimeKey), false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('CSRF rejects a missing or mismatched token', () => {
  const responseState = {};
  const response = {
    status(code) {
      responseState.status = code;
      return this;
    },
    json(body) {
      responseState.body = body;
      return this;
    }
  };
  let nextCalled = false;
  requireCsrf({
    admin: { csrf_token: 'expected-token' },
    get() { return ''; }
  }, response, () => { nextCalled = true; });
  assert.equal(responseState.status, 403);
  assert.equal(nextCalled, false);
});

test('Same-origin check accepts the configured public origin', () => {
  const middleware = requireSameOrigin({
    publicOrigin: 'https://alfasecuritysoft.de/lizens/alfa/server'
  });
  let nextCalled = false;
  middleware({
    get(header) {
      if (header === 'origin') return 'https://alfasecuritysoft.de/lizens/alfa/server';
      if (header === 'host') return '127.0.0.1:8096';
      return '';
    }
  }, {
    status() { return this; },
    json() { return this; }
  }, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
});
