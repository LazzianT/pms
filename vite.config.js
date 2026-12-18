const path = require('node:path');
const { defineConfig } = require('vite');
const react = require('@vitejs/plugin-react');

module.exports = defineConfig({
  root: path.resolve(__dirname, 'client'),
  envDir: __dirname,
  publicDir: path.resolve(__dirname, 'client/public'),
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:3000' } },
  build: { outDir: path.resolve(__dirname, 'dist'), emptyOutDir: true }
});
