'use strict';

const crypto = require('crypto');

function normalizeNamePrefix(name) {
  const words = String(name || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return 'ALFA';

  let prefix = words.length === 1
    ? words[0].slice(0, 4)
    : `${words[0].slice(0, 3)}${words.slice(1).map((word) => word[0]).join('')}`;
  prefix = prefix.replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return prefix.length >= 2 ? prefix : `AL${prefix}`;
}

function toBase32(buffer) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += alphabet[(value << (5 - bits)) & 31];
  return output;
}

function generateProductKey(name, randomBytes = crypto.randomBytes) {
  const prefix = normalizeNamePrefix(name);
  const entropy = toBase32(randomBytes(16));
  if (!/^([A-Z2-7]{26}|[A-Z2-7]{25,27})$/.test(entropy)) {
    throw new Error('Produktschluessel-Entropie ist ungueltig');
  }
  const key = `ALFA-${prefix}-${entropy}`;
  if (!isValidProductKey(key)) throw new Error('Produktschluessel-Format ist ungueltig');
  return key;
}

function isValidProductKey(key) {
  return /^ALFA-[A-Z0-9]{2,8}-[A-Z2-7]{25,27}$/.test(String(key || '').trim());
}

function hmacProductKey(secret, key) {
  if (typeof secret !== 'string' || secret.length < 32) {
    throw new Error('PRODUCT_KEY_HMAC_SECRET muss mindestens 32 Zeichen lang sein');
  }
  if (!isValidProductKey(key)) throw new Error('Produktschluessel-Format ist ungueltig');
  return crypto.createHmac('sha256', secret).update(key).digest('hex');
}

module.exports = {
  normalizeNamePrefix,
  generateProductKey,
  isValidProductKey,
  hmacProductKey
};
