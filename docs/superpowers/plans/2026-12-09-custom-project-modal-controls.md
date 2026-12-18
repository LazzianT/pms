# Custom Project Modal Controls Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ganti dropdown Prioritas dan date picker native pada modal Tambah proyek dengan kontrol PMS custom tanpa dependency.

**Architecture:** Gunakan custom listbox berbasis button untuk Prioritas dan kalender React kecil untuk tanggal. Kalender mengisi input `type=date` yang tetap menjadi sumber nilai form dan validasi native.

**Tech Stack:** React 19, CSS, Node test runner; tanpa paket baru.

**Spec:** `docs/superpowers/specs/2026-12-09-custom-project-modal-controls-design.md`

## Global Constraints

- Tidak menambah dependency.
- Pertahankan nama field `priority`, `planStartDate`, `planEndDate` dan nilai prioritas `low|medium|high`.
- Pertahankan submit, validasi native tanggal, behavior modal, serta akses keyboard.
- Kalender dan opsi harus custom, bukan sekadar CSS pada tampilan native.

## Review Focus

- Perubahan bulan/tahun sekitar pergantian tahun: kalender tetap benar; tes memakai nilai tanggal tetap dan memverifikasi bulan/tahun.
- Tanggal akhir Februari/leap year: jumlah hari benar; tes memverifikasi grid pada Februari 2024 dan 2025.
- Batas tanggal mulai/selesai: kedua field independen dan submit membaca tanggal yang dipilih; tes memverifikasi kedua `name` dan value binding.
- Keyboard Escape/focus: menu kalender tertutup dan fokus kembali ke pemicu; tes memverifikasi handler dan atribut aksesibilitas.
- Viewport sempit: kontrol tidak meluber; tes memverifikasi aturan CSS responsif.

---

### Task 1: Custom priority listbox

**Files:**
- Modify: `client/WorkspacePage.jsx` bagian modal Tambah proyek
- Modify: `client/styles.css` bagian modal
- Test: `client/workspace.test.js`

**Interfaces:**
- Produces custom control `PrioritySelect` lokal di `WorkspacePage.jsx`, menerima `value` dan `onChange`, menampilkan label Rendah/Sedang/Tinggi, mengirim nilai `low|medium|high`.

- [ ] **Step 1: Write failing test** bernama `project priority custom listbox retains submitted priority values`; assert source memuat opsi listbox custom, `aria-expanded`, pilihan `low|medium|high`, serta tidak memakai `<select className="project-select"`.
- [ ] **Step 2: Run test:** `node --test --test-name-pattern="project priority custom listbox" client/workspace.test.js`; expected FAIL karena native select masih ada.
- [ ] **Step 3: Implement** button/listbox keyboard-operable, selection updates controlled value, closed state displays selected label, Escape closes and restores focus; replace select while keeping form field name/value `priority` via hidden input.
- [ ] **Step 4: Add focused styles** matching modal border/pastel blue and visible focus; keep popup within modal width.
- [ ] **Step 5: Run focused test**; expected PASS.

### Task 2: Custom date calendar

**Files:**
- Modify: `client/WorkspacePage.jsx` modal and local calendar component
- Modify: `client/styles.css` calendar styles
- Test: `client/workspace.test.js`

**Interfaces:**
- Produces local `DatePicker` accepting `id`, `name`, `value`, `onChange`; emits ISO `YYYY-MM-DD`; retains a visually hidden native `input type="date"` for form validation and FormData.

- [ ] **Step 1: Write failing tests** named `custom date calendar renders correct month lengths` and `custom date picker binds native date field values`; assert February 2024 has 29 selectable days, February 2025 has 28, month navigation, named native inputs, ISO value propagation, and no visible native date input.
- [ ] **Step 2: Run focused tests:** `node --test --test-name-pattern="custom date calendar|custom date picker" client/workspace.test.js`; expected FAIL.
- [ ] **Step 3: Implement** calendar grid using native `Date` arithmetic; month previous/next controls; select date to emit padded ISO string; independently bind start/end values. Use buttons with accessible names; close on Escape and return focus to opener. Keep native required date input visually hidden but focusable, and synchronize its value for browser validation/FormData.
- [ ] **Step 4: Add responsive calendar styling** using PMS white/black/pastel-blue surfaces, 44px day targets, visible keyboard focus, selected/today differentiation without inventing data.
- [ ] **Step 5: Run focused tests**; expected PASS.

### Task 3: Full verification

**Files:**
- Test: `client/workspace.test.js`
- Build: existing project scripts

- [ ] **Step 1: Run `npm test`; expected all tests PASS.**
- [ ] **Step 2: Run `npm run build`; expected successful production build.**
- [ ] **Step 3: Inspect diff/status if Git metadata is available; report browser visual-check limitation if authenticated session is unavailable.**
