# Audit GPU, VA-API, & Runtime Chrome — `tiks`

Dokumen ini memisahkan secara tegas antara **fakta lingkungan mesin yang telah terverifikasi langsung** dengan **hipotesis teknis serta langkah verifikasi live** yang wajib dijalankan oleh executor sebelum mengunci flag akhir launcher.

---

## 1. Fakta Lingkungan Mesin (Terverifikasi 2026-12-17)

Data berikut diambil langsung dari laptop target melalui inspeksi CLI (`uname`, `/etc/os-release`, `env`, `lspci`, `lscpu`, `free`, `dpkg`, `vainfo`):

| Komponen | Nilai Terverifikasi |
|---|---|
| **OS & Desktop** | Linux Mint 22.3 (Zena), Cinnamon, sesi **X11** (`XDG_SESSION_TYPE=x11`, `XDG_CURRENT_DESKTOP=X-Cinnamon`) |
| **Kernel** | `Linux 7.0.0-44-generic` (`x86_64`) |
| **CPU** | Intel(R) Core(TM) i5-6300U @ 2.40GHz (Skylake, 2 core / 4 thread) |
| **RAM** | 7,6 GiB fisik (+ 2,0 GiB swap) |
| **GPU** | Intel Corporation Skylake GT2 `[HD Graphics 520]` (`00:02.0`) |
| **VA-API Runtime** | `libva 2.12.0`, VA-API version `1.20.0`, driver `Intel iHD driver 24.1.0` (`/usr/lib/x86_64-linux-gnu/dri/iHD_drv_video.so`) |
| **Browser** | `google-chrome-stable` versi `159.0.8154.58-1` (paket `.deb` native; `/usr/bin/google-chrome-stable` -> `/opt/google/chrome/google-chrome`) |

### Kapabilitas Hardware Video Decode (`vainfo` — `VAEntrypointVLD`)

**Didukung oleh GPU Intel HD Graphics 520:**
- `VAProfileH264ConstrainedBaseline`
- `VAProfileH264Main`
- `VAProfileH264High`
- `VAProfileHEVCMain`
- `VAProfileVP8Version0_3`
- `VAProfileMPEG2Simple` & `VAProfileMPEG2Main`
- `VAProfileJPEGBaseline`

**TIDAK didukung oleh GPU Intel HD Graphics 520 (berdasarkan daftar `VAEntrypointVLD`):**
- **VP9** (tidak ada `VAProfileVP9Profile*`)
- **AV1** (tidak ada `VAProfileAV1Profile*`)

---

## 2. Analisis Akar Masalah Lag & Kualitas Buruk

Kombinasi **i5-6300U (2 core / 4 thread)** + **Intel HD Graphics 520** + **RAM 7,6 GiB** + **Chrome di X11** menjelaskan mengapa TikTok web terasa sangat lambat dan kualitas videonya sering anjlok:

1. **Software Decoding di CPU akibat VA-API tidak aktif secara default di X11**  
   Pada banyak instalasi Chrome Linux (khususnya di X11), akselerasi video decode berbasis VA-API tidak selalu aktif otomatis. Jika decode jatuh ke CPU (`FFmpegVideoDecoder`), prosesor 2-core harus menanggung decoding video sekaligus eksekusi JavaScript SPA TikTok.
2. **Keterbatasan Codec Skylake (Tidak ada HW Decode VP9 & AV1)**  
   Jika Chrome mengiklankan dukungan `vp9` / `av01` dan TikTok mengirim stream VP9 atau AV1, driver `iHD` pada Skylake GT2 **tetap tidak bisa mempercepat decode via GPU** sehingga pemutaran pasti jatuh ke decoder CPU (`VpxVideoDecoder` / `Dav1dVideoDecoder`).
3. **Penurunan Bitrate/Resolusi Otomatis (ABR Downgrade)** *(hipotesis mekanisme player yang perlu diamati di `chrome://media-internals`)*  
   Ketika CPU kewalahan melakukan software decoding, frame video banyak terbuang (*dropped frames*). Player adaptif (ABR) umumnya merespons kondisi tersebut dengan menurunkan resolusi dan bitrate ke profil yang lebih rendah sehingga video terlihat buram/pecah.
4. **Beban Rendering DOM & CSS SPA TikTok pada RAM 8 GB**  
   Efek `backdrop-filter: blur(...)`, animasi/transisi berulang, sidebar, panel promo, preview hover, serta tumpukan elemen feed saat scroll panjang menambah tekanan GPU compositing, CPU layout/paint, dan memori.

---

## 3. Kandidat Flag GPU Chrome X11 (Untuk Diuji & Diverifikasi Live)

> **Catatan Kritis:** Nama feature flag internal Chromium pada versi `159.0.8154.58-1` dapat berubah dibanding versi-versi terdahulu. Daftar di bawah adalah **kandidat awal** untuk lingkungan **X11 + Intel iHD** dan **wajib diverifikasi secara live** melalui `chrome://gpu` dan `chrome://media-internals`.

Set kandidat awal untuk `bin/tiks` (profil terisolasi `~/.local/share/tiks/chrome-profile`):

```bash
--ignore-gpu-blocklist
--enable-gpu-rasterization
--enable-zero-copy
--use-gl=angle
--use-angle=gl
--enable-features=AcceleratedVideoDecodeLinuxGL,AcceleratedVideoDecodeLinuxZeroCopyGL,VaapiVideoDecodeLinuxGL,VaapiIgnoreDriverChecks
```

**Variabel lingkungan opsional untuk uji diagnostik (hanya jika `iHD` gagal terdeteksi oleh Chrome):**
- Default sistem sudah membuka `/usr/lib/x86_64-linux-gnu/dri/iHD_drv_video.so` (`LIBVA_DRIVER_NAME=iHD` sebagai fallback eksplisit jika perlu).
- Jangan tambahkan flag Wayland (`--ozone-platform=wayland`, dll.) karena sesi desktop terverifikasi berjalan di **X11** (`XDG_SESSION_TYPE=x11`).

---

## 4. Prosedur Verifikasi Live (Wajib di Phase 0)

Executor harus menjalankan Chrome dengan profil uji terpisah dan memeriksa dua halaman diagnostik internal berikut:

### Langkah A — Cek Status GPU (`chrome://gpu`)
1. Jalankan Chrome App/normal dengan `--user-data-dir=/tmp/tiks-gpu-test` + kandidat flag GPU, lalu buka `chrome://gpu`.
2. Periksa bagian **Graphics Feature Status**:
   - `Video Decode`: harus bernilai **`Hardware accelerated`** (bukan `Software only, hardware acceleration unavailable`).
   - `Rasterization` / `Compositing`: idealnya `Hardware accelerated`.
3. Periksa bagian **Video Acceleration Information**:
   - Pastikan profil decode H.264 (`Decode h264 main`, `Decode h264 high`) dan/atau HEVC tercantum dengan resolusi maks (mis. hingga `4096x4096` / `3840x2160`).
4. Periksa **Log Messages** di bagian bawah `chrome://gpu`: catat jika ada error/warning terkait `VA-API`, `ANGLE`, atau `zero-copy` (jika zero-copy menyebabkan glitch/gagal di Skylake X11, uji tanpa `--enable-zero-copy` dan tanpa `AcceleratedVideoDecodeLinuxZeroCopyGL`).

### Langkah B — Cek Decoder Aktif saat Memutar TikTok (`chrome://media-internals`)
1. Buka `https://www.tiktok.com` di jendela uji dan putar beberapa video FYP.
2. Buka tab/jendela kedua ke `chrome://media-internals`, pilih player aktif untuk video TikTok.
3. Verifikasi properti berikut:
   - `kVideoDecoderName`: harus menunjukkan decoder hardware (misalnya `VaapiVideoDecoder`, atau `MojoVideoDecoder` yang membungkus hardware decoder; bukan `FFmpegVideoDecoder`, `VpxVideoDecoder`, atau `Dav1dVideoDecoder`).
   - Codec stream (`kVideoCodecName` / info track): pastikan ketika filter codec `vp9`/`av1` aktif, stream yang diterima adalah **H.264 (`avc1`)** atau **HEVC (`hvc1`/`hev1`)**, bukan `vp9` / `av1`.
   - `kVideoFramesDropped`: pantau agar tetap rendah/stabil setelah buffering awal.

### Langkah C — Perbandingan CPU & Kelancaran Scroll (Before vs. After)
1. Uji kondisi baseline (tanpa flag GPU & tanpa ekstensi) selama ~30–60 detik scroll FYP, catat rata-rata CPU (`top`/`htop`) dan gejala frame drop.
2. Uji kondisi dengan flag GPU terverifikasi + ekstensi `tiks` aktif selama ~30–60 detik scroll FYP, catat penurunan CPU serta kelancaran transisi video.

---

## 5. Catatan Penting Chrome 159 (`--load-extension`)

Sejak Chrome 137+, build resmi Google Chrome (`google-chrome-stable`) membatasi atau mengabaikan flag CLI `--load-extension` pada banyak skenario keamanan. Karena mesin ini menjalankan **`google-chrome-stable` 159.0.8154.58-1**:

1. Executor **wajib menguji terlebih dahulu** apakah `--load-extension=/path/to/extension` masih dimuat otomatis oleh `google-chrome-stable 159.0.8154.58-1` pada `--user-data-dir` terisolasi.
2. **Jika `--load-extension` diabaikan oleh Chrome 159**:
   - Jangan membuang waktu mencari cara mengakali biner Chrome.
   - `bin/tiks` harus menyediakan mode **`tiks --extensions`** (membuka jendela profil `tiks` dengan instruksi menuju `chrome://extensions`), dan `install.sh` / panduan setup mengarahkan langkah **one-time *Load unpacked*** ke folder ekstensi `tiks`.
   - Karena profil `~/.local/share/tiks/chrome-profile` terisolasi dan persisten, ekstensi yang sudah di-*Load unpacked* satu kali akan tetap aktif pada setiap peluncuran `tiks` (`--app=https://www.tiktok.com`) berikutnya.

---

## 6. Hasil Verifikasi Live Phase 0 (2026-12-18)

Seluruh temuan berikut telah diverifikasi langsung pada `google-chrome-stable 159.0.8154.58-1` (Linux Mint 22.3 Cinnamon X11, Intel HD Graphics 520):

- **Set Flag VA-API Final (Terverifikasi `Hardware accelerated`)**:
  ```bash
  --ignore-gpu-blocklist
  --enable-gpu-rasterization
  --use-gl=angle
  --use-angle=gl
  --enable-zero-copy
  --enable-features=AcceleratedVideoDecodeLinuxGL,AcceleratedVideoDecodeLinuxZeroCopyGL,VaapiVideoDecodeLinuxGL,VaapiIgnoreDriverChecks
  ```
- **Status `chrome://gpu`**:
  - `Video Decode`: **`Hardware accelerated`**
  - `Video Acceleration Information` -> `Decoding`:
    - `Decode h264 baseline`: `16x16 to 4096x4096 pixels`
    - `Decode h264 main`: `16x16 to 4096x4096 pixels`
    - `Decode h264 high`: `16x16 to 4096x4096 pixels`
    - `Decode vp8`: `16x16 to 4096x4096 pixels`
    - `Decode hevc main`: `16x16 to 8192x8192 pixels`
    - `Decode hevc main still-picture`: `16x16 to 8192x8192 pixels`
  - Tidak ada profil decode `vp9` maupun `av1` (mengonfirmasi kebutuhan filter codec VP9/AV1 di Phase 2).
- **Status `--load-extension`**: **DIABAIKAN** (`tiks-test` tidak dimuat di `chrome://extensions`, hanya `Google Docs Offline` bawaan). Solusi terkunci: **one-time *Load unpacked*** via `tiks --extensions` pada profil persisten `~/.local/share/tiks/chrome-profile`.
- **Quirk CLI Chrome 159**: Argumen `chrome://gpu` dan `chrome://extensions` dari CLI diblokir/diabaikan oleh Chrome 159 (jatuh ke New Tab), sehingga pengguna perlu mengetik `chrome://gpu` atau `chrome://extensions` secara manual pada address bar (sudah ditangani dengan pesan bantuan di `bin/tiks`).
- **`chrome://media-internals`**: Verifikasi decoder aktif (`kVideoDecoderName`) dan codec aktual saat memutar video TikTok dengan ekstensi filter codec aktif akan dilakukan pada **Phase 5 (`T8`)** setelah ekstensi Phase 2 terpasang.
