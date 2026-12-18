'use strict';

const { createHmac, timingSafeEqual } = require('node:crypto');

const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const REMEMBER_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function formatBirthDate(value) {
  let day;
  let month;
  let year;
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    day = String(value.getUTCDate()).padStart(2, '0');
    month = String(value.getUTCMonth() + 1).padStart(2, '0');
    year = String(value.getUTCFullYear()).slice(-2);
  } else if (typeof value === 'string') {
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return null;
    [, year, month, day] = match;
    const date = new Date(`${year}-${month}-${day}T00:00:00.000Z`);
    if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() + 1 !== Number(month) || date.getUTCDate() !== Number(day)) return null;
    year = year.slice(-2);
  } else {
    return null;
  }
  return `${day}${month}${year}`;
}

function signature(value, secret) {
  return createHmac('sha256', secret).update(value).digest('base64url');
}

function createSignedSession(nip, secret, nowMs = Date.now(), remember = false) {
  const payload = Buffer.from(JSON.stringify({ nip, exp: nowMs + (remember ? REMEMBER_TTL_MS : SESSION_TTL_MS) })).toString('base64url');
  return `${payload}.${signature(payload, secret)}`;
}

function verifySignedSession(value, secret, nowMs = Date.now()) {
  if (typeof value !== 'string' || typeof secret !== 'string') return null;
  const [payload, supplied, extra] = value.split('.');
  if (!payload || !supplied || extra) return null;
  const expected = Buffer.from(signature(payload, secret));
  const actual = Buffer.from(supplied);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return typeof data.nip === 'string' && Number.isFinite(data.exp) && data.exp > nowMs ? { nip: data.nip } : null;
  } catch {
    return null;
  }
}

function createLoginLimiter({ limit, windowMs, now = Date.now }) {
  const attempts = new Map();
  return key => {
    const timestamp = now();
    const recent = (attempts.get(key) ?? []).filter(time => timestamp - time < windowMs);
    if (recent.length >= limit) {
      attempts.set(key, recent);
      return false;
    }
    recent.push(timestamp);
    attempts.set(key, recent);
    return true;
  };
}

module.exports = { formatBirthDate, createSignedSession, verifySignedSession, createLoginLimiter };
