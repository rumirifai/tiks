# Spesifikasi Arsitektur & UI — `tiks`

> **Dokumen terkait:** Baca [`AGENTS.md`](./AGENTS.md) untuk aturan kerja executor, kontrak antar-modul, validasi otomatis, & checkpoint *Human-in-the-Loop*, serta [`TASKS.md`](./TASKS.md) untuk pelacak progres & log temuan Phase 0.

## 1. Tujuan & Non-Tujuan

### Tujuan Utama
1. **Menghilangkan lag parah dan meningkatkan kualitas/kelancaran pemutaran TikTok web** di laptop Linux Mint (Intel Core i5-6300U, Intel HD Graphics 520, RAM 7,6 GiB, X11, Chrome 159) dengan memastikan hardware video decoding (VA-API) bekerja, mencegah pengiriman codec VP9/AV1 yang tidak didukung HW decode Skylake, memangkas efek CSS mahal, dan menonaktifkan video di latar belakang.
2. **Menyederhanakan dan menata ulang tampilan TikTok web** menjadi antarmuka minimalis yang berfokus pada video di tengah, tanpa elemen distraksi, namun tetap nyaman dipakai sehari-hari.

### Kebutuhan Fungsional Wajib
Pengguna **harus tetap dapat menggunakan seluruh fitur personal TikTok** secara normal di sesi Chrome resmi:
- Login akun TikTok (sesi persisten di profil terisolasi)
- **For You Page (FYP)** personal
- **Following** feed
- **Like**, **Komentar** (baca & tulis), **Bookmark**, **Share**
- **Search**
- **Profile**
- **Inbox / Notifikasi**

### Non-Tujuan & Batasan Keras
- **Tidak** melakukan reverse-engineering, spoofing header, atau pemanggilan private API TikTok di luar sesi browser resmi.
- **Tidak** mengakali atau membypass CAPTCHA, anti-bot challenge, atau verifikasi keamanan akun.
- **Tidak** menyertakan fitur pengunduh video atau penghapus watermark.
- **Tidak** menggunakan bundler/Node.js/npm untuk membangun ekstensi (`zero build`).

---

## 2. Keputusan Arsitektur Terkunci (Hasil `/grill-me`)

1. **Mode Peluncuran & Isolasi Profil**  
   Menjalankan aplikasi desktop terpisah via **Chrome App Mode** portrait 9:16 mengambang (`--window-size=420,668 --app=https://www.tiktok.com/foryou`, tetap bebas di-resize dan tidak memenuhi layar laptop `1366x768`) dengan profil terisolasi di `~/.local/share/tiks/chrome-profile`, launcher `bin/tiks` (di-symlink ke `~/.local/bin/tiks`), dan entry menu desktop di `~/.local/share/applications/tiks.desktop`.
2. **Strategi Optimasi Performa (Intel HD 520)**  
   Paket lengkap yang tetap dapat dikendalikan pengguna:
   - Flag GPU/VA-API di launcher `bin/tiks` (berdasarkan hasil verifikasi `GPU_AUDIT.md`).
   - Filter codec `vp9` / `vp09` / `av01` / `av1` di `MAIN` world (`document_start`), dapat di-toggle ON/OFF lewat pengaturan in-page.
   - Penonaktifan CSS berat (`backdrop-filter: blur`, box-shadow berlapis, animasi/transisi dekoratif non-esensial), dapat di-toggle.
   - Auto-pause video ketika jendela tersembunyi/minimized/pindah workspace (`visibilitychange` saat `document.visibilityState === "hidden"`) atau ketika elemen `<video>` berada di luar viewport, dapat di-toggle. **Tidak** menjeda pada `window.blur` agar pemutaran tetap jalan saat dipakai *side-by-side* dengan jendela lain.
3. **Gaya Tata Letak Minimalis**  
   **Portrait 9:16 Mengambang + Sidebar & Komentar Collapsible**:
   - Jendela default berasio portrait 9:16 mengambang (`420x668`, bebas di-resize hingga desktop lebar tanpa broken/blank) dan langsung membuka `/foryou`.
   - Video penuh/terpusat; navbar atas (topbar) disembunyikan penuh di luar halaman Search.
   - Tombol interaksi inti (Like, Komentar, Bookmark, Share, Volume/Mute) tetap terlihat rapi sebagai overlay kanan bawah pada viewport portrait (`≤ 768px`) atau di samping video pada viewport lebar.
   - **Sidebar kiri** dalam kondisi collapsed/tersembunyi secara default, dibuka/tutup lewat **tepat 1 tombol tipis semi-transparan di pojok kiri atas** (`.tiks-sidebar-toggle`) atau shortcut `B`. Saat terbuka, lebar sidebar bersifat adaptif: rail ikon ramping **`68px`** pada viewport sempit (`< 1072px`, saat TikTok hanya merender ikon) dan **`220px`** pada desktop lebar (`>= 1072px`, saat TikTok merender label teks).
   - **Tombol Back kontekstual (`.tiks-back-btn`)** hanya tampil di halaman non-feed (`profile`, `search`, `video`, `messages`, `other`) saat sidebar tertutup, agar halaman FYP tetap bersih dengan 1 tombol `☰`.
   - **Panel komentar** tersembunyi secara default; dibuka sebagai **bottom sheet** pada viewport portrait (`≤ 768px`) atau **drawer samping kanan** pada viewport lebar saat pengguna mengklik tombol komentar video atau menekan shortcut `C` (menutup juga dengan `C` atau `Esc`).
4. **Elemen Navigasi & Informasi**  
   - **Dipertahankan** di sidebar collapsible: `For You`, `Following`, `Search` (plus shortcut `/`), `Inbox / Notifikasi`, `Profile`, dan tombol `Pengaturan tiks` (ikon gear).
   - **Caption**: ditampilkan ringkas maksimal **2 baris** (`line-clamp: 2`); klik caption akan memperluas teks penuh.
   - **Disembunyikan total**: menu `LIVE`, `Explore`, `Friends`, `Upload`, banner/tombol promo `Get App` / `Get Coins`, daftar `Suggested accounts`, serta footer/tautan legal yang memenuhi ruang.
5. **Kontrol UX & Pengaturan In-Page**  
   - Karena Chrome App Mode (`--app`) menyembunyikan toolbar ekstensi browser, seluruh konfigurasi diakses melalui **Overlay Pengaturan In-Page** (dibuka via **ikon gear di dalam Sidebar** atau shortcut `G` kapan saja).
   - Paket shortcut keyboard lengkap, volume persisten, seeker/progress bar responsif, cycle kecepatan putar (`1x`, `1.25x`, `1.5x`, `2x`) dengan toast feedback, serta toggle **Auto-scroll** ke video berikutnya saat video berakhir.
6. **Tech Stack**  
   - Ekstensi Chrome **Manifest V3** murni **Vanilla JS + CSS** (tanpa bundler, tanpa `node_modules`), dengan unit test `node --test` bawaan Node.js.
   - Launcher **Bash (`bin/tiks`)**, skrip instalasi/uninstall (`install.sh`, `uninstall.sh`), `.desktop` launcher, dan ikon `assets/tiks.svg`.
7. **Cakupan Tahap Ini**  
   - Hanya dokumen perencanaan & handoff di `/home/kyoukaruri/code/tiks/` (`AGENTS.md`, `TASKS.md`, `GPU_AUDIT.md`, `SPEC.md`, `PLAN.md`). Implementasi kode dikerjakan oleh executor pada tahap berikutnya.

---

## 3. Struktur Direktori Target Proyek `tiks`

Struktur berikut adalah target yang harus dibangun oleh executor di `/home/kyoukaruri/code/tiks/`:

```text
/home/kyoukaruri/code/tiks/
├── .gitignore
├── AGENTS.md
├── GPU_AUDIT.md
├── PLAN.md
├── SPEC.md
├── TASKS.md
├── assets/
│   └── tiks.svg
├── bin/
│   └── tiks
├── desktop/
│   └── tiks.desktop
├── install.sh
├── uninstall.sh
├── extension/
│   ├── manifest.json
│   ├── styles/
│   │   └── minimal.css
│   └── scripts/
│       ├── settings.js
│       ├── codec-filter.js
│       ├── dom-cleaner.js
│       ├── playback-ux.js
│       └── settings-ui.js
└── tests/
    ├── codec-filter.test.mjs
    ├── settings.test.mjs
    └── playback-ux.test.mjs
```

### Tanggung Jawab Tiap Komponen

1. **`bin/tiks`** (Bash launcher):
   - Menentukan root repo relatif terhadap lokasi skrip (`readlink -f`) agar tetap bekerja saat dipanggil lewat symlink `~/.local/bin/tiks`.
   - Memastikan direktori profil `~/.local/share/tiks/chrome-profile` ada.
   - Mendukung argumen CLI:
     - *(tanpa argumen)*: menjalankan `google-chrome-stable --user-data-dir=... --app=https://www.tiktok.com` + flag GPU terverifikasi (+ `--load-extension=...` jika terbukti bekerja di Chrome 159).
     - `--gpu`: membuka profil `tiks` ke `chrome://gpu` (dengan address bar).
     - `--extensions`: membuka profil `tiks` ke `chrome://extensions` untuk one-time *Load unpacked* atau reload ekstensi saat pengembangan.
     - `--normal`: membuka profil `tiks` sebagai jendela Chrome biasa ke `https://www.tiktok.com` (memudahkan akses DevTools / `chrome://media-internals`).
     - `--no-gpu-flags`: menjalankan tanpa flag GPU kustom untuk A/B benchmarking atau fallback.
     - `--help`: menampilkan ringkasan penggunaan.

2. **`desktop/tiks.desktop` & `assets/tiks.svg` & `install.sh` / `uninstall.sh`**:
   - `install.sh` menyalin/me-link `bin/tiks` ke `~/.local/bin/tiks`, menyalin ikon ke `~/.local/share/icons/hicolor/scalable/apps/tiks.svg`, menulis `~/.local/share/applications/tiks.desktop` dengan path absolut yang benar, dan menjalankan `update-desktop-database` (jika tersedia).
   - `desktop/tiks.desktop` **wajib** menyertakan `StartupWMClass=...` yang cocok persis dengan output `xprop WM_CLASS` jendela `--app=https://www.tiktok.com` di Cinnamon X11 (umumnya `www.tiktok.com` atau `chrome-www.tiktok.com__-Default` — **harus diverifikasi langsung** di Phase 1).
   - `uninstall.sh` menghapus symlink `~/.local/bin/tiks`, `.desktop`, dan ikon; **jangan menghapus** `~/.local/share/tiks/chrome-profile` secara diam-diam kecuali pengguna memberi flag `--purge` agar login tidak hilang tidak sengaja.

3. **`extension/manifest.json` (MV3)**:
   - `manifest_version`: `3`
   - `permissions`: `["storage"]`
   - `host_permissions`: `["https://www.tiktok.com/*", "https://*.tiktok.com/*"]` (opsional jika hanya content_scripts, cukup `matches` pada `content_scripts`)
   - `content_scripts`:
     - Entry 1 (`MAIN` world, `run_at: "document_start"`): `["scripts/codec-filter.js"]` pada `https://*.tiktok.com/*`.
     - Entry 2 (`ISOLATED` world, `run_at: "document_start"`): `styles/minimal.css` + `["scripts/settings.js", "scripts/dom-cleaner.js", "scripts/playback-ux.js", "scripts/settings-ui.js"]` pada `https://*.tiktok.com/*`.

4. **`extension/scripts/settings.js`**:
   - Menyediakan namespace `window.TiksSettings` untuk skrip di `ISOLATED` world.
   - Membaca/menulis konfigurasi ke `chrome.storage.local` di bawah key `tiks_settings`.
   - **Sinkronisasi ke `localStorage` (`tiks_codec_filter`, `tiks_minimal_mode`, dll.)** serta menempelkan atribut state di `document.documentElement.dataset` (mis. `data-tiks-minimal="1"`, `data-tiks-no-heavy-css="1"`, `data-tiks-sidebar="collapsed"`, `data-tiks-comments="collapsed"`).
   - Memancarkan custom event internal (`tiks:settings-changed`) agar modul lain langsung bereaksi tanpa reload halaman bila memungkinkan (untuk perubahan filter codec, tampilkan notice di UI bahwa perubahan berlaku penuh setelah reload / video berikutnya).

5. **`extension/scripts/codec-filter.js`** (`world: "MAIN"`, `run_at: "document_start"`):
   - Membaca `window.localStorage.getItem("tiks_codec_filter")` secara sinkron di milidetik ke-0 (default dianggap aktif `"1"` jika belum diset, selama mode filter belum dimatikan).
   - Jika aktif, membungkus:
     - `MediaSource.isTypeSupported(mime)` (dan `ManagedMediaSource.isTypeSupported` jika ada)
     - `HTMLMediaElement.prototype.canPlayType(mime)`
   - Mengembalikan `false` / `""` jika `mime` mengandung pola codec VP9 atau AV1 (`/vp0?9|av0?1/i`), dan meneruskan ke implementasi asli untuk codec lainnya (H.264/AVC, HEVC, AAC, dll.).
   - Menyediakan fallback/pengaman: jika `window.localStorage.getItem("tiks_codec_filter") === "0"`, langsung pass-through ke fungsi browser asli tanpa modifikasi apa pun.

6. **`extension/styles/minimal.css` & `extension/scripts/dom-cleaner.js`**:
   - CSS berbasis atribut pada `<html>` (`html[data-tiks-minimal="1"] ...`) sehingga fitur minimalis dan heavy-CSS killer dapat dimatikan/dinyalakan secara dinamis.
   - `dom-cleaner.js` menggunakan `MutationObserver` (di-debounce/rAF agar tidak memicu CPU spike) serta hook perubahan URL SPA (`history.pushState`, `history.replaceState`, `popstate`) untuk:
     - Menandai elemen distraksi dengan class/atribut internal (mis. `.tiks-hidden`) dan memperbarui state layout.
     - Menyediakan tombol toggle sidebar (`[B]`) dan indikator drawer komentar (`[C]`).
     - Menambahkan perilaku klik-untuk-expand pada caption 2 baris.

7. **`extension/scripts/playback-ux.js`**:
   - Menangani shortcut keyboard (dengan guard ketat agar **tidak** aktif saat fokus di `input`, `textarea`, `[contenteditable="true"]`, atau saat modal search/komentar sedang menerima ketikan).
   - Daftar shortcut wajib:
     - `J` / `ArrowDown`: video berikutnya
     - `K` / `ArrowUp`: video sebelumnya
     - `Space`: play / pause video aktif
     - `ArrowLeft` / `ArrowRight`: mundur / maju 5 detik pada video aktif
     - `M`: mute / unmute
     - `L`: klik tombol Like pada video aktif
     - `C`: buka / tutup drawer komentar
     - `V`: toggle caption / subtitle (`CC`) pada video aktif
     - `B`: buka / tutup sidebar kiri
     - `/`: fokus ke kolom Search (buka sidebar jika perlu)
     - `S`: siklus kecepatan pemutaran (`1.0x` → `1.25x` → `1.5x` → `2.0x` → `1.0x`) + tampilkan toast status singkat
     - `G`: buka / tutup Overlay Pengaturan In-Page
     - `Escape`: tutup Overlay Pengaturan, atau tutup drawer komentar jika terbuka
   - Volume persisten: simpan `savedVolume` (dan status mute) ketika pengguna mengubah volume, lalu terapkan kembali saat video baru dimuat (`loadedmetadata` / `play`).
   - Auto-pause: dengarkan `document.visibilitychange` (jeda saat `document.visibilityState === "hidden"`) dan jeda `<video>` di luar viewport (terkendali setting `autoPauseInactive`). **Jangan** menjeda pada `window.blur` agar pemutaran tetap jalan saat dipakai *side-by-side*.
   - Auto-scroll: jika `autoScroll: true`, saat video aktif memicu `ended` (mematikan atribut `loop` pada video aktif bila perlu), picu navigasi ke video berikutnya.
   - Matikan auto-slide foto (Phase 4 — `disablePhotoAutoSlide: true` default): menghentikan auto-slide pada VT foto/carousel (`.swiper.swiper-initialized` di dalam `DivPhotoPlayerContainer`) sehingga slide hanya bergeser saat pengguna menggeser/menekan panah manual, sambil mempertahankan `<audio>` latar tetap diputar normal (dan ikut pause jika pengguna menekan tombol pause secara eksplisit).

8. **`extension/scripts/settings-ui.js`**:
   - Menyisipkan tombol gear (`Pengaturan tiks`) **di dalam Sidebar** (akses mouse lewat tombol tipis pojok kiri atas untuk membuka Sidebar; tidak menambah tombol gear mengambang terpisah saat Sidebar tertutup) serta mendengarkan shortcut `G` kapan saja.
   - Merender **Overlay Pengaturan In-Page** menggunakan **Shadow DOM** (mode `open` pada host `<div id="tiks-settings-host">`) agar styling panel pengaturan 100% terisolasi dari CSS TikTok dan tidak memengaruhi tata letak halaman.
   - Kontrol yang harus ada di dalam Overlay Pengaturan:
     - Toggle `Mode Tampilan Minimalis` (`minimalMode`)
     - Toggle `Filter Codec VP9/AV1 (Wajib HW H.264/HEVC untuk HD 520)` (`codecFilterVp9Av1`) + tombol cepat *"Reload Halaman"* bila diubah
     - Toggle `Matikan Efek CSS Berat (Blur & Animasi)` (`disableHeavyCss`)
     - Toggle `Auto-Pause Saat Jendela Tidak Aktif` (`autoPauseInactive`)
     - Toggle `Auto-Scroll ke Video Berikutnya` (`autoScroll`)
     - Toggle `Matikan Auto-Slide Foto` (`disablePhotoAutoSlide`)
     - Toggle `Ringkas Caption (Maks 2 Baris)` (`compactCaption`)
     - Pilihan default `Sidebar Collapsed` & `Komentar Collapsed` saat buka app
     - Ringkasan daftar shortcut keyboard & tombol *"Reset ke Default"*.

---

## 4. Skema Pengaturan Default (`tiks_settings`)

```json
{
  "minimalMode": true,
  "codecFilterVp9Av1": true,
  "disableHeavyCss": true,
  "autoPauseInactive": true,
  "autoScroll": false,
  "disablePhotoAutoSlide": true,
  "compactCaption": true,
  "sidebarCollapsed": true,
  "commentsDrawerCollapsed": true,
  "savedVolume": null,
  "playbackRate": 1.0
}
```

---

## 5. Strategi Selektor Tangguh (DOM Resilience)

TikTok menggunakan class CSS hasil hash/obfuscation (seperti `css-1a2b3c4-DivContainer`) yang sering berubah saat deploy. Executor **dilarang bergantung pada hash class acak sebagai selektor utama**. Gunakan urutan prioritas berikut:

1. **Atribut semantik `data-e2e`**: misalnya `[data-e2e="nav-foryou"]`, `[data-e2e="nav-following"]`, `[data-e2e="nav-live"]`, `[data-e2e="nav-explore"]`, `[data-e2e="nav-friends"]`, `[data-e2e="upload-icon"]`, `[data-e2e="like-icon"]`, `[data-e2e="comment-icon"]`, `[data-e2e="browse-close"]`, `[data-e2e="search-user-input"]`, dsb. *(Executor wajib menginspeksi DOM aktual `tiktok.com` saat fase implementasi untuk memverifikasi nama persis `data-e2e` yang berlaku saat ini).*
2. **Atribut `href` / routing**: misalnya `a[href="/foryou"]`, `a[href^="/following"]`, `a[href^="/live"]`, `a[href^="/explore"]`, `a[href^="/friends"]`, `a[href^="/upload"]`.
3. **Atribut aksesibilitas & tag HTML standar**: `aria-label`, `role="navigation"`, `role="dialog"`, `<nav>`, `<aside>`, `<video>`.
4. **Penemuan elemen video aktif untuk kontrol UX**: pilih `<video>` yang berada di dalam viewport (rasio visibilitas terbesar / `IntersectionObserver` atau `getBoundingClientRect()` mendekati pusat viewport), **bukan** selalu `document.querySelector('video')` yang pertama, karena virtual scroll TikTok dapat menyisakan video sebelum/sesudahnya di DOM.
