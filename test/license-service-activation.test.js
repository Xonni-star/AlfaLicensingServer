'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  createLicenseArtifact
} = require('../src/crypto/license-signing');
const {
  activateLicense,
  statusLicense
} = require('../src/licensing/license-service');

function keyPair() {
  return crypto.generateKeyPairSync('ed25519');
}

function config() {
  const { privateKey } = keyPair();
  return {
    signingPrivateKey: privateKey,
    signingPublicKeyPem: crypto.createPublicKey(privateKey).export({ type: 'spki', format: 'pem' }).toString(),
    signingKeyId: 'test-key'
  };
}

function artifactFor(config, licenseId = 'license-owned') {
  return createLicenseArtifact({
    licenseId,
    tenantId: 'tenant-owned',
    productId: 'product-owned',
    product: 'wachtwerk-pro',
    edition: 'pro',
    issuedAt: '2026-01-01T00:00:00.000Z',
    expiresAt: '2027-01-01T00:00:00.000Z',
    entitlements: { scheduling: { enabled: true, limitValue: null } },
    kid: config.signingKeyId,
    privateKey: config.signingPrivateKey
  });
}

test('Foreign license ID is not accepted', async () => {
  const cfg = config();
  const artifact = artifactFor(cfg, 'license-not-in-server');
  const pool = {
    async query() {
      return { rows: [] };
    }
  };
  await assert.rejects(
    activateLicense(pool, cfg, {
      artifact,
      installationId: 'installation-foreign'
    }, { requestId: 'foreign-license-test' }),
    (error) => error.statusCode === 404
  );
});

test('Manipulated signature is rejected before activation mutation', async () => {
  const cfg = config();
  const artifact = artifactFor(cfg);
  const tampered = JSON.parse(JSON.stringify(artifact));
  tampered.payload.edition = 'enterprise';
  const pool = {
    async query(sql) {
      if (sql.includes('FROM licenses l')) {
        return {
          rows: [{
            id: 'license-owned',
            status: 'aktiv',
            expires_at: new Date('2027-01-01T00:00:00.000Z'),
            revoked_at: null,
            artifact,
            activation_limit: null,
            product_id: 'product-owned',
            product: 'wachtwerk-pro',
            tenant_status: 'aktiv',
            product_slug: 'wachtwerk-pro',
            product_status: 'aktiv'
          }]
        };
      }
      throw new Error(`Unerwartete Abfrage: ${sql}`);
    }
  };
  await assert.rejects(
    activateLicense(pool, cfg, {
      artifact: tampered,
      installationId: 'installation-tampered'
    }, { requestId: 'tampered-test' }),
    (error) => error.statusCode === 409
  );
});

test('Wrong KID is rejected', async () => {
  const cfg = config();
  const artifact = artifactFor(cfg);
  artifact.kid = 'wrong-key';
  const pool = {
    async query() {
      return {
        rows: [{
          id: 'license-owned',
          status: 'aktiv',
          expires_at: new Date('2027-01-01T00:00:00.000Z'),
          revoked_at: null,
          artifact,
          activation_limit: null,
          product_id: 'product-owned',
          product: 'wachtwerk-pro',
          tenant_status: 'aktiv',
          product_slug: 'wachtwerk-pro',
          product_status: 'aktiv'
        }]
      };
    }
  };
  await assert.rejects(
    activateLicense(pool, cfg, {
      artifact,
      installationId: 'installation-wrong-kid'
    }, { requestId: 'wrong-kid-test' }),
    (error) => error.statusCode === 409
  );
});

test('Unknown installation is rejected by status', async () => {
  const cfg = config();
  const artifact = artifactFor(cfg);
  const pool = {
    async query() {
      return {
        rows: [{
          id: 'license-owned',
          status: 'aktiv',
          expires_at: new Date('2027-01-01T00:00:00.000Z'),
          revoked_at: null,
          artifact,
          product_id: 'product-owned',
          product: 'wachtwerk-pro',
          product_slug: 'wachtwerk-pro',
          product_status: 'aktiv',
          activation_status: null,
          last_checked_at: null,
          activation_revoked_at: null
        }]
      };
    }
  };
  await assert.rejects(
    statusLicense(pool, cfg, {
      artifact,
      licenseId: 'license-owned',
      installationId: 'installation-unknown'
    }, { requestId: 'unknown-installation-test' }),
    (error) => error.statusCode === 404
  );
});

test('Activation limit rejects a new installation', async () => {
  const cfg = config();
  const artifact = artifactFor(cfg);
  const pool = {
    async query(sql) {
      if (sql.includes('FROM licenses l')) {
        return {
          rows: [{
            id: 'license-owned',
            status: 'aktiv',
            expires_at: new Date('2027-01-01T00:00:00.000Z'),
            revoked_at: null,
            artifact,
            activation_limit: 1,
            product_id: 'product-owned',
            product: 'wachtwerk-pro',
            tenant_status: 'aktiv',
            product_slug: 'wachtwerk-pro',
            product_status: 'aktiv'
          }]
        };
      }
      throw new Error(`Unerwartete Abfrage: ${sql}`);
    },
    async connect() {
      return {
        async query(sql) {
          if (sql.includes('BEGIN') || sql.includes('SELECT id FROM licenses') || sql.includes('FROM license_activations') && sql.includes('WHERE license_id=$1 AND installation_id=$2')) {
            if (sql.includes('FROM license_activations') && sql.includes('WHERE license_id=$1 AND installation_id=$2')) {
              return { rows: [] };
            }
            return { rows: [] };
          }
          if (sql.includes('COUNT(*)')) return { rows: [{ count: 1 }] };
          if (sql.includes('ROLLBACK')) return { rows: [] };
          throw new Error(`Unerwartete Transaktionsabfrage: ${sql}`);
        },
        release() {}
      };
    }
  };
  await assert.rejects(
    activateLicense(pool, cfg, {
      artifact,
      installationId: 'installation-new'
    }, { requestId: 'activation-limit-test' }),
    (error) => error.statusCode === 409
  );
});

test('Known installation replay remains idempotent', async () => {
  const cfg = config();
  const artifact = artifactFor(cfg);
  let auditDetail = null;
  const pool = {
    async query(sql, params) {
      if (sql.includes('FROM licenses l')) {
        return {
          rows: [{
            id: 'license-owned',
            status: 'aktiv',
            expires_at: new Date('2027-01-01T00:00:00.000Z'),
            revoked_at: null,
            artifact,
            activation_limit: 1,
            product_id: 'product-owned',
            product: 'wachtwerk-pro',
            tenant_status: 'aktiv',
            product_slug: 'wachtwerk-pro',
            product_status: 'aktiv'
          }]
        };
      }
      if (sql.includes('INSERT INTO license_audit_log')) {
        auditDetail = params[4];
        return { rows: [] };
      }
      throw new Error(`Unerwartete Abfrage: ${sql}`);
    },
    async connect() {
      return {
        async query(sql) {
          if (sql.includes('BEGIN') || sql.includes('SELECT id FROM licenses') || sql.includes('COMMIT')) return { rows: [] };
          if (sql.includes('FROM license_activations') && sql.includes('WHERE license_id=$1 AND installation_id=$2')) {
            return { rows: [{ id: 'activation-existing', status: 'aktiv', revoked_at: null }] };
          }
          if (sql.includes('UPDATE license_activations SET last_checked_at')) return { rows: [] };
          throw new Error(`Unerwartete Transaktionsabfrage: ${sql}`);
        },
        release() {}
      };
    }
  };
  const result = await activateLicense(pool, cfg, {
    artifact,
    installationId: 'installation-existing'
  }, { requestId: 'replay-test' });
  assert.equal(result.activationId, 'activation-existing');
  assert.equal(JSON.stringify(auditDetail).includes(JSON.stringify(artifact)), false);
});
