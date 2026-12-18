const test = require('node:test');
const assert = require('node:assert/strict');
const { scripts } = require('./server/package.json');

test('server dev script loads the root .env before app startup', () => {
  assert.match(scripts.dev, /node --env-file-if-exists=\.\.\/\.env index\.js/);
});
