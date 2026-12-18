const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;

test('frontend app and public assets live under client', () => {
  assert.ok(fs.existsSync(path.join(root, 'client', 'index.html')));
  assert.ok(fs.existsSync(path.join(root, 'client', 'public', 'assets', 'logo.png')));
  assert.ok(fs.existsSync(path.join(root, 'client', 'public', 'assets', 'imageLogin.png')));
  assert.equal(fs.existsSync(path.join(root, 'index.html')), false);
});

test('Vite serves the client folder as its project root', () => {
  const config = fs.readFileSync(path.join(root, 'vite.config.js'), 'utf8');
  assert.match(config, /root:\s*path\.resolve\(__dirname, ['"]client['"]\)/);
  assert.match(config, /publicDir:\s*path\.resolve\(__dirname, ['"]client\/public['"]\)/);
});
