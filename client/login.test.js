const test = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');

const login = readFileSync(path.join(__dirname, 'Login.jsx'), 'utf8');
const styles = readFileSync(path.join(__dirname, 'styles.css'), 'utf8');

test('login hand-drawn assets are available under public assets', () => {
  for (const asset of ['logo-pms.svg', 'ilustrasi-login.png', 'ikon-nip.svg', 'ikon-kunci.svg', 'ikon-mata.svg', 'ikon-mata-tertutup.svg', 'coretan-garis-bawah.svg', 'coretan-aksen.svg']) {
    assert.equal(existsSync(path.join(__dirname, 'public', 'assets', asset)), true, `${asset} should be installed`);
  }
});

test('login uses supplied line-art logo, illustration and accessible hand-drawn field icons', () => {
  for (const asset of ['/assets/logo.png', '/assets/ilustrasi-login.png', '/assets/ikon-nip.svg', '/assets/ikon-kunci.svg', '/assets/ikon-mata.svg', '/assets/ikon-mata-tertutup.svg', '/assets/coretan-garis-bawah.svg']) {
    assert.ok(login.includes(asset), `${asset} should be used`);
  }
  assert.match(login, /ilustrasi-login\.png[^\n]*alt="Ilustrasi pengelolaan daftar tugas dan proyek di laptop"/);
  assert.match(login, /ikon-nip\.svg[^\n]*(?:alt=""|aria-hidden="true")/);
  assert.match(login, /ikon-kunci\.svg[^\n]*(?:alt=""|aria-hidden="true")/);
});

test('login authentication contract remains unchanged', () => {
  assert.match(login, /fetch\('\/api\/auth\/login',\s*\{\s*method:\s*'POST'/);
  assert.match(login, /JSON\.stringify\(\{ nip, password, remember \}\)/);
  assert.match(login, /pattern="\[0-9\]\{6\}"/);
  assert.match(login, /status === 'loading' \|\| status === 'success'/);
  assert.match(login, /role="status" aria-live="polite"/);
  assert.match(login, /navigate\('\/workspace'\)/);
});

const sourceHasSubmitRequest = /fetch\('\/api\/auth\/login'/.test(login);
test('login UI submits to the Express login endpoint', () => assert.equal(sourceHasSubmitRequest, true));

test('successful login navigates to workspace only after the login response succeeds', () => {
  assert.match(login, /useNavigate/);
  assert.match(login, /navigate\(['\"]\/workspace['\"]\)/);
  assert.match(login, /if \(!response\.ok\)[\s\S]*?navigate\(['\"]\/workspace['\"]\)/);
});

test('login UI has NIP, six-digit birth date, accessible status and working password toggle', () => {
  assert.match(login, /id="nip"/);
  assert.match(login, /pattern="\[0-9\]\{6\}"/);
  assert.match(login, /aria-live="polite"/);
  assert.match(login, /onClick=\{\(\) => setShowPassword/);
  assert.match(login, /fetch\('\/api\/auth\/login'/);
});

test('login layout stacks at mobile width and provides visible keyboard focus', () => {
  assert.match(styles, /@media \(max-width: 760px\)/);
  assert.match(styles, /:focus-visible/);
});

test('NIP and password fields keep a consistent white fill, including browser autofill', () => {
  assert.match(styles, /input:-webkit-autofill[\s\S]*?-webkit-box-shadow:\s*0 0 0 1000px #fff inset/);
  assert.match(styles, /-webkit-text-fill-color:\s*#111/);
});

test('login controls use black hand-drawn outlines and visible focus', () => {
  assert.match(styles, /\.field-wrap\s*\{[^}]*border:\s*2px solid #111/);
  assert.match(styles, /\.submit-button\s*\{[^}]*border:\s*2px solid #111/);
  assert.match(styles, /\.field-wrap:focus-within/);
  assert.match(styles, /\.visibility-toggle:focus-visible/);
});

test('login accents sit above the NIP field and submit button', () => {
  assert.match(login, /className="nip-accent" src="\/assets\/coretan-aksen\.svg"/);
  assert.match(login, /className="submit-accent" src="\/assets\/coretan-aksen\.svg"/);
  assert.match(styles, /\.nip-field,\s*\.submit-button-wrap\s*\{[^}]*position:\s*relative/);
  assert.match(styles, /\.nip-accent\s*\{[^}]*position:\s*absolute/);
  assert.match(styles, /\.submit-button-wrap\s*\{[^}]*position:\s*relative/);
  assert.match(styles, /\.submit-accent\s*\{[^}]*position:\s*absolute/);
});

test('login redesign has a white divided desktop layout and responsive stacked illustration', () => {
  assert.match(styles, /\.login-page\s*\{[^}]*background:\s*#fff/);
  assert.match(styles, /\.login-page\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*[\d.]+fr\)\s+minmax\(0,\s*[\d.]+fr\)/);
  assert.match(styles, /\.login-panel\s*\{[^}]*border-right:\s*1px solid/);
  assert.match(styles, /\.login-illustration\s*\{[^}]*object-fit:\s*contain/);
  assert.match(styles, /@media \(max-width: 760px\)[\s\S]*?\.login-panel\s*\{[^}]*border-right:\s*0/);
  assert.match(styles, /@media \(max-width: 760px\)[\s\S]*?\.login-page\s*\{[^}]*flex-direction:\s*column/);
  assert.match(styles, /prefers-reduced-motion:\s*reduce/);
});

test('login controls expose clear error and disabled states', () => {
  assert.match(styles, /\.form-message\.error\s*\{[^}]*color:/);
  assert.match(styles, /\.submit-button:disabled\s*\{[^}]*background:/);
  assert.match(styles, /:focus-visible/);
});

test('interactive feedback uses short transitions and respects reduced motion', () => {
  assert.match(styles, /\.field-wrap\s*\{[^}]*transition:/);
  assert.match(styles, /\.submit-button:active:not\(:disabled\)/);
  assert.match(styles, /\.form-message\s*\{[^}]*animation:/);
  assert.match(styles, /\.submit-button:hover:not\(:disabled\)[^{]*\{[^}]*background:/);
  assert.match(styles, /\.visibility-toggle:hover\s*\{[^}]*background:/);
  assert.match(styles, /prefers-reduced-motion:\s*reduce/);
});
