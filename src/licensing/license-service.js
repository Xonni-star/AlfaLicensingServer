'use strict';

const crypto = require('crypto');
const {
  createLicenseArtifact,
  canonicalStringify,
  verifyLicenseArtifact
} = require('../crypto/license-signing');
const { normalizeEntitlements, evaluateLicenseArtifact } = require('./license-policy');
const { writeAudit } = require('../db/audit');
const {
  generateProductKey,
  hmacProductKey
} = require('../crypto/product-key');

function normalizeProductName(value) {
  const name = String(value || '').trim();
  if (name.length < 2 || name.length > 200) {
    throw Object.assign(new Error('Produktname ist ungueltig'), { statusCode: 400 });
  }
  return name;
}

function deriveProductSlug(name) {
  const base = String(name || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return base || 'alfa-product';
}

async function createProduct(pool, config, input, audit) {
  const name = normalizeProductName(input.name);
  const id = crypto.randomUUID();
  const baseSlug = deriveProductSlug(name);
  let lastError = null;
  for (let attempt = 0; attempt < 10; attempt++) {
    const slug = attempt === 0 ? baseSlug : `${baseSlug}-${crypto.randomBytes(3).toString('hex')}`;
    const plaintextKey = generateProductKey(name);
    const keyHash = hmacProductKey(config.productKeyHmacSecret, plaintextKey);
    const keyPrefix = plaintextKey.split('-').slice(0, 2).join('-');
    try {
      await pool.query(
        `INSERT INTO products (id,slug,name,status,key_hash,key_prefix)
         VALUES ($1,$2,$3,'aktiv',$4,$5)`,
        [id, slug, name, keyHash, keyPrefix]
      );
      await writeAudit(pool, {
        actor: audit.actor,
        action: 'product_created',
        subjectType: 'product',
        subjectId: id,
        detail: { slug, name, keyPrefix },
        requestId: audit.requestId
      });
      return { id, slug, name, status: 'aktiv', keyPrefix, oneTimeKey: plaintextKey };
    } catch (error) {
      if (error.code === '23505') {
        lastError = error;
        continue;
      }
      throw error;
    }
  }
  throw Object.assign(lastError || new Error('Produktschluessel konnte nicht eindeutig erzeugt werden'), {
    statusCode: 409,
    message: 'Ein eindeutiger Produktschluessel konnte nicht erzeugt werden'
  });
}

async function listProducts(pool) {
  const { rows } = await pool.query(
    'SELECT id,slug,name,status,key_prefix,created_at,updated_at FROM products ORDER BY name,slug,id'
  );
  return rows;
}

async function updateProduct(pool, id, input, audit) {
  const cleanId = String(id || '').trim();
  if (!cleanId) throw Object.assign(new Error('Produkt-ID fehlt'), { statusCode: 400 });
  const fields = await pool.query('SELECT id,slug,name,status,key_prefix FROM products WHERE id=$1', [cleanId]);
  if (!fields.rows.length) throw Object.assign(new Error('Produkt nicht gefunden'), { statusCode: 404 });

  const current = fields.rows[0];
  const name = input.name === undefined ? current.name : normalizeProductName(input.name);
  const status = input.status === undefined ? current.status : String(input.status || '').trim();
  if (!['aktiv', 'deaktiviert'].includes(status)) {
    throw Object.assign(new Error('Produktstatus ist ungueltig'), { statusCode: 400 });
  }

  try {
    await pool.query(
      `UPDATE products
          SET name=$2,status=$3,updated_at=now()
        WHERE id=$1`,
      [cleanId, name, status]
    );
  } catch (error) {
    if (error.code === '23505') {
      throw Object.assign(new Error('Produktschluessel ist bereits vorhanden'), { statusCode: 409 });
    }
    throw error;
  }
  await writeAudit(pool, {
    actor: audit.actor,
    action: 'product_updated',
    subjectType: 'product',
    subjectId: cleanId,
    detail: { slug: current.slug, name, status, keyPrefix: current.key_prefix || null },
    requestId: audit.requestId
  });
  return { id: cleanId, slug: current.slug, name, status, keyPrefix: current.key_prefix || null };
}

function cryptoPublicKey(pem) {
  return crypto.createPublicKey(pem);
}

async function createTenant(pool, { name }, audit) {
  const cleanName = String(name || '').trim();
  if (cleanName.length < 2 || cleanName.length > 200) {
    throw Object.assign(new Error('Tenantname ist ungueltig'), { statusCode: 400 });
  }
  const id = crypto.randomUUID();
  await pool.query(
    `INSERT INTO tenants (id,name,status) VALUES ($1,$2,'aktiv')`,
    [id, cleanName]
  );
  await writeAudit(pool, {
    actor: audit.actor,
    action: 'tenant_created',
    subjectType: 'tenant',
    subjectId: id,
    detail: { name: cleanName },
    requestId: audit.requestId
  });
  return { id, name: cleanName, status: 'aktiv' };
}

async function listTenants(pool) {
  const { rows } = await pool.query(
    'SELECT id,name,status,created_at,updated_at FROM tenants ORDER BY name,id'
  );
  return rows;
}

async function createLicense(pool, config, input, audit) {
  const tenantId = String(input.tenantId || '');
  const productId = String(input.productId || '').trim();
  const edition = String(input.edition || '').trim();
  const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
  const activationLimit = input.activationLimit === null || input.activationLimit === undefined || input.activationLimit === ''
    ? null
    : Number(input.activationLimit);
  if (!tenantId || !productId || !edition) {
    throw Object.assign(new Error('Tenant, Produkt und Edition sind Pflichtfelder'), { statusCode: 400 });
  }
  if (expiresAt && (!Number.isFinite(expiresAt.getTime()) || expiresAt <= new Date())) {
    throw Object.assign(new Error('Ablaufdatum ist ungueltig'), { statusCode: 400 });
  }
  if (activationLimit !== null && (!Number.isInteger(activationLimit) || activationLimit < 1 || activationLimit > 1000000)) {
    throw Object.assign(new Error('Aktivierungslimit ist ungueltig'), { statusCode: 400 });
  }

  let entitlements;
  try {
    entitlements = normalizeEntitlements(input.entitlements);
  } catch (error) {
    throw Object.assign(error, { statusCode: 400 });
  }

  const tenant = await pool.query('SELECT id,name,status FROM tenants WHERE id=$1', [tenantId]);
  if (!tenant.rows.length) {
    throw Object.assign(new Error('Tenant nicht gefunden'), { statusCode: 404 });
  }
  const product = await pool.query(
    'SELECT id,slug,name,status FROM products WHERE id=$1',
    [productId]
  );
  if (!product.rows.length) {
    throw Object.assign(new Error('Produkt nicht gefunden'), { statusCode: 404 });
  }
  if (product.rows[0].status !== 'aktiv') {
    throw Object.assign(new Error('Produkt ist deaktiviert'), { statusCode: 409 });
  }

  const id = crypto.randomUUID();
  const issuedAt = new Date();
  const artifact = createLicenseArtifact({
    licenseId: id,
    tenantId,
    productId,
    product: product.rows[0].slug,
    edition,
    issuedAt,
    expiresAt,
    entitlements,
    kid: config.signingKeyId,
    privateKey: config.signingPrivateKey
  });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO licenses
         (id,tenant_id,product_id,product,edition,activation_limit,status,issued_at,expires_at,issued_by,artifact)
       VALUES ($1,$2,$3,$4,$5,$6,'aktiv',$7,$8,$9,$10)`,
      [id, tenantId, productId, product.rows[0].slug, edition, activationLimit, issuedAt, expiresAt, audit.actor, artifact]
    );
    for (const [feature, value] of Object.entries(entitlements)) {
      await client.query(
        `INSERT INTO license_entitlements
           (license_id,feature,enabled,limit_value,device_limit,employee_limit)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [
          id,
          feature,
          value.enabled,
          value.limitValue,
          value.deviceLimit ?? null,
          value.employeeLimit ?? null
        ]
      );
    }
    await client.query(
      `INSERT INTO license_audit_log
         (actor,action,subject_type,subject_id,detail,request_id)
       VALUES ($1,'license_created','license',$2,$3,$4)`,
      [
        audit.actor,
        id,
        {
          tenantId,
          productId,
          product: product.rows[0].slug,
          edition,
          expiresAt: expiresAt ? expiresAt.toISOString() : null,
          activationLimit,
          entitlements
        },
        audit.requestId
      ]
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }

  return {
    id,
    tenantId,
    productId,
    product: product.rows[0].slug,
    edition,
    status: 'aktiv',
    issuedAt,
    expiresAt,
    activationLimit,
    entitlements,
    artifact
  };
}

async function listLicenses(pool) {
  const { rows } = await pool.query(
    `SELECT l.id,l.tenant_id,t.name AS tenant_name,l.product_id,p.name AS product_name,p.slug AS product_slug,
            l.product,l.edition,l.activation_limit,l.status,
            l.issued_at,l.expires_at,l.revoked_at,l.revoke_reason,l.created_at,
            COALESCE(
              jsonb_object_agg(le.feature,
                jsonb_build_object(
                  'enabled',le.enabled,
                  'limitValue',le.limit_value,
                  'deviceLimit',le.device_limit,
                  'employeeLimit',le.employee_limit
                )
              ) FILTER (WHERE le.feature IS NOT NULL),
              '{}'::jsonb
            ) AS entitlements
       FROM licenses l
       JOIN tenants t ON t.id=l.tenant_id
       LEFT JOIN products p ON p.id=l.product_id
       LEFT JOIN license_entitlements le ON le.license_id=l.id
      GROUP BY l.id,t.name,p.name,p.slug
      ORDER BY l.created_at DESC,l.id`
  );
  return rows;
}

async function getLicenseArtifact(pool, id) {
  const { rows } = await pool.query(
    'SELECT id,artifact,status,expires_at,revoked_at FROM licenses WHERE id=$1',
    [id]
  );
  if (!rows.length) {
    throw Object.assign(new Error('Lizenz nicht gefunden'), { statusCode: 404 });
  }
  if (!rows[0].artifact) {
    throw Object.assign(new Error('Lizenzartefakt ist nicht vorhanden'), { statusCode: 409 });
  }
  return rows[0];
}

async function revokeLicense(pool, id, input, audit) {
  const reason = String(input.reason || '').trim();
  if (reason.length < 3 || reason.length > 500) {
    throw Object.assign(new Error('Widerrufsgrund ist ungueltig'), { statusCode: 400 });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const license = await client.query('SELECT id,status FROM licenses WHERE id=$1 FOR UPDATE', [id]);
    if (!license.rows.length) {
      await client.query('ROLLBACK');
      throw Object.assign(new Error('Lizenz nicht gefunden'), { statusCode: 404 });
    }
    await client.query(
      `UPDATE licenses
          SET status='widerrufen',revoked_at=now(),revoke_reason=$2,updated_at=now()
        WHERE id=$1`,
      [id, reason]
    );
    await client.query(
      `UPDATE license_activations
          SET status='widerrufen',revoked_at=now(),revoke_reason=$2
        WHERE license_id=$1 AND status='aktiv'`,
      [id, reason]
    );
    await client.query(
      `INSERT INTO license_revoke_events (id,license_id,reason,actor)
       VALUES ($1,$2,$3,$4)`,
      [crypto.randomUUID(), id, reason, audit.actor]
    );
    await client.query(
      `INSERT INTO license_audit_log
         (actor,action,subject_type,subject_id,detail,request_id)
       VALUES ($1,'license_revoked','license',$2,$3,$4)`,
      [audit.actor, id, { reason }, audit.requestId]
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
  return { id, status: 'widerrufen', reason };
}

async function activateLicense(pool, config, input, audit) {
  const artifact = input.artifact;
  const installationId = String(input.installationId || '').trim();
  if (!artifact || typeof artifact !== 'object') {
    throw Object.assign(new Error('Lizenzartefakt fehlt'), { statusCode: 400 });
  }
  if (installationId.length < 8 || installationId.length > 200) {
    throw Object.assign(new Error('Installations-ID ist ungueltig'), { statusCode: 400 });
  }

  const licenseId = String(artifact.payload?.licenseId || '');
  if (!licenseId) {
    throw Object.assign(new Error('Lizenz-ID fehlt im Artefakt'), { statusCode: 400 });
  }
  const publicKey = cryptoPublicKey(config.signingPublicKeyPem);
  const expected = await pool.query(
    `SELECT l.id,l.status,l.expires_at,l.revoked_at,l.artifact,l.activation_limit,l.product_id,l.product,
            t.status AS tenant_status,p.slug AS product_slug,p.status AS product_status
       FROM licenses l
       JOIN tenants t ON t.id=l.tenant_id
       LEFT JOIN products p ON p.id=l.product_id
      WHERE l.id=$1`,
    [licenseId]
  );
  if (!expected.rows.length) {
    throw Object.assign(new Error('Lizenz nicht gefunden'), { statusCode: 404 });
  }
  const row = expected.rows[0];
  const verification = verifyLicenseArtifact(artifact, publicKey, { expectedKid: config.signingKeyId });
  if (!verification.valid) {
    throw Object.assign(new Error('Lizenzartefakt ist nicht gueltig'), { statusCode: 409 });
  }
  if (!row.artifact || canonicalStringify(row.artifact) !== canonicalStringify(artifact)) {
    throw Object.assign(new Error('Lizenzartefakt stimmt nicht mit der gespeicherten Lizenz ueberein'), { statusCode: 409 });
  }
  if (row.product_status === 'deaktiviert') {
    throw Object.assign(new Error('Produkt ist deaktiviert'), { statusCode: 409 });
  }
  if (row.product_id && row.artifact?.payload) {
    if (row.artifact.payload.productId !== row.product_id || row.artifact.payload.product !== row.product_slug) {
      throw Object.assign(new Error('Lizenzprodukt stimmt nicht mit dem verwalteten Produkt ueberein'), { statusCode: 409 });
    }
  }
  if (row.product_id) {
    if (artifact.payload?.productId !== row.product_id || artifact.payload?.product !== row.product_slug) {
      throw Object.assign(new Error('Lizenzprodukt stimmt nicht mit dem verwalteten Produkt ueberein'), { statusCode: 409 });
    }
  } else if (artifact.payload?.product && artifact.payload.product !== row.product) {
    throw Object.assign(new Error('Lizenzprodukt stimmt nicht mit der Lizenz ueberein'), { statusCode: 409 });
  }
  if (row.status !== 'aktiv' || row.revoked_at || row.tenant_status !== 'aktiv') {
    throw Object.assign(new Error('Lizenz ist nicht aktiv'), { statusCode: 409 });
  }
  if (row.expires_at && new Date(row.expires_at) <= new Date()) {
    await pool.query('UPDATE licenses SET status=\'abgelaufen\',updated_at=now() WHERE id=$1', [licenseId]);
    throw Object.assign(new Error('Lizenz ist abgelaufen'), { statusCode: 409 });
  }

  const evaluation = evaluateLicenseArtifact({
    artifact,
    publicKey,
    now: new Date(),
    lastVerifiedAt: new Date(),
    revoked: false,
    expectedKid: config.signingKeyId
  });
  if (!evaluation.entitled) {
    throw Object.assign(new Error('Lizenz ist nicht nutzbar'), { statusCode: 409 });
  }

  const client = await pool.connect();
  let activationId;
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM licenses WHERE id=$1 FOR UPDATE', [licenseId]);
    const activation = await client.query(
      `SELECT id,status,revoked_at FROM license_activations
       WHERE license_id=$1 AND installation_id=$2`,
      [licenseId, installationId]
    );
    if (activation.rows.length) {
      if (activation.rows[0].status !== 'aktiv' || activation.rows[0].revoked_at) {
        await client.query('ROLLBACK');
        throw Object.assign(new Error('Aktivierung ist widerrufen'), { statusCode: 409 });
      }
      activationId = activation.rows[0].id;
      await client.query(
        'UPDATE license_activations SET last_checked_at=now() WHERE id=$1',
        [activationId]
      );
    } else {
      if (row.activation_limit !== null) {
        const count = await client.query(
          `SELECT COUNT(*)::int AS count
             FROM license_activations
            WHERE license_id=$1 AND status='aktiv' AND revoked_at IS NULL`,
          [licenseId]
        );
        if (count.rows[0].count >= row.activation_limit) {
          await client.query('ROLLBACK');
          throw Object.assign(new Error('Aktivierungslimit erreicht'), { statusCode: 409 });
        }
      }
      activationId = crypto.randomUUID();
      await client.query(
        `INSERT INTO license_activations
           (id,license_id,installation_id,status,activated_at,last_checked_at)
         VALUES ($1,$2,$3,'aktiv',now(),now())`,
        [activationId, licenseId, installationId]
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }

  await writeAudit(pool, {
    actor: 'activation-api',
    action: 'license_activated',
    subjectType: 'license',
    subjectId: licenseId,
    detail: {
      activationId,
      installationId,
      result: evaluation.status
    },
    requestId: audit.requestId
  });
  return {
    licenseId,
    activationId,
    status: evaluation.status,
    entitlements: evaluation.entitlements,
    expiresAt: evaluation.expiresAt,
    offlineGraceDays: evaluation.offlineGraceDays
  };
}

async function statusLicense(pool, config, input, audit) {
  const artifact = input.artifact;
  const artifactLicenseId = String(artifact?.payload?.licenseId || '');
  const licenseId = String(input.licenseId || artifactLicenseId);
  const installationId = String(input.installationId || '');
  if (!artifact || typeof artifact !== 'object') {
    throw Object.assign(new Error('Lizenzartefakt fehlt'), { statusCode: 400 });
  }
  if (!artifactLicenseId) {
    throw Object.assign(new Error('Lizenz-ID fehlt im Artefakt'), { statusCode: 400 });
  }
  if (licenseId !== artifactLicenseId) {
    throw Object.assign(new Error('Lizenz-ID stimmt nicht mit dem Artefakt ueberein'), { statusCode: 409 });
  }
  if (!installationId) {
    throw Object.assign(new Error('Installations-ID ist Pflichtfeld'), { statusCode: 400 });
  }
  const result = await pool.query(
    `SELECT l.id,l.status,l.expires_at,l.revoked_at,l.artifact,l.product_id,l.product,
            p.slug AS product_slug,p.status AS product_status,
            a.status AS activation_status,a.last_checked_at,a.revoked_at AS activation_revoked_at
       FROM licenses l
       LEFT JOIN license_activations a ON a.license_id=l.id AND a.installation_id=$2
       LEFT JOIN products p ON p.id=l.product_id
      WHERE l.id=$1`,
    [licenseId, installationId]
  );
  if (!result.rows.length) {
    throw Object.assign(new Error('Lizenz nicht gefunden'), { statusCode: 404 });
  }
  const row = result.rows[0];
  if (!row.activation_status) {
    throw Object.assign(new Error('Installation ist fuer diese Lizenz nicht bekannt'), { statusCode: 404 });
  }
  const publicKey = cryptoPublicKey(config.signingPublicKeyPem);
  const verification = verifyLicenseArtifact(artifact, publicKey, { expectedKid: config.signingKeyId });
  if (!verification.valid) {
    throw Object.assign(new Error('Lizenzartefakt ist nicht gueltig'), { statusCode: 409 });
  }
  if (!row.artifact || canonicalStringify(row.artifact) !== canonicalStringify(artifact)) {
    throw Object.assign(new Error('Lizenzartefakt stimmt nicht mit der gespeicherten Lizenz ueberein'), { statusCode: 409 });
  }
  if (row.product_status === 'deaktiviert') {
    throw Object.assign(new Error('Produkt ist deaktiviert'), { statusCode: 409 });
  }
  if (row.product_id && row.artifact?.payload) {
    if (row.artifact.payload.productId !== row.product_id || row.artifact.payload.product !== row.product_slug) {
      throw Object.assign(new Error('Lizenzprodukt stimmt nicht mit dem verwalteten Produkt ueberein'), { statusCode: 409 });
    }
  }
  const evaluation = evaluateLicenseArtifact({
    artifact,
    publicKey,
    now: new Date(),
    lastVerifiedAt: row.last_checked_at,
    revoked: Boolean(row.revoked_at || row.activation_revoked_at),
    expectedKid: config.signingKeyId
  });
  await writeAudit(pool, {
    actor: 'activation-api',
    action: 'license_status_checked',
    subjectType: 'license',
    subjectId: licenseId,
    detail: { installationId, result: evaluation.status },
    requestId: audit.requestId
  });
  return {
    licenseId,
    status: evaluation.status,
    entitled: evaluation.entitled,
    entitlements: evaluation.entitlements,
    expiresAt: evaluation.expiresAt,
    offlineGraceDays: evaluation.offlineGraceDays
  };
}

async function listAudit(pool) {
  const { rows } = await pool.query(
    `SELECT id,at,actor,action,subject_type,subject_id,detail,request_id
       FROM license_audit_log
      ORDER BY at DESC,id DESC
      LIMIT 500`
  );
  return rows;
}

module.exports = {
  createProduct,
  listProducts,
  updateProduct,
  createTenant,
  listTenants,
  createLicense,
  listLicenses,
  getLicenseArtifact,
  revokeLicense,
  activateLicense,
  statusLicense,
  listAudit
};
