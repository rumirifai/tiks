# Papan Progres & Log Temuan — `tiks`

Legenda Status: `TODO` | `IN_PROGRESS` | `WAITING_USER` | `DONE` | `BLOCKED`

---

## 1. Daftar Task (`T0`–`T8`)

| ID | Fase | Deskripsi Singkat | Mode | Status |
|---|---|---|---|---|
| `T0` | Phase 0 | Verifikasi runtime Chrome 159 (flag VA-API di `chrome://gpu`, status `--load-extension`, `xprop WM_CLASS`, inspeksi selektor DOM awal) | HITL (Checkpoint 1) | `DONE` |
| `T1` | Phase 1 | Pastikan `.gitignore` tetap utuh, lalu buat `bin/tiks`, `assets/tiks.svg`, `desktop/tiks.desktop`, `install.sh`, `uninstall.sh` + lulus `bash -n` & `desktop-file-validate` | Otomatis | `DONE` |
| `T2` | Phase 2 | Buat `extension/manifest.json`, `settings.js`, `codec-filter.js` (`MAIN` world, `document_start`), & basis `minimal.css` (matikan efek CSS berat) | Otomatis | `DONE` |
| `T3` | Phase 2 | Buat & jalankan unit test `tests/codec-filter.test.mjs` dan `tests/settings.test.mjs` (`node --test`) | Otomatis | `DONE` |
| `T4` | Phase 3 | Implementasikan `dom-cleaner.js` & lengkapi `minimal.css` (fokus video, 1 tombol toggle sidebar kiri atas, sidebar collapsible, comment drawer, caption 2 baris expand, sembunyikan distraksi, SPA hooks) | Otomatis | `DONE` |
| `T5` | Phase 4 | Implementasikan `playback-ux.js` (shortcut lengkap + input guard, volume persisten, speed cycle + toast, `visibilitychange` auto-pause, auto-scroll, matikan auto-slide foto `disablePhotoAutoSlide`) & `tests/playback-ux.test.mjs` | Otomatis | `DONE` |
| `T6` | Phase 4 | Implementasikan `settings-ui.js` (tombol Gear di dalam Sidebar + Overlay Pengaturan In-Page dalam Shadow DOM + `G`) | Otomatis | `DONE` |
| `T7` | Phase 5 | Jalankan seluruh suite verifikasi otomatis (`bash -n`, `node --check`, `jq`, `desktop-file-validate`, `node --test`) hingga bersih 100% | Otomatis | `TODO` |
| `T8` | Phase 5 | Verifikasi End-to-End GUI live bersama pengguna (`chrome://media-internals`, login, FYP/Following/Search/Inbox/Profile/Like/Komentar, shortcut, ikon menu Cinnamon) | HITL (Checkpoint 2) | `TODO` |

---

## 2. Log Temuan Phase 0 (Diisi Executor Setelah Checkpoint 1)

- **Tanggal Verifikasi**: `2026-12-18`
- **Set Flag GPU Chrome 159 Final**: `--ignore-gpu-blocklist --enable-gpu-rasterization --use-gl=angle --use-angle=gl --enable-zero-copy --enable-features=AcceleratedVideoDecodeLinuxGL,AcceleratedVideoDecodeLinuxZeroCopyGL,VaapiVideoDecodeLinuxGL,VaapiIgnoreDriverChecks`
- **Status `chrome://gpu`**:
  - `Video Decode`: `Hardware accelerated`
  - `Video Acceleration Information`: `Decode h264 baseline/main/high (16x16–4096x4096)`, `Decode vp8 (16x16–4096x4096)`, `Decode hevc main & main still-picture (16x16–8192x8192)`; tidak ada VP9/AV1.
  - Catatan warning/error (jika ada): zero-copy bekerja langsung tanpa perlu `--no-zero-copy`; quirk CLI Chrome 159 memblokir argumen `chrome://...` langsung (jatuh ke New Tab, perlu ketik manual di address bar).
- **Status `chrome://media-internals`** (saat memutar TikTok, diverifikasi 2026-12-22):
  - `kVideoDecoderName`: `"VaapiVideoDecoder"` (hardware decode GPU Intel HD 520 aktif)
  - Codec aktif dengan filter ON: `"hevc"` (`profile: "hevc main"`, `720x816`); tidak ada laporan `kVideoFramesDropped`
- **Status `--load-extension` di `google-chrome-stable 159.0.8154.58-1`**: `IGNORED -> pakai one-time Load unpacked via tiks --extensions`
- **Output `xprop WM_CLASS` jendela `--app=https://www.tiktok.com`**: `WM_CLASS(STRING) = "www.tiktok.com", "Google-chrome"` (`StartupWMClass=www.tiktok.com` cocok persis)
- **Selektor DOM Aktual Terverifikasi (`data-e2e` / `href` / `aria-label`)**:
  - Sidebar & navigasi inti (`For You`, `Following`, `Search`, `Inbox`, `Profile`): `nav-foryou`, `nav-following`, `nav-search`, `nav-search-icon`, `nav-profile`, `nav-more-menu`, `search-box`, `search-box-button`, `search-user-input`, `search-common-link`, `tiktok-logo`, `top-login-button` *(Inbox diverifikasi saat signed-in di Phase 5)*.
  - Item disembunyikan (`LIVE`, `Explore`, `Friends`, `Upload`, promo, footer): `nav-explore`, `nav-live`, `nav-upload`, `nav-short-drama`, `copyright` *(plus elemen `Friends`/promo saat signed-in)*.
  - Feed video, tombol interaksi (`Like`, `Comment`, `Bookmark`, `Share`), caption, comment drawer: `see-more-icon`, `desc-span-*` *(tombol interaksi feed & comment drawer saat signed-in diverifikasi lanjut di Phase 3 & Phase 5)*.

---

## 3. Log Catatan & Deviasi Executor

- **Phase 0 (`T0`) & Phase 1 (`T1`)**: Chrome 159 memblokir URL `chrome://...` yang dikirim via CLI (otomatis jatuh ke New Tab) dan mengabaikan `--load-extension`. `bin/tiks` disesuaikan agar menghapus `--try-load-extension` dan mencetak petunjuk manual yang jelas pada mode `--gpu` dan `--extensions`. Ditemukan juga selektor distraksi tambahan `nav-short-drama` dan `copyright` di DOM awal TikTok untuk disembunyikan di Phase 3.
- **Phase 2 (`T2` & `T3`)**: `extension/manifest.json` sementara hanya mendaftarkan skrip Phase 2 (`codec-filter.js` di `MAIN` world, `settings.js` + `minimal.css` di `ISOLATED` world) agar siap langsung di-*Load unpacked* tanpa error file hilang sebelum Phase 3 & 4 dibuat. `codec-filter.js` juga membungkus `navigator.mediaCapabilities.decodingInfo` selain `MediaSource.isTypeSupported` dan `HTMLMediaElement.canPlayType`.
- **Phase 3 (`T4`)**: Verifikasi live Phase 2 oleh pengguna (`2026-12-22`) memastikan `kVideoDecoderName: "VaapiVideoDecoder"` dan codec `"hevc"` (`"hevc main"`). `dom-cleaner.js` memakai deteksi perubahan `window.location.pathname` di siklus `MutationObserver` (plus `popstate`/`hashchange`) karena `ISOLATED` world tidak mencegat `history.pushState` milik `MAIN` world. Disediakan slot `#tiks-sidebar-footer-slot` di bagian bawah sidebar untuk tombol Gear di Phase 4 (`settings-ui.js`). Setelah uji visual pengguna, `bin/tiks` diubah ke portrait 9:16 mengambang **`420,668`** & URL `/foryou` (agar baris tombol Profile pas tanpa terpotong serta tetap mengambang di layar `1366x768`), guard `isSafeToHideContainer` + penghapusan selektor substring lebar mencegah layar blank saat resize sempit, topbar disembunyikan penuh di luar route `search`, komentar menjadi bottom sheet pada `≤ 768px`, bug self-undoing `display: none -> 0x0` diperbaiki, drawer sidebar adaptif dibuat ramping **`68px`** (rail ikon rapat tanpa celah kosong bekas `h2`/wrapper distraksi) pada `< 1072px` serta **`220px`** pada desktop lebar `>= 1072px`, dan tombol Back kontekstual (`.tiks-back-btn`) ditambahkan khusus untuk halaman non-feed saat sidebar tertutup.
- **Temuan DOM Photo Mode (Untuk Phase 4 `T5`)**: Hasil inspeksi DevTools pengguna (`2026-12-22`) menunjukkan VT foto slide memakai `DivPhotoPlayerContainer` / `DivSwiperContainer` dengan `.swiper.swiper-initialized.swiper-horizontal` (`hasSwiperInstance: false` di `ISOLATED`/tanpa properti `swiper` pada DOM node) dan elemen `<audio>` terpisah (`paused: false`). Target Phase 4 (`disablePhotoAutoSlide: true` default): hentikan auto-slide carousel agar slide hanya berpindah secara manual, tanpa menjeda `<audio>` latar kecuali pengguna menekan pause secara eksplisit.
- **Phase 4 (`T5` & `T6`)**: Menambahkan `disablePhotoAutoSlide: true` (plus mirror `localStorage` `tiks_disable_photo_autoslide`) di `settings.js`, `photo-slide-guard.js` di `MAIN` world (`document_end`, menghentikan `autoplay` dan memblokir `slideNext()` otomatis kecuali tepat setelah interaksi manual pengguna tanpa menyentuh `<audio>`), `playback-ux.js` (shortcut lengkap termasuk `Alt+←` back + input guard Shadow DOM + volume/speed persisten + `visibilitychange` auto-pause tanpa `window.blur` + `autoScroll`), `settings-ui.js` (tombol Gear di `#tiks-sidebar-footer-slot` + Shadow DOM `#tiks-settings-host` + toast `pointer-events: none`), serta `tests/playback-ux.test.mjs`.
