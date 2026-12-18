# Papan Progres & Log Temuan — `tiks`

Legenda Status: `TODO` | `IN_PROGRESS` | `WAITING_USER` | `DONE` | `BLOCKED`

---

## 1. Daftar Task (`T0`–`T8`)

| ID | Fase | Deskripsi Singkat | Mode | Status |
|---|---|---|---|---|
| `T0` | Phase 0 | Verifikasi runtime Chrome 159 (flag VA-API di `chrome://gpu`, status `--load-extension`, `xprop WM_CLASS`, inspeksi selektor DOM awal) | HITL (Checkpoint 1) | `TODO` |
| `T1` | Phase 1 | `git init -b main` (jika `.git` belum ada), pastikan `.gitignore`, lalu pada branch `feat/phase-1-launcher` buat `bin/tiks`, `assets/tiks.svg`, `desktop/tiks.desktop`, `install.sh`, `uninstall.sh` + lulus `bash -n` & `desktop-file-validate` | Otomatis | `TODO` |
| `T2` | Phase 2 | Buat `extension/manifest.json`, `settings.js`, `codec-filter.js` (`MAIN` world, `document_start`), & basis `minimal.css` (matikan efek CSS berat) | Otomatis | `TODO` |
| `T3` | Phase 2 | Buat & jalankan unit test `tests/codec-filter.test.mjs` dan `tests/settings.test.mjs` (`node --test`) | Otomatis | `TODO` |
| `T4` | Phase 3 | Implementasikan `dom-cleaner.js` & lengkapi `minimal.css` (fokus video, 1 tombol toggle sidebar kiri atas, sidebar collapsible, comment drawer, caption 2 baris expand, sembunyikan distraksi, SPA hooks) | Otomatis | `TODO` |
| `T5` | Phase 4 | Implementasikan `playback-ux.js` (shortcut lengkap + input guard, volume persisten, speed cycle + toast, `visibilitychange` auto-pause, auto-scroll) & `tests/playback-ux.test.mjs` | Otomatis | `TODO` |
| `T6` | Phase 4 | Implementasikan `settings-ui.js` (tombol Gear di dalam Sidebar + Overlay Pengaturan In-Page dalam Shadow DOM + `Alt+,`) | Otomatis | `TODO` |
| `T7` | Phase 5 | Jalankan seluruh suite verifikasi otomatis (`bash -n`, `node --check`, `jq`, `desktop-file-validate`, `node --test`) hingga bersih 100% | Otomatis | `TODO` |
| `T8` | Phase 5 | Verifikasi End-to-End GUI live bersama pengguna (`chrome://media-internals`, login, FYP/Following/Search/Inbox/Profile/Like/Komentar, shortcut, ikon menu Cinnamon) | HITL (Checkpoint 2) | `TODO` |

---

## 2. Log Temuan Phase 0 (Diisi Executor Setelah Checkpoint 1)

- **Tanggal Verifikasi**: _(belum diverifikasi)_
- **Set Flag GPU Chrome 159 Final**: _(belum diverifikasi)_
- **Status `chrome://gpu`**:
  - `Video Decode`: _(belum diverifikasi)_
  - `Video Acceleration Information`: _(belum diverifikasi)_
  - Catatan warning/error (jika ada): _(belum diverifikasi)_
- **Status `chrome://media-internals`** (saat memutar TikTok):
  - `kVideoDecoderName`: _(belum diverifikasi)_
  - Codec aktif dengan filter ON: _(belum diverifikasi)_
- **Status `--load-extension` di `google-chrome-stable 159.0.8154.58-1`**: _(belum diverifikasi — `SUPPORTED` atau `IGNORED -> pakai tiks --extensions`)_
- **Output `xprop WM_CLASS` jendela `--app=https://www.tiktok.com`**: _(belum diverifikasi)_
- **Selektor DOM Aktual Terverifikasi (`data-e2e` / `href` / `aria-label`)**:
  - Sidebar & navigasi inti (`For You`, `Following`, `Search`, `Inbox`, `Profile`): _(belum diverifikasi)_
  - Item disembunyikan (`LIVE`, `Explore`, `Friends`, `Upload`, promo, footer): _(belum diverifikasi)_
  - Feed video, tombol interaksi (`Like`, `Comment`, `Bookmark`, `Share`), caption, comment drawer: _(belum diverifikasi)_

---

## 3. Log Catatan & Deviasi Executor

- _(Kosong — gunakan bagian ini untuk mencatat deviasi kecil, hasil benchmark before/after CPU, atau penyesuaian selektor saat eksekusi.)_
