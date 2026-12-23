// Rules and helpers for task evidence uploads (images and PDFs).
const crypto = require('node:crypto');

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_FILES = 5;

// The type comes from the first bytes of the file, never from the browser's Content-Type or the file name.
function detectType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return { type: 'image/jpeg', ext: 'jpg' };
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { type: 'image/png', ext: 'png' };
  if (buffer.length >= 12 && buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP') return { type: 'image/webp', ext: 'webp' };
  if (buffer.length >= 5 && buffer.toString('latin1', 0, 5) === '%PDF-') return { type: 'application/pdf', ext: 'pdf' };
  return null;
}

// The browser sends the name percent-encoded in x-file-name. Strip path parts and characters that are unsafe in headers.
function cleanName(raw) {
  let name = String(raw ?? '');
  try { name = decodeURIComponent(name); } catch { /* keep the raw text */ }
  name = name.replace(/[\\/]+/g, '_').replace(/[\u0000-\u001f\u007f<>:"|?*]+/g, '_').replace(/^\.+/, '').trim();
  return name.slice(0, 150) || 'evidence';
}

const storedNameFor = ext => `${crypto.randomUUID()}.${ext}`;
// Only names this module generates are ever read from disk.
const validStoredName = value => typeof value === 'string' && /^[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/.test(value);

module.exports = { MAX_BYTES, MAX_FILES, detectType, cleanName, storedNameFor, validStoredName };
