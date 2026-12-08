'use strict';

let csrfToken = '';
const basePathMeta = document.querySelector('meta[name="license-base-path"]');
const basePath = (basePathMeta?.content || '').replace(/\/$/, '');

function withBasePath(path) {
  return `${basePath}${path}`;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function formatDate(value) {
  if (!value) return '-';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '-';
  return new Intl.DateTimeFormat('de-DE', {
    dateStyle: 'short',
    timeStyle: 'short'
  }).format(date);
}

function showNotice(message, isError = false) {
  const notice = document.querySelector('#notice');
  notice.textContent = message;
  notice.hidden = false;
  notice.style.borderColor = isError ? '#fda29b' : '#cfd8e3';
  window.setTimeout(() => { notice.hidden = true; }, 5000);
}

async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body) headers['Content-Type'] = 'application/json';
  if (csrfToken) headers['X-CSRF-Token'] = csrfToken;
  const response = await fetch(withBasePath(path), {
    credentials: 'same-origin',
    ...options,
    headers
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.error || 'Anfrage fehlgeschlagen');
  }
  return body;
}

async function loadMe() {
  try {
    const data = await api('/admin/api/me');
    csrfToken = data.csrfToken || '';
    document.querySelector('#login-view').hidden = true;
    document.querySelector('#admin-view').hidden = false;
    document.querySelector('#logout-button').hidden = false;
    await loadTenants();
    await loadProducts();
    await loadLicenses();
    await loadAudit();
  } catch (_) {
    document.querySelector('#login-view').hidden = false;
    document.querySelector('#admin-view').hidden = true;
    document.querySelector('#logout-button').hidden = true;
  }
}

async function loadTenants() {
  const data = await api('/admin/api/tenants');
  const select = document.querySelector('#tenant-select');
  select.innerHTML = '<option value="">Tenant waehlen</option>';
  for (const tenant of data.tenants) {
    const option = document.createElement('option');
    option.value = tenant.id;
    option.textContent = tenant.name;
    select.appendChild(option);
  }
  document.querySelector('#tenant-table').innerHTML = data.tenants.length
    ? data.tenants.map((tenant) => `
        <tr>
          <td>${escapeHtml(tenant.name)}</td>
          <td><span class="status">${escapeHtml(tenant.status)}</span></td>
          <td><code>${escapeHtml(tenant.id)}</code></td>
          <td>${formatDate(tenant.created_at)}</td>
        </tr>
      `).join('')
    : '<tr><td colspan="4">Noch keine Tenants angelegt.</td></tr>';
}

async function loadProducts() {
  const data = await api('/admin/api/products');
  const select = document.querySelector('#product-select');
  select.innerHTML = '<option value="">Produkt waehlen</option>';
  for (const product of data.products) {
    if (product.status !== 'aktiv') continue;
    const option = document.createElement('option');
    option.value = product.id;
    option.textContent = `${product.name} (${product.slug})`;
    select.appendChild(option);
  }
  document.querySelector('#product-table').innerHTML = data.products.length
    ? data.products.map((product) => `
        <tr>
          <td>${escapeHtml(product.name)}</td>
          <td><code>${escapeHtml(product.key_prefix || '-')}</code></td>
          <td><span class="status">${escapeHtml(product.status)}</span></td>
          <td><code>${escapeHtml(product.id)}</code></td>
          <td>
            <div class="actions">
              <button class="button button-secondary" type="button" data-edit-product="${escapeHtml(product.id)}">Bearbeiten</button>
              ${product.status === 'aktiv'
                ? `<button class="button button-danger" type="button" data-deactivate-product="${escapeHtml(product.id)}">Deaktivieren</button>`
                : ''}
            </div>
          </td>
        </tr>
      `).join('')
    : '<tr><td colspan="5">Noch keine ALFA-Produkte angelegt.</td></tr>';
}

function entitlementText(entitlements) {
  if (!entitlements || typeof entitlements !== 'object') return '-';
  const names = {
    scheduling: 'Dienstplanung',
    employee_export: 'Mitarbeiterexport',
    reports: 'Berichte',
    mail: 'E-Mail',
    archives: 'Archiv',
    settings: 'Einstellungen',
    time_tracking: 'Zeit-/Arbeitszeiterfassung'
  };
  return Object.entries(entitlements)
    .filter(([, value]) => value?.enabled)
    .map(([feature, value]) => {
      const limits = [
        value.limitValue ? `gesamt ${value.limitValue}` : null,
        value.deviceLimit ? `Geräte ${value.deviceLimit}` : null,
        value.employeeLimit ? `Mitarbeiter ${value.employeeLimit}` : null
      ].filter(Boolean);
      return `${names[feature] || feature}${limits.length ? ` (${limits.join(', ')})` : ''}`;
    })
    .join(', ') || 'Keine aktiven Entitlements';
}

async function loadLicenses() {
  const data = await api('/admin/api/licenses');
  document.querySelector('#license-table').innerHTML = data.licenses.length
    ? data.licenses.map((license) => {
        const statusClass = `status-${escapeHtml(license.status)}`;
        const revokeButton = license.status === 'aktiv'
          ? `<button class="button button-danger" type="button" data-revoke="${escapeHtml(license.id)}">Widerrufen</button>`
          : '';
        return `
          <tr>
            <td>${escapeHtml(license.tenant_name)}</td>
            <td>${escapeHtml(license.product_name || license.product || '-')}</td>
            <td>${escapeHtml(license.edition)}</td>
            <td><span class="status ${statusClass}">${escapeHtml(license.status)}</span></td>
            <td>${formatDate(license.expires_at)}</td>
            <td>${escapeHtml(entitlementText(license.entitlements))}</td>
            <td>
              <div class="actions">
                <a class="button button-secondary" href="${withBasePath(`/admin/api/licenses/${encodeURIComponent(license.id)}/artifact`)}">Artefakt laden</a>
                ${revokeButton}
              </div>
            </td>
          </tr>
        `;
      }).join('')
    : '<tr><td colspan="7">Noch keine Lizenzen ausgestellt.</td></tr>';
}

async function loadAudit() {
  const data = await api('/admin/api/audit');
  document.querySelector('#audit-table').innerHTML = data.entries.length
    ? data.entries.map((entry) => `
        <tr>
          <td>${formatDate(entry.at)}</td>
          <td>${escapeHtml(entry.actor || '-')}</td>
          <td>${escapeHtml(entry.action)}</td>
          <td>${escapeHtml(entry.subject_type || '-')} ${escapeHtml(entry.subject_id || '')}</td>
          <td><code>${escapeHtml(JSON.stringify(entry.detail || {}))}</code></td>
          <td><code>${escapeHtml(entry.request_id || '-')}</code></td>
        </tr>
      `).join('')
    : '<tr><td colspan="6">Noch keine Audit-Einträge vorhanden.</td></tr>';
}

document.querySelector('#login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  document.querySelector('#login-error').textContent = '';
  try {
    const data = await api('/admin/api/login', {
      method: 'POST',
      body: JSON.stringify({
        email: document.querySelector('#login-email').value,
        password: document.querySelector('#login-password').value
      })
    });
    csrfToken = data.csrfToken || '';
    document.querySelector('#login-password').value = '';
    await loadMe();
  } catch (error) {
    document.querySelector('#login-error').textContent = error.message;
  }
});

document.querySelector('#logout-button').addEventListener('click', async () => {
  try {
    await api('/admin/api/logout', { method: 'POST', body: '{}' });
  } catch (_) {}
  csrfToken = '';
  await loadMe();
});

document.querySelectorAll('[data-tab]').forEach((button) => {
  button.addEventListener('click', () => {
    document.querySelectorAll('[data-tab]').forEach((item) => item.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((panel) => panel.classList.remove('active'));
    button.classList.add('active');
    document.querySelector(`#${button.dataset.tab}-panel`).classList.add('active');
  });
});

document.querySelector('#tenant-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  try {
    await api('/admin/api/tenants', {
      method: 'POST',
      body: JSON.stringify({ name: form.elements.name.value })
    });
    form.reset();
    showNotice('Tenant angelegt.');
    await loadTenants();
  } catch (error) {
    showNotice(error.message, true);
  }
});

document.querySelector('#product-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  try {
    const data = await api('/admin/api/products', {
      method: 'POST',
      body: JSON.stringify({
        name: form.elements.name.value
      })
    });
    form.reset();
    showNotice(`Einmaliger Produktschluessel: ${data.product.oneTimeKey}`);
    await loadProducts();
  } catch (error) {
    showNotice(error.message, true);
  }
});

document.querySelector('#product-table').addEventListener('click', async (event) => {
  const editButton = event.target.closest('[data-edit-product]');
  if (editButton) {
    const row = editButton.closest('tr');
    const name = window.prompt('Neuer Produktname', row.children[0].textContent);
    if (name === null) return;
    try {
      await api(`/admin/api/products/${encodeURIComponent(editButton.dataset.editProduct)}`, {
        method: 'PATCH',
        body: JSON.stringify({ name })
      });
      showNotice('Produkt aktualisiert.');
      await loadProducts();
      await loadLicenses();
    } catch (error) {
      showNotice(error.message, true);
    }
  }
  const deactivateButton = event.target.closest('[data-deactivate-product]');
  if (deactivateButton) {
    if (!window.confirm('Produkt wirklich deaktivieren?')) return;
    try {
      await api(`/admin/api/products/${encodeURIComponent(deactivateButton.dataset.deactivateProduct)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'deaktiviert' })
      });
      showNotice('Produkt deaktiviert.');
      await loadProducts();
      await loadLicenses();
    } catch (error) {
      showNotice(error.message, true);
    }
  }
});

document.querySelector('#license-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const entitlements = [...form.querySelectorAll('[name="entitlement"]')].map((checkbox) => {
    const entitlement = {
      feature: checkbox.value,
      enabled: checkbox.checked,
      limitValue: null
    };
    if (checkbox.value === 'time_tracking') {
      entitlement.limitValue = form.elements.timeTrackingLimitValue.value || null;
      entitlement.deviceLimit = form.elements.timeTrackingDeviceLimit.value || null;
      entitlement.employeeLimit = form.elements.timeTrackingEmployeeLimit.value || null;
    }
    return entitlement;
  });
  const date = form.elements.expiresAt.value;
  if (!date) {
    showNotice('Ablaufdatum ist erforderlich.', true);
    return;
  }
  try {
    await api('/admin/api/licenses', {
      method: 'POST',
      body: JSON.stringify({
        tenantId: form.elements.tenantId.value,
        productId: form.elements.productId.value,
        edition: form.elements.edition.value,
        expiresAt: new Date(`${date}T23:59:59.000Z`).toISOString(),
        activationLimit: form.elements.activationLimit.value || null,
        entitlements
      })
    });
    form.elements.edition.value = '';
    showNotice('Lizenz signiert und gespeichert.');
    await loadLicenses();
  } catch (error) {
    showNotice(error.message, true);
  }
});

const timeTrackingCheckbox = document.querySelector('#time-tracking-enabled');
const timeTrackingLimits = document.querySelector('#time-tracking-limits');
timeTrackingCheckbox.addEventListener('change', () => {
  timeTrackingLimits.hidden = !timeTrackingCheckbox.checked;
});

document.querySelector('#license-table').addEventListener('click', async (event) => {
  const button = event.target.closest('[data-revoke]');
  if (!button) return;
  const reason = window.prompt('Grund fuer den Widerruf');
  if (reason === null) return;
  try {
    await api(`/admin/api/licenses/${encodeURIComponent(button.dataset.revoke)}/revoke`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    });
    showNotice('Lizenz wurde widerrufen.');
    await loadLicenses();
    await loadAudit();
  } catch (error) {
    showNotice(error.message, true);
  }
});

loadMe();
