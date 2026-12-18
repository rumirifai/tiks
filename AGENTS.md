# Panduan Kerja Executor & Kontrak Teknis — `tiks`

Dokumen ini menjadi panduan operasional utama bagi **agent executor** saat membangun proyek `tiks` di `/home/kyoukaruri/code/tiks/`.

---

## 1. Urutan Baca Wajib

Sebelum menulis atau mengubah kode apa pun, baca dokumen berikut secara berurutan:
1. [`AGENTS.md`](./AGENTS.md) — aturan kerja, batas wewenang, protokol *Human-in-the-Loop*, kontrak modul, & perintah verifikasi.
2. [`TASKS.md`](./TASKS.md) — status progres terkini (`TODO` / `IN_PROGRESS` / `WAITING_USER` / `DONE`) dan log temuan Phase 0.
3. [`GPU_AUDIT.md`](./GPU_AUDIT.md) — fakta mesin (Intel HD 520 / i5-6300U / X11 / Chrome 159) dan kandidat flag VA-API.
4. [`SPEC.md`](./SPEC.md) — keputusan desain, tata letak UI, daftar shortcut, struktur folder, dan strategi selektor DOM.
5. [`PLAN.md`](./PLAN.md) — tahapan eksekusi Phase 0 s.d. Phase 5, *pitfalls*, dan kriteria *Re-plan*.

---

## 2. Batasan Keras (Hard Rules)

- **Zero `npm` / zero `node_modules` / zero bundler**: ekstensi menggunakan Vanilla JS (Chrome Manifest V3) + CSS murni; pengujian unit menggunakan `node --test` bawaan Node.js.
- **Jangan menyentuh profil Chrome harian** (`~/.config/google-chrome`). Seluruh profil `tiks` harus terisolasi di `~/.local/share/tiks/chrome-profile` (atau `/tmp/tiks-gpu-test` sementara).
- **Jangan melakukan reverse-engineering/scraping private API TikTok** atau mencoba membypass CAPTCHA, anti-bot challenge, maupun verifikasi keamanan akun.
- **Jangan meluncurkan jendela Chrome GUI secara diam-diam**: semua pengujian yang memerlukan jendela Chrome live, login, atau inspeksi visual mengikuti protokol Checkpoint *Human-in-the-Loop* di bawah.
- **Jangan pernah menjalankan perintah Git mutatif (`git init`, `git checkout`/`switch`, `git branch`, `git add`, `git commit`, `git merge`, `git tag`, `git remote`, `git push`) dan jangan menyentuh/meng-commit `LOCAL_GIT_GUIDE.md`**: seluruh manajemen Git, branching, commit, merge, dan push ke GitHub dilakukan sendiri oleh pengguna. (Executor hanya boleh menjalankan perintah baca seperti `git status` atau `git diff` bila diperlukan untuk memeriksa perubahan.)

---

## 3. Protokol *Human-in-the-Loop* (HITL) — Checkpoint Tegas (`WAITING_USER`)

Executor dilarang menebak hasil runtime GUI atau selektor DOM yang belum diverifikasi. Gunakan dua checkpoint tegas berikut:

### Checkpoint 1 — Phase 0 (Verifikasi Chrome 159, VA-API, `--load-extension`, `WM_CLASS`, & DOM Awal)
1. Executor menyiapkan perintah uji singkat dan aman bagi pengguna (menggunakan `--user-data-dir=/tmp/tiks-gpu-test`, tanpa menyentuh Chrome harian).
2. Executor meminta pengguna menjalankan perintah tersebut dan menempelkan:
   - Status **`Video Decode`** serta bagian **`Video Acceleration Information`** (dan bila ada warning/error relevan) dari `chrome://gpu`.
   - Hasil uji apakah flag `--load-extension` masih memuat ekstensi uji di `google-chrome-stable 159.0.8154.58-1` (berhasil atau diabaikan).
   - Output `xprop WM_CLASS` dari jendela Chrome App Mode (`--app=https://www.tiktok.com`) untuk nilai `StartupWMClass` di `.desktop`.
   - Konfirmasi/inspeksi selektor `data-e2e` / `href` / `aria-label` aktual di `tiktok.com` bila diperlukan.
3. Executor menandai task `T0` di `TASKS.md` menjadi **`WAITING_USER`**, berhenti, dan menunggu jawaban pengguna sebelum mengunci flag GPU final dan melanjutkan ke implementasi penuh.

### Checkpoint 2 — Phase 5 (Verifikasi End-to-End GUI & Login Live)
1. Hanya masuk ke checkpoint ini setelah seluruh verifikasi otomatis (`T7`) **lulus 100%**.
2. Executor memberikan checklist terstruktur untuk pengguna uji secara live:
   - Login akun TikTok 1x di profil terisolasi `tiks` (pastikan bertahan setelah restart).
   - Cek `chrome://media-internals` saat memutar video FYP: pastikan `kVideoDecoderName` memakai decoder hardware dan codec bukan VP9/AV1 saat filter aktif.
   - Amati kelancaran scroll & penggunaan CPU dibanding Chrome biasa.
   - Uji fungsi wajib: FYP, Following, Search (`/`), Inbox/Notifikasi, Profile, Like (`L`), Komentar (`C` buka drawer, ketik & kirim tanpa bocor shortcut).
   - Uji seluruh shortcut keyboard, Overlay Pengaturan In-Page (`Alt+,` & tombol gear di dalam sidebar), serta pengelompokan ikon di menu/taskbar Cinnamon.
3. Executor menandai `T8` di `TASKS.md` sebagai **`WAITING_USER`**. Jika ada selektor DOM TikTok yang meleset, minta pengguna menempelkan cuplikan `outerHTML` elemen terkait agar executor memperbaikinya dengan presisi.

---

## 4. Kontrak Antar-Modul (Interface Contract)

Semua berkas di `extension/` dan `tests/` wajib mematuhi kontrak persis berikut:

### A. Storage & Sinkronisasi (`extension/scripts/settings.js`)
- **`chrome.storage.local` key**: `"tiks_settings"` (memakai skema default dari `SPEC.md` Bagian 4).
- **Mirror ke `window.localStorage`** (agar terbaca sinkron pada milidetik ke-0 oleh `MAIN` world):
  - `"tiks_codec_filter"`: `"1"` (aktif) atau `"0"` (nonaktif). Jika belum ada (`null`), dianggap `"1"`.
  - `"tiks_minimal_mode"`: `"1"` atau `"0"`.
  - `"tiks_no_heavy_css"`: `"1"` atau `"0"`.
- **API Global di `ISOLATED` world (`window.TiksSettings`)**:
  - `DEFAULTS`: objek konfigurasi default (read-only / di-freeze).
  - `load() -> Promise<Settings>`: memuat dari `chrome.storage.local`, merge dengan `DEFAULTS`, sinkronkan ke `localStorage` & `document.documentElement.dataset`.
  - `get() -> Settings`: mengembalikan snapshot sinkron state pengaturan saat ini.
  - `set(partial) -> Promise<Settings>`: merge perubahan, simpan ke `chrome.storage.local`, perbarui mirror `localStorage`, perbarui `document.documentElement.dataset`, dan kirim `CustomEvent("tiks:settings-changed", { detail: next })` pada `window`.
  - `reset() -> Promise<Settings>`: kembalikan semua pengaturan ke `DEFAULTS`.
  - `subscribe(fn) -> () => void`: mendaftarkan listener perubahan pengaturan dan mengembalikan fungsi unsubscribe.

### B. Atribut DOM pada `<html>` (`document.documentElement.dataset`)
- `data-tiks-minimal`: `"1"` | `"0"`
- `data-tiks-no-heavy-css`: `"1"` | `"0"`
- `data-tiks-compact-caption`: `"1"` | `"0"`
- `data-tiks-sidebar`: `"collapsed"` | `"open"`
- `data-tiks-comments`: `"collapsed"` | `"open"`

### C. Custom Events Antar-Skrip (pada `window`)
- `"tiks:settings-changed"` — `detail`: objek `Settings` lengkap.
- `"tiks:toggle-sidebar"` — toggle `data-tiks-sidebar` (`collapsed` ↔ `open`).
- `"tiks:toggle-comments"` — toggle `data-tiks-comments` (serta klik tombol komentar TikTok bila diperlukan).
- `"tiks:open-settings"` / `"tiks:toggle-settings"` — buka atau toggle Overlay Pengaturan In-Page.
- `"tiks:toast"` — `detail: { message: string }`.

### D. Kontrak Perilaku UI & Playback
- **`autoPauseInactive`**: hanya menjeda video aktif ketika `document.visibilityState === "hidden"` (`visibilitychange`) serta menjeda elemen `<video>` yang berada di luar viewport. **JANGAN** menjeda pada event `window.blur` agar pemutaran tetap berjalan ketika jendela `tiks` diletakkan *side-by-side* dengan jendela lain.
- **Akses mouse saat Sidebar `collapsed`**: sediakan **tepat 1 tombol tipis semi-transparan di pojok kiri atas** (`.tiks-sidebar-toggle`) untuk membuka/menutup Sidebar. Tombol Gear Pengaturan ditempatkan **di dalam Sidebar**, sementara shortcut `Alt+,` membuka Overlay Pengaturan kapan saja.
- **Isolasi Overlay & Toast**: Overlay Pengaturan In-Page dirender di dalam **Shadow DOM** (`<div id="tiks-settings-host">`, mode `open`) agar tidak bentrok dengan CSS TikTok. Elemen toast status tidak boleh memblokir klik mouse pada video (`pointer-events: none`).

### E. Kompatibilitas Classic Script & `node --test` (Zero Bundler)
- Skrip yang didaftarkan di `extension/manifest.json` dijalankan sebagai **classic script** (bukan ES module). Jangan memakai `import` / `export` di dalam `extension/scripts/*.js`.
- Pisahkan fungsi logika murni (mis. `shouldBlockCodec(mime, enabled)`, `mergeSettings(raw)`, `isEditableTarget(el)`) dan ekspor secara kondisional dengan guard aman agar dapat di-`require()` oleh `tests/*.test.mjs` di Node.js v26:
  ```js
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { ... };
  }
  ```

---

## 5. Perintah Verifikasi Otomatis Wajib

Alat yang terverifikasi tersedia di mesin ini: `node` (`v26.13.1`), `python3`, `jq`, `desktop-file-validate`, `xprop`, dan `git`. (`shellcheck` **tidak terpasang** di mesin ini sehingga tidak dijadikan syarat wajib.)

Seluruh perintah berikut wajib dijalankan dan **lulus 100%** setiap selesai satu fase dan sebelum meminta Checkpoint 2 (`Phase 5`):

```bash
bash -n bin/tiks install.sh uninstall.sh
node --check extension/scripts/*.js
jq empty extension/manifest.json
desktop-file-validate desktop/tiks.desktop
node --test tests/*.test.mjs
```

---

## 6. Pembagian Wewenang Git & Branching (Opsi A — User Urus Git, Executor Urus Kode)

1. **Seluruh operasi Git dilakukan sendiri oleh pengguna**:
   - Inisialisasi (`git init -b main`), pembuatan branch baru per fase (`feat/phase-1-launcher`, `feat/phase-2-extension-core`, `feat/phase-3-minimal-ui`, `feat/phase-4-playback-settings`, `fix/<topik>`), `git add`, `git commit`, merge ke `main`, penghapusan branch lokal, tag, remote GitHub, dan `git push` sepenuhnya dipegang oleh pengguna.
2. **Tugas executor per fase**:
   - Bekerja langsung di branch / working tree yang sedang aktif saat diminta pengguna.
   - Menulis/memperbarui kode, memperbarui [`TASKS.md`](./TASKS.md), dan menjalankan seluruh verifikasi otomatis (Bagian 5).
   - Melaporkan daftar file yang berubah & hasil verifikasi agar pengguna dapat me-review, me-commit, dan me-merge ke `main`.
3. **Integritas `.gitignore`**:
   - Pastikan `.gitignore` tetap mengabaikan `LOCAL_GIT_GUIDE.md` serta berkas sementara/profil uji (`*.tmp`, `*.bak`, `*.log`, `chrome-profile/`, `tiks-gpu-test/`).
