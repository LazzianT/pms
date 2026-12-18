const test = require('node:test');
const assert = require('node:assert/strict');
const { formatBirthDate, createSignedSession, verifySignedSession, createLoginLimiter } = require('./auth.js');

test('formats SQL date values as zero-padded ddmmyy', () => {
  assert.equal(formatBirthDate(new Date('2001-02-03T00:00:00.000Z')), '030201');
  assert.equal(formatBirthDate('not a date'), null);
});

test('rejects altered and expired session cookies', () => {
  const token = createSignedSession('001234', 'secret', 1000, false);
  assert.deepEqual(verifySignedSession(token, 'secret', 1001), { nip: '001234' });
  assert.equal(verifySignedSession(`${token}x`, 'secret', 1001), null);
  assert.equal(verifySignedSession(token, 'secret', 2_000_000_000), null);
});

test('blocks repeated login attempts until the window expires', () => {
  let now = 0;
  const allow = createLoginLimiter({ limit: 2, windowMs: 1000, now: () => now });
  assert.equal(allow('ip'), true);
  assert.equal(allow('ip'), true);
  assert.equal(allow('ip'), false);
  now = 1001;
  assert.equal(allow('ip'), true);
});
