# Rencana Eksekusi & Handoff — `tiks`

Dokumen ini memandu **agent executor** untuk mengimplementasikan proyek `tiks` di `/home/kyoukaruri/code/tiks/` berdasarkan aturan & kontrak di [`AGENTS.md`](./AGENTS.md), pelacak progres di [`TASKS.md`](./TASKS.md), keputusan desain di [`SPEC.md`](./SPEC.md), dan temuan mesin di [`GPU_AUDIT.md`](./GPU_AUDIT.md).

---

## Prasyarat

- Workspace target: `/home/kyoukaruri/code/tiks/`
- Target sistem: Linux Mint 22.3 Cinnamon (X11), Intel i5-6300U, Intel HD Graphics 520 (`iHD`), `google-chrome-stable` (`159.0.8154.58-1`).
- Prinsip, Verifikasi, & Kebijakan Git:
  - Jangan membuat dependensi `node_modules` / bundler.
  - Jangan mengubah Chrome harian pengguna (`~/.config/google-chrome`). Semua eksperimen & aplikasi berjalan pada `--user-data-dir=/home/kyoukaruri/.local/share/tiks/chrome-profile` (atau folder `/tmp/tiks-gpu-test` untuk uji awal).
  - Jangan menyertakan fitur scraping API internal atau bypass verifikasi/CAPTCHA.
  - **Git Lokal & Branching (Opsi A)**: `main` tetap stabil; gunakan `git init -b main` di awal Phase 1 hanya jika `.git` belum ada, lalu kerjakan tiap fase di branch pendek dari `main` (`feat/phase-1-launcher`, `feat/phase-2-extension-core`, dst.) dengan commit lokal rapi (sertakan pembaruan [`TASKS.md`](./TASKS.md)). Merge ke `main`, tag, & `git push` ke GitHub dilakukan sendiri oleh pengguna.
  - **Verifikasi Otomatis Wajib** sebelum setiap commit fase & sebelum Checkpoint 2: `bash -n`, `node --check`, `jq empty`, `desktop-file-validate`, dan `node --test tests/*.test.mjs` (lihat detail di [`AGENTS.md`](./AGENTS.md)).

---

## Fase Pengerjaan

### Phase 0 — Verifikasi Runtime Chrome 159, VA-API, & `--load-extension` (Checkpoint HITL 1)
**Tujuan:** Memastikan set flag GPU yang benar-benar mengaktifkan `Hardware accelerated` video decode di Chrome 159 X11, sekaligus memastikan mekanisme pemuatan ekstensi melalui kolaborasi terstruktur dengan pengguna (`WAITING_USER`).

1. Executor menyiapkan perintah uji aman dengan profil sementara `/tmp/tiks-gpu-test` menggunakan kandidat flag dari [`GPU_AUDIT.md`](./GPU_AUDIT.md), menandai `T0` sebagai `WAITING_USER` di [`TASKS.md`](./TASKS.md), lalu berhenti menunggu hasil dari pengguna (jangan meluncurkan jendela Chrome GUI secara diam-diam).
2. Pengguna membuka `chrome://gpu` dan menempelkan status aktual:
   - `Video Decode`
   - `Video Acceleration Information`
   - Jika `AcceleratedVideoDecodeLinuxZeroCopyGL` atau `--enable-zero-copy` menyebabkan kegagalan/error di log `chrome://gpu`, executor menyiapkan uji ulang tanpa flag zero-copy dan mendokumentasikan set flag final ke [`GPU_AUDIT.md`](./GPU_AUDIT.md) serta [`TASKS.md`](./TASKS.md).
3. Bersama pengguna, uji apakah `--load-extension` masih memuat ekstensi uji minimal di `google-chrome-stable 159.0.8154.58-1` pada profil terisolasi. Catat hasilnya (berhasil atau diabaikan) ke [`TASKS.md`](./TASKS.md) untuk menentukan perilaku `bin/tiks` dan `install.sh`.
4. Catat nilai `xprop WM_CLASS` pada jendela `--app=https://www.tiktok.com` dan konfirmasi nilai `data-e2e`, `href`, dan `aria-label` aktual dari:
   - Sidebar kiri & item menu (`For You`, `Following`, `Explore`, `Friends`, `LIVE`, `Upload`, `Profile`, `Inbox`, `Search`, `Get App`, `Footer`).
   - Container video feed, tombol interaksi (Like, Comment, Bookmark, Share, Volume), caption, dan drawer/panel komentar.
5. Pastikan `/tmp/tiks-gpu-test` dibersihkan dan log temuan Phase 0 di [`TASKS.md`](./TASKS.md) terisi lengkap sebelum lanjut ke Phase 1.

### Phase 1 — Launcher & Integrasi Desktop
**Tujuan:** Pengguna dapat menjalankan jendela `tiks` sebagai aplikasi desktop terisolasi dari terminal maupun menu aplikasi Cinnamon.

1. Buat ikon vektor sederhana dan bersih di `/home/kyoukaruri/code/tiks/assets/tiks.svg`.
2. Buat `/home/kyoukaruri/code/tiks/bin/tiks` (`chmod +x`):
   - Profil persisten di `${XDG_DATA_HOME:-$HOME/.local/share}/tiks/chrome-profile`.
   - Flag GPU final hasil verifikasi Phase 0.
   - Mode CLI: default (`--app=https://www.tiktok.com`), `--gpu`, `--extensions`, `--normal`, `--no-gpu-flags`, `--help`.
   - Jika `--load-extension` tidak didukung Chrome 159, deteksi bila profil belum memiliki ekstensi terdaftar dan cetak petunjuk singkat (atau tawarkan membuka `--extensions` pada peluncuran awal).
3. Verifikasi `WM_CLASS` jendela `--app=https://www.tiktok.com` di X11 menggunakan `xprop WM_CLASS` agar ikon taskbar Cinnamon mengelompok dengan benar.
4. Buat `/home/kyoukaruri/code/tiks/desktop/tiks.desktop` dengan `StartupWMClass` hasil verifikasi.
5. Buat `/home/kyoukaruri/code/tiks/install.sh` dan `uninstall.sh` (`chmod +x`), lalu uji instalasi ke `~/.local/bin/tiks`, `~/.local/share/icons/...`, dan `~/.local/share/applications/tiks.desktop`.

### Phase 2 — Fondasi Ekstensi MV3 & Optimasi Video
**Tujuan:** Ekstensi termuat di profil `tiks`, filter codec VP9/AV1 bekerja sejak `document_start`, dan efek CSS berat dipangkas.

1. Buat `/home/kyoukaruri/code/tiks/extension/manifest.json` (MV3).
2. Buat `/home/kyoukaruri/code/tiks/extension/scripts/settings.js`:
   - Nilai default sesuai `SPEC.md` Bagian 4.
   - Load/save `chrome.storage.local`, mirror flag penting ke `window.localStorage` (`tiks_codec_filter`, dll.) dan `document.documentElement.dataset`.
3. Buat `/home/kyoukaruri/code/tiks/extension/scripts/codec-filter.js` (`world: "MAIN"`, `run_at: "document_start"`):
   - Override `MediaSource.isTypeSupported` (plus `ManagedMediaSource` bila ada) dan `HTMLMediaElement.prototype.canPlayType` untuk menolak `vp9`/`vp09`/`av01`/`av1` ketika `tiks_codec_filter !== "0"`.
4. Buat basis `/home/kyoukaruri/code/tiks/extension/styles/minimal.css`:
   - Saat `html[data-tiks-no-heavy-css="1"]`, matikan `backdrop-filter`, kurangi `box-shadow` kompleks dan animasi transisi dekoratif (tanpa merusak spinner loading atau transisi penting yang mengganggu fungsi).
5. Buat dan jalankan unit test `node --test`:
   - `/home/kyoukaruri/code/tiks/tests/codec-filter.test.mjs` (uji berbagai MIME `avc1`, `hev1`, `vp9`, `vp09`, `av01` saat filter ON/OFF).
   - `/home/kyoukaruri/code/tiks/tests/settings.test.mjs` (uji merge default, sinkronisasi mirror `localStorage`, dan validasi skema `tiks_settings`).

### Phase 3 — Tata Letak Minimalis & Pembersihan DOM
**Tujuan:** Tampilan terpusat ke video, bebas distraksi, dengan sidebar & panel komentar bersifat collapsible.

1. Implementasikan `/home/kyoukaruri/code/tiks/extension/scripts/dom-cleaner.js`:
   - Gunakan `MutationObserver` ringan (rAF/debounced) dan hook SPA navigation (`pushState`, `replaceState`, `popstate`).
   - Sembunyikan item distraksi (`LIVE`, `Explore`, `Friends`, `Upload`, promo `Get App`/`Get Coins`, `Suggested accounts`, footer) berbasis selektor semantik (`data-e2e`, `href`, `aria-label`).
   - Terapkan mode sidebar collapsible (**tepat 1 tombol toggle tipis semi-transparan di pojok kiri atas** `.tiks-sidebar-toggle` + state `data-tiks-sidebar="collapsed|open"`).
   - Terapkan mode comment drawer collapsible (tersembunyi default; terbuka otomatis saat tombol komentar pada video diklik atau lewat state `data-tiks-comments="open"`).
   - Terapkan caption ringkas maks 2 baris + toggle expand saat diklik.
2. Lengkapi `/home/kyoukaruri/code/tiks/extension/styles/minimal.css` untuk layout responsif pada ukuran layar laptop (1366x768 hingga 1920x1080) sehingga video besar, tombol interaksi tidak terpotong, dan komentar nyaman dibaca saat drawer dibuka.

### Phase 4 — Kontrol Keyboard, UX Pemutaran, & Overlay Pengaturan In-Page
**Tujuan:** Navigasi cepat via keyboard, playback mulus, dan pengguna dapat mengubah semua pengaturan dari dalam jendela app.

1. Implementasikan `/home/kyoukaruri/code/tiks/extension/scripts/playback-ux.js`:
   - Pendeteksi video aktif berbasis posisi viewport (`getBoundingClientRect` / `IntersectionObserver`).
   - Input guard: nonaktifkan shortcut bila fokus di `INPUT`, `TEXTAREA`, `SELECT`, atau elemen `isContentEditable` (uji logikanya di `/home/kyoukaruri/code/tiks/tests/playback-ux.test.mjs`).
   - Implementasi semua shortcut di `SPEC.md` (`J`/`K`/`↑`/`↓`, `Space`, `←`/`→`, `M`, `L`, `C`, `B`, `/`, `S`, `Alt+,`, `Esc`).
   - Volume persisten (`savedVolume`), kecepatan putar (`playbackRate`) + toast visual ringan (`pointer-events: none`), auto-pause (`document.visibilitychange` saat `hidden` + jeda `<video>` di luar viewport, **tanpa** `window.blur`), dan auto-scroll (`ended` dengan penonaktifan loop bila aktif).
2. Implementasikan `/home/kyoukaruri/code/tiks/extension/scripts/settings-ui.js`:
   - Sisipkan tombol Gear **di dalam Sidebar** (plus akses cepat kapan saja via `Alt+,`).
   - Bangun Overlay Pengaturan In-Page dalam **Shadow DOM** (`<div id="tiks-settings-host">`) agar terisolasi dari stylesheet TikTok.
   - Hubungkan semua toggle ke `window.TiksSettings` + tombol *"Reload Halaman"* bila pengguna mengubah `codecFilterVp9Av1`.

### Phase 5 — Verifikasi Otomatis & Checkpoint HITL 2 (End-to-End GUI)
**Tujuan:** Memastikan seluruh fungsi, performa, dan integrasi desktop berjalan tanpa regresi.

1. **Verifikasi Otomatis (`T7` — oleh executor)**: jalankan seluruh perintah wajib di [`AGENTS.md`](./AGENTS.md) (`bash -n`, `node --check`, `jq empty`, `desktop-file-validate`, `node --test tests/*.test.mjs`) dan pastikan lulus 100%.
2. **Verifikasi End-to-End GUI (`T8` — Checkpoint HITL 2 / `WAITING_USER`)**: minta pengguna menjalankan uji live untuk `chrome://media-internals` (`kVideoDecoderName` hardware + codec H.264/HEVC), login persisten, FYP/Following/Search/Inbox/Profile/Like/Komentar, semua shortcut keyboard, Overlay Pengaturan In-Page, perbandingan CPU, dan ikon launcher di menu Cinnamon.

---

## Pitfalls & Edge Cases Kritis (Wajib Diantisipasi Executor)

1. **Chrome 159 mengabaikan `--load-extension`**:  
   Jangan memaksa flag jika Chrome 159 memblokirnya. Pastikan `tiks --extensions` langsung membuka `chrome://extensions` di profil `tiks` dengan instruksi *Load unpacked* sekali pakai yang jelas.
2. **Race Condition `MAIN` world vs `ISOLATED` world saat `document_start`**:  
   `chrome.storage.local.get` bersifat asinkron. Jika `codec-filter.js` menunggu pesan asinkron, TikTok sudah keburu memanggil `MediaSource.isTypeSupported`. Oleh karena itu, status filter **wajib** di-mirror ke `window.localStorage` (`tiks_codec_filter`) supaya `codec-filter.js` membacanya secara sinkron pada frame ke-0.
3. **Navigasi SPA TikTok (Tanpa Full Page Reload)**:  
   Berpindah antara *For You*, *Following*, *Search*, dan *Profile* tidak memuat ulang dokumen. `dom-cleaner.js` harus bereaksi terhadap `pushState`/`replaceState`/`popstate` dan `MutationObserver`, sekaligus memastikan layout halaman *Profile* dan *Search* tidak ikut rusak oleh aturan CSS khusus feed FYP.
4. **Daur Ulang `<video>` & Reset Volume/Speed**:  
   TikTok sering membuat ulang atau mengganti `src` elemen `<video>` saat scroll. Terapkan ulang `savedVolume` dan `playbackRate` pada event `loadedmetadata` dan `play`, tanpa menimpa perubahan manual pengguna yang baru saja dilakukan di slider UI.
5. **Bocornya Shortcut ke Kolom Komentar / Search**:  
   Menekan `Space`, `J`, `K`, `L`, `M`, `C`, `B`, `S`, atau `/` saat mengetik komentar atau kata kunci pencarian **tidak boleh** memicu shortcut pemutar. Cek `event.target` dan `document.activeElement` (termasuk di dalam Shadow DOM) sebelum menangani keydown.
6. **Risiko Video Gagal Putar Bila Hanya Ada VP9/AV1**:  
   Jika sebagian kecil video hanya menyediakan VP9/AV1, toggle `Filter Codec VP9/AV1` di Overlay Pengaturan In-Page harus mudah dimatikan/dinyalakan kembali.
7. **Pengelompokan Ikon Cinnamon (`StartupWMClass`)**:  
   Tanpa `StartupWMClass` yang tepat di `tiks.desktop`, taskbar Cinnamon akan menampilkan ikon Chrome generik atau memisahkan ikon launcher dari jendela aktif. Selalu verifikasi dengan `xprop WM_CLASS` pada jendela app sebenarnya.

---

## Checklist Verifikasi Akhir (Definition of Done)

- [ ] `chrome://gpu` pada profil `tiks` menunjukkan `Video Decode: Hardware accelerated` dan daftar profil H.264/HEVC di *Video Acceleration Information*.
- [ ] `chrome://media-internals` saat memutar video TikTok menunjukkan decoder hardware aktif dan codec bukan VP9/AV1 (saat filter aktif).
- [ ] Konsumsi CPU saat scroll FYP tercatat lebih rendah dan playback tidak patah-patah dibanding Chrome baseline.
- [ ] Login TikTok bertahan antar restart aplikasi (`bin/tiks`).
- [ ] Fitur wajib berfungsi normal: FYP, Following, Search (`/`), Inbox/Notifikasi, Profile, Like (`L`), Komentar (`C` buka drawer, ketik & kirim komentar tanpa bentrok shortcut).
- [ ] Elemen distraksi (`LIVE`, `Explore`, `Friends`, `Upload`, promo, footer) tersembunyi rapi dan caption ringkas 2 baris dapat di-expand.
- [ ] Semua shortcut (`J/K`, `↑/↓`, `Space`, `←/→`, `M`, `L`, `C`, `B`, `/`, `S`, `Alt+,`, `Esc`) dan Overlay Pengaturan In-Page berfungsi, serta toggle setting tersimpan persisten.
- [ ] `install.sh` memasang `tiks` ke menu aplikasi Cinnamon dengan ikon yang benar dan `StartupWMClass` cocok.

---

## Re-plan if:

Executor **harus berhenti dan melakukan re-plan** (tidak meneruskan menebak) jika terjadi salah satu kondisi berikut:
1. **`google-chrome-stable 159.0.8154.58-1` gagal mengaktifkan VA-API `Hardware accelerated`** pada Intel Skylake HD 520 dengan seluruh kombinasi flag X11 yang tersedia di `chrome://gpu` / `chrome://media-internals` (misal karena driver/sandbox issue yang membutuhkan pendekatan wrapper/flag sistem berbeda).
2. **Pemblokiran `MediaSource.isTypeSupported` untuk VP9/AV1 membuat mayoritas video TikTok gagal diputar / blank** (error media source) alih-alih berpindah ke H.264/HEVC.
3. **TikTok melakukan perubahan struktur DOM besar** yang membuat pemisahan drawer komentar atau sidebar collapsible tidak mungkin dilakukan tanpa merusak fungsionalitas tombol klik/scroll native TikTok.
