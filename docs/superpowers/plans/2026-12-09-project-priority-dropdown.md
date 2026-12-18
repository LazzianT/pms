# Dropdown Prioritas Proyek Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ganti select prioritas proyek dengan dropdown custom yang konsisten dan aksesibel.

**Architecture:** Implementasikan kontrol di modal tambah proyek memakai React dan CSS yang sudah ada. Pertahankan opsi, nilai default, dan nama field form `priority`; tanpa dependensi baru.

**Tech Stack:** React, CSS, Node.js test runner.

**Spec:** `docs/superpowers/specs/2026-12-09-project-priority-dropdown-design.md`

## Global Constraints
- Hanya ubah kontrol prioritas di modal tambah proyek.
- Opsi: Rendah, Sedang, Tinggi; default Sedang.
- Form tetap mengirim field `priority` dengan nilai existing `low`, `medium`, `high`.
- Dropdown dapat dioperasikan dengan keyboard, ditutup dengan Escape, serta menunjukkan fokus.
- Tanggal tetap native; tanpa dependensi baru.

## Review Focus
- Pemilihan Sedang tetap default dan serialisasi form memakai nilai machine yang benar; tes `client/workspace.test.js`.
- Escape menutup menu, tombol panah dan Enter memilih opsi; verifikasi browser.
- Klik di luar menu tidak memilih opsi dan kontrol tetap dapat dibuka kembali; verifikasi browser.

---

### Task 1: Custom priority dropdown

**Files:**
- Modify: `client/WorkspacePage.jsx`, markup/state modal proyek.
- Modify: `client/styles.css`, gaya kontrol prioritas.
- Test: `client/workspace.test.js`.

**Interfaces:**
- Consumes: state modal proyek, submit form, dan pilihan existing `low`, `medium`, `high`.
- Produces: kontrol berlabel `Prioritas`, default `medium`, field form bernama `priority`, opsi Rendah/Sedang/Tinggi.

- [ ] Tambahkan assertion regresi untuk opsi, default, field `priority`, serta role dan label aksesibel.
- [ ] Jalankan `node --test --test-name-pattern="project modal refines form spacing, controls, actions, and mobile fit" client/workspace.test.js`; pastikan gagal karena kontrol custom belum ada.
- [ ] Implementasikan dropdown custom minimal dengan state open/selected, field form tersembunyi bernilai pilihan, tombol pemicu berlabel, role listbox/option; dukung Escape, ArrowUp/ArrowDown, Enter, serta klik opsi.
- [ ] Tambahkan CSS yang mengikuti kontrol modal dan visible focus; pastikan layout mobile tetap muat.
- [ ] Jalankan tes terfokus, tes workspace, `npm test`, lalu verifikasi modal melalui browser untuk klik dan keyboard. Catat kegagalan suite yang tidak terkait.
