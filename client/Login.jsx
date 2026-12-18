import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

export default function Login() {
  const navigate = useNavigate();
  const [nip, setNip] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState('idle');
  const [message, setMessage] = useState('');

  async function submit(event) {
    event.preventDefault();
    setStatus('loading');
    setMessage('');
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nip, password, remember })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Login gagal. Coba lagi.');
      navigate('/workspace');
    } catch (error) {
      setStatus('error');
      setMessage(error instanceof TypeError ? 'Layanan login tidak dapat dihubungi. Coba lagi.' : error.message);
    }
  }

  return (
    <main className="login-page">
      <section className="login-panel" aria-labelledby="welcome-title">
        <div className="login-content">
          <img className="brand-logo" src="/assets/logo.png" alt="BMC Gantt" />
          <header className="welcome">
            <h1 id="welcome-title">Selamat datang kembali</h1>
            <img className="welcome-underline" src="/assets/coretan-garis-bawah.svg" alt="" aria-hidden="true" />
            <p>Masuk untuk melanjutkan pekerjaan bersama tim.</p>
          </header>

          <form className="login-form" onSubmit={submit}>
            <label htmlFor="nip">NIP</label>
            <div className="nip-field">
              <div className="field-wrap">
                <span className="field-icon" aria-hidden="true"><img src="/assets/ikon-nip.svg" alt="" /></span>
                <input id="nip" name="nip" inputMode="numeric" autoComplete="username" placeholder="Masukkan NIP Anda" value={nip} onChange={event => setNip(event.target.value)} required maxLength={30} />
              </div>
              <img className="nip-accent" src="/assets/coretan-aksen.svg" alt="" aria-hidden="true" />
            </div>

            <label htmlFor="password">Kata sandi</label>
            <div className="field-wrap">
              <span className="field-icon" aria-hidden="true"><img src="/assets/ikon-kunci.svg" alt="" /></span>
              <input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" inputMode="numeric" pattern="[0-9]{6}" title="Masukkan tanggal lahir dengan format ddmmyy" placeholder="Tanggal lahir (ddmmyy)" value={password} onChange={event => setPassword(event.target.value)} required />
              <button className="visibility-toggle" type="button" aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>
                <img src={showPassword ? '/assets/ikon-mata-tertutup.svg' : '/assets/ikon-mata.svg'} alt="" aria-hidden="true" />
              </button>
            </div>

            <div className="form-options">
              <label className="remember-option"><input type="checkbox" className="ui-checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} /><span>Ingat saya</span></label>
              <span className="help-note">Lupa kata sandi? Hubungi admin HRIS.</span>
            </div>

            {message && <p className={`form-message ${status}`} role="status" aria-live="polite">{message}</p>}
            <div className="submit-button-wrap">
              <button className="submit-button" type="submit" disabled={status === 'loading' || status === 'success'}>
                {status === 'loading' ? 'Memeriksa...' : status === 'success' ? 'Berhasil masuk' : 'Masuk'}
              </button>
              <img className="submit-accent" src="/assets/coretan-aksen.svg" alt="" aria-hidden="true" />
            </div>
          </form>
        </div>
        <footer className="login-footer"><span>© 2025 PMS. Semua hak cipta dilindungi.</span><span>Syarat Layanan</span><span>Kebijakan Privasi</span></footer>
      </section>

      <aside className="story-panel" aria-label="Tentang PMS">
        <img className="login-illustration" src="/assets/ilustrasi-login.png" alt="Ilustrasi pengelolaan daftar tugas dan proyek di laptop" />
        <div className="story-copy">
          <h2>Semua proyek, satu ruang kerja.</h2>
          <p>Rencanakan, kelola, dan pantau progres proyek bersama tim dengan lebih rapi, fokus, dan terorganisir di PMS.</p>
        </div>
      </aside>
    </main>
  );
}
