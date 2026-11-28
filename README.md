# Unveiled Memories: One Last Night

Undangan digital **Farewell Party HIMARIA 2026** (Kabinet Arkapranata, UGM). Bertema **Masquerade**.

Dokumen ini adalah **spesifikasi + rencana kerja** untuk agent (Antigravity) sekaligus panduan untuk pemilik proyek. Agent mengerjakan **satu fase per waktu**, lalu berhenti agar pemilik bisa mengecek (pola **BUAT → CEK → LANJUT**).

---

## 1. Pengalaman tamu (alur lengkap)

1. Tamu membuka link. Muncul **kolase foto setahun** yang bergerak ke dalam saat di-scroll (efek zoom-in/parallax kedalaman). Teks pembuka di tengah: **"1 Tahun Kabinet Arkapranata HIMARIA UGM"**.
2. Foto terakhir di kolase berubah menjadi **undangan bersegel**. Tamu menekan **"Buka Undangan"**: segel terbuka, **musik mulai**, dan isi undangan muncul.
3. Undangan punya **menu bawah** dengan 7 bagian: **Opening, Invitation, Event, RSVP, Maps, Dresscode, Thanks**.
4. Di bagian **RSVP** ada **countdown** ke hari acara dan tombol menuju **halaman form RSVP** (halaman terpisah).
5. Di form: isi data diri, pilih hadir atau tidak. Kalau **tidak hadir**, selesai. Kalau **hadir**, lanjut ke **pembayaran** (info rekening + unggah foto bukti transfer).
6. Setelah submit: halaman "Terima kasih", lalu tamu otomatis menerima **email Invitation Letter berisi QR**. Data masuk ke **Google Spreadsheet**.
7. Hari H: panitia membuka **halaman scanner** di HP, memindai QR tamu, dan status kehadiran tercatat di spreadsheet yang sama.

**Yang sengaja BELUM dikerjakan** (tahap akhir, jangan dibuat kecuali diminta): tombol "Add to Instagram Story"/kartu share, guestbook.

---

## 2. Keputusan teknis (final, jangan diubah tanpa bertanya)

| Bagian | Pilihan |
|---|---|
| Hosting | GitHub Pages dari folder **`docs/`** (branch `main`). Repo harus **public** (paket gratis). |
| Frontend | HTML + CSS + JavaScript biasa, multi-halaman, **tanpa framework dan tanpa build step** |
| Backend / API | **Google Apps Script Web App** (satu endpoint, router berdasarkan field `action`) |
| Database | **Google Spreadsheet**: satu-satunya sumber data tamu, pembayaran, dan kehadiran |
| Penyimpanan bukti transfer | Folder **Google Drive privat**, diisi lewat Apps Script. Link-nya dicatat di sheet |
| Email | `MailApp` bawaan Apps Script (tanpa domain sendiri) |
| QR | Isinya hanya **UUID tamu**. Gambar QR di email diambil lewat `UrlFetchApp` dari `api.qrserver.com` sebagai gambar inline |
| Scanner | `html5-qrcode` (versi di-pin), halaman `scanner.html` |
| Tidak dipakai | Google Form, Supabase, Vercel, framework JS. (Supabase hanya boleh masuk jika pemilik meminta, misalnya untuk menyimpan bukti transfer.) |

Catatan penting GitHub Pages:
- Pages hanya bisa menyajikan root repo atau folder `/docs`, makanya situs ada di `docs/`.
- Situs dilayani di subpath (`username.github.io/nama-repo/`), jadi **semua path harus relatif** (`css/base.css`, bukan `/css/base.css`).

---

## 3. Aturan wajib untuk agent

1. **Satu fase per waktu.** Di akhir fase: tulis ringkasan (file dibuat/diubah, cara menjalankan, cara tes, hal yang harus dilakukan pemilik secara manual), lalu **berhenti** dan tunggu pemilik mengecek.
2. File di folder `reference/` hanya **inspirasi**. Jangan menyalin kodenya mentah-mentah (lihat 4.4 untuk kekurangan yang harus dihindari).
3. **Tidak ada secret di repo atau frontend.** PIN panitia dan ID folder Drive ada di **Script Properties** Apps Script. URL Web App (`/exec`) boleh ada di frontend karena itu bukan secret.
4. **Semua teks, detail acara, rekening, kontak, nama file foto, dan URL** ada di satu tempat: `docs/js/config.js`. Jangan hardcode di HTML.
5. **Placeholder** (foto, rekening, kontak, jam rundown) harus tampil rapi dan jelas bisa diganti. Foto yang belum ada menampilkan kotak placeholder bertema (nomor + label), bukan gambar rusak.
6. **Validasi di server** (Apps Script) untuk semua input. Validasi di browser hanya untuk kenyamanan.
7. Data dari tamu (nama, dll.) selalu ditampilkan dengan `textContent`, **jangan `innerHTML`**. Di email, nama di-escape HTML.
8. Nilai yang diawali `=`, `+`, `-`, `@` dinetralkan sebelum ditulis ke sel (cegah formula injection).
9. PIN panitia dikirim lewat **body POST**, bukan URL. Batasi percobaan PIN salah.
10. Proses tulis ke Sheet (RSVP, check-in) memakai **`LockService`**.
11. **Mobile-first** (target utama layar 360 sampai 430 px, uji juga 390x844). Di desktop, undangan tampil sebagai **kolom selebar maks 480 px** di tengah dengan latar dekoratif.
12. Hormati **`prefers-reduced-motion`**. Animasi hanya `transform`, `opacity`, `filter`. Jaga performa di HP kelas menengah.
13. Library dari CDN **di-pin ke versi pasti** dan bukan rilis yang baru terbit kurang dari 2 minggu. Hanya host: `cdnjs.cloudflare.com`, `cdn.jsdelivr.net`.
14. Agent **tidak bisa men-deploy Apps Script**. Tulis kodenya di `apps-script/Code.gs`, lalu beri langkah manual yang jelas. Ingatkan: setiap perubahan kode harus **Deploy > Manage deployments > New version**.
15. Jangan mengunduh foto dari internet. Jangan membuat fitur di luar dokumen ini.
16. UI berbahasa Indonesia dengan sentuhan judul berbahasa Inggris (seperti "Opening", "Invitation"). **Copywriting boleh ditulis agent dulu** (hangat, elegan, tidak berlebihan), pemilik akan merevisi.
17. Kalau ada hal yang ambigu, **tanya dulu**. Jangan menebak.
18. Jika tersedia, verifikasi tampilan di browser bawaan pada viewport 390x844 dan 1366x768, lalu lampirkan screenshot di ringkasan fase.

---

## 4. Desain

### 4.1 Palet warna (wajib, dari `reference/ref-palet.png`)

| Nama | Hex | Pakai untuk |
|---|---|---|
| Marun | `#5a1426` | Latar kartu, aksen utama |
| Hitam | `#0e0508` | Latar utama |
| Emas | `#cfa957` | Judul, border, tombol, ornamen |
| Perak | `#bfc3cc` | Teks sekunder, detail |

Turunan yang boleh dipakai: marun lebih gelap `#3b0b17` (gradien latar), teks `#ecdfd6`, serta tint lebih terang atau gelap dari empat warna di atas untuk gradien dan kilau. **Jangan memakai hijau** seperti pada screenshot referensi kolase (itu hanya contoh efek, bukan warna).

### 4.2 Tipografi
- Judul: **Cinzel Decorative** (700). Teks: **Cormorant Garamond** (400/600/italic). Boleh menambah **Cinzel** untuk label kecil dan angka countdown.
- Sediakan fallback font (`Georgia, serif`).

### 4.3 Suasana dan efek Masquerade
Elegan, misterius, mewah, tapi tetap terbaca. Efek yang dirancang (diselesaikan bertahap, terutama di fase T7):
- **Debu emas** halus melayang (canvas ringan, jumlah dibatasi, dimatikan saat reduced-motion)
- **Cahaya lilin** (glow marun-emas yang berkedip pelan di belakang kartu)
- **Kilau emas** yang menyapu judul saat muncul (shimmer)
- **Siluet topeng** melayang di kedalaman jauh pada kolase
- **Tirai beludru** atau amplop yang terbuka saat undangan dibuka
- **Segel lilin** (wax seal) bermotif topeng pada tombol "Buka Undangan"
- **Reveal ala topeng** saat section masuk layar (wipe atau fade-up)
- **Bingkai filigree/ornamen** emas di sudut dan tepi kartu (SVG inline buatan agent)
- Angka countdown bergaya emas dengan transisi halus
- Tombol musik berupa topeng yang berputar pelan saat musik menyala

### 4.4 File referensi (taruh di folder `reference/`, tidak ikut dipublikasikan)

| File | Isi |
|---|---|
| `ref-kolase-1.png` | Kolase foto bergaya "Galeri PIONIR Gadjah Mada". Banyak foto beragam ukuran melayang di kedalaman berbeda: yang jauh kecil dan **blur**, yang dekat besar dan tajam. **Kartu judul** di tengah (kotak berborder putus-putus dengan ornamen di kiri-kanan). |
| `ref-kolase-2.png` | Kondisi setelah scroll masuk lebih dalam: foto besar tajam di kiri, kartu dan ornamen kecil di kejauhan menjadi blur. |
| `ref-palet.png` | Empat lingkaran: marun, hitam (outline emas), emas, perak. |
| `ref-menu.png` | Undangan digital mobile: bingkai ornamen penuh, konten di tengah, **dua tombol musik bulat** di kanan bawah (volume dan play), **menu bawah** dengan ikon + label (tab aktif tersorot). |
| `undangan-referensi.html` | Versi awal undangan masquerade: sumber **teks, struktur, palet, dan SVG topeng**. Boleh dipakai ulang konten dan SVG topeng-nya. |
| `scanner-referensi.html` | Contoh scanner lama (Google Form + Apps Script). Dipakai hanya sebagai gambaran tampilan. |

**Kekurangan `scanner-referensi.html` yang HARUS dihindari:** nama tamu dimasukkan lewat `innerHTML` (risiko injeksi), kunci rahasia dikirim lewat URL (`?key=`) dan disimpan di `localStorage`, tidak ada pembatasan percobaan, tidak ada pencarian nama manual, dan pengecekan tidak atomik.

### 4.5 Layout "shell" undangan
- Satu kolom, `max-width: 480px`, tinggi penuh (`100svh`). Di desktop, kolom ini berada di tengah dengan latar dekoratif gelap.
- Tiap section memiliki `min-height: 100svh`. Gunakan `scroll-snap-type: y proximity` (bukan `mandatory`, karena beberapa section lebih panjang dari layar).
- **Menu bawah tetap** (fixed) dengan 7 ikon SVG inline. Karena ada 7 item, **label hanya tampil di tab aktif** (seperti referensi), kecuali layar ≥ 420 px boleh menampilkan semua. Tab aktif ditentukan oleh `IntersectionObserver`; klik tab melakukan smooth scroll. Hormati safe-area (`env(safe-area-inset-bottom)`).
- **Dua tombol musik** melayang di kanan bawah, di atas menu: (1) mute/unmute, (2) play/pause.
- Tiap section memakai bingkai ornamen yang konsisten.

---

## 5. Konten

### 5.1 Detail acara (sudah final dari pemilik)

| Item | Isi |
|---|---|
| Nama acara | Farewell Party HIMARIA 2026 |
| Judul tema | Unveiled Memories: One Last Night |
| Hari, tanggal | Sabtu, 19 Desember 2026 |
| Open gate | 17.30 WIB |
| Tempat | Ballroom Sagan Heritage Hotel Yogyakarta |
| Alamat | Jalan Kartini 4, Terban, Daerah Istimewa Yogyakarta 55223 |
| Koordinat | `-7.780007, 110.37645` (dari tautan peta pemilik; **verifikasi** ke halaman resmi hotel) |
| Tema | Masquerade |
| Waktu target countdown | `2026-12-19T17:30:00+07:00` |

### 5.2 Isi per section (urutan menu)

1. **Opening**: topeng SVG (dari referensi), judul **Unveiled Memories**, subjudul *One Last Night*, baris "Farewell Party HIMARIA 2026 · Kabinet Arkapranata, UGM". **Tidak ada tombol Daftar di sini.** Fokus ke judul dan suasana.
2. **Invitation**: judul **"Every ending holds a story worth remembering."** Isi paragraf sama dengan `undangan-referensi.html` ("Setahun berjalan, banyak tawa..." sampai "Dengan hormat, kami mengundang kamu ke malam terakhir kita.").
3. **Event**: nama acara, hari dan tanggal, open gate 17.30 WIB, tempat + alamat, tema. Tambah **susunan malam** (rundown) dari referensi, dengan jam pertama menjadi "17.30 Open gate dan registrasi (scan QR)". Jam lain ditandai **sementara** dan mudah diganti di `config.js`. Ada tombol **"Simpan ke Kalender"** (tautan Google Calendar + unduhan `.ics`, zona Asia/Jakarta; jam selesai sementara 22.00).
4. **RSVP**: **countdown** (hari, jam, menit, detik) ke waktu target, teks singkat, info batas daftar (jika `RSVP_DEADLINE` diisi), dan tombol **"Isi RSVP"** ke `rsvp.html`.
5. **Maps**: peta tersemat (iframe `https://www.google.com/maps?q=-7.780007,110.37645&z=16&output=embed`), nama dan alamat hotel, tombol **"Petunjuk Arah"** (Google Maps: `https://www.google.com/maps/dir/?api=1&destination=-7.780007,110.37645`) dan tombol kedua **"Buka di Apple Maps"** (`https://maps.apple.com/?daddr=-7.780007,110.37645`).
6. **Dresscode**: teks "Busana formal bernuansa gelap dan topeng masquerade. Topeng wajib dipakai saat masuk." Empat **swatch palet** (marun, hitam, emas, perak) dengan label. Galeri foto contoh dalam tiga kelompok: **Pria (jas / tuxedo)**, **Wanita (gaun / evening dress)**, **Topeng**. Foto dikosongkan dulu (placeholder).
7. **Thanks**: ucapan terima kasih hangat dari panitia (ditulis agent), kontak narahubung (nama + tautan WhatsApp `wa.me`, placeholder), tautan Instagram HIMARIA (placeholder), footer "HIMARIA UGM · Kabinet Arkapranata".

### 5.3 Halaman RSVP (`rsvp.html`)
Form bertahap:
1. **Data diri**
   - Nama Lengkap, dengan catatan: *"Nama ini akan tercetak di Invitation Letter-mu."* (2 sampai 60 karakter; huruf, spasi, titik, apostrof, tanda hubung)
   - Email, dengan catatan: *"Email ini akan menerima Invitation Letter beserta QR. Pastikan aktif dan benar."*
   - Departemen / Biro (dropdown, whitelist): **PI, KSK, PSDM, Sosial, Akademik, KOMINFO, RIAL, MIKAT, EKRUS**
2. **Kehadiran**: Hadir atau Tidak hadir.
   - **Tidak hadir** → data tersimpan, tampil pesan terima kasih singkat, selesai (tanpa email dan tanpa pembayaran).
   - **Hadir** → lanjut ke pembayaran.
3. **Pembayaran** (hanya jika hadir): nama bank, nomor rekening (dengan tombol **Salin**), atas nama, dan nominal. Semua **placeholder dari `config.js`**. Unggah **foto bukti transfer** (JPG/PNG/WebP, preview, **dikompres di browser** ke maks ±1280 px, JPEG kualitas ±0.8).
4. **Ringkasan dan Kirim.**
5. **Halaman sukses**: *"Terima kasih telah mengisi! Silakan cek email yang barusan kamu masukkan secara berkala untuk mendapatkan Invitation Letter-mu. Jika belum terlihat, cek folder Spam/Promosi."* Tombol **"Kembali ke undangan"** menuju `index.html?buka=1#opening`.

Nama dokumen yang dikirim lewat email: **"Invitation Letter"** (berisi QR sebagai tiket masuk).

---

## 6. Struktur folder dan aset yang disiapkan pemilik

```
/
├─ README.md                       (dokumen ini)
├─ .gitignore                      (termasuk foto-mentah/, node_modules/)
├─ reference/                      (referensi, tidak dipublikasikan)
├─ foto-mentah/                    (opsional, foto asli sebelum dikompres, tidak di-commit)
├─ tools/optimize-images.mjs       (opsional, kompres foto dengan sharp)
├─ apps-script/
│  ├─ Code.gs
│  ├─ appsscript.json
│  └─ README-setup.md
└─ docs/                           (ini yang dipublikasikan GitHub Pages)
   ├─ .nojekyll
   ├─ index.html                   (kolase + undangan)
   ├─ rsvp.html
   ├─ tiket.html                   (tiket digital cadangan, dari tombol di email)
   ├─ scanner.html                 (panitia, noindex)
   ├─ css/  base.css  collage.css  invitation.css  rsvp.css  scanner.css
   ├─ js/   config.js  collage.js  invitation.js  music.js  countdown.js  rsvp.js  tiket.js  scanner.js
   ├─ audio/bgm.mp3
   └─ img/
      ├─ kolase/      kolase-01.jpg ... kolase-10.jpg
      ├─ dresscode/   dresscode-pria-01..03.jpg  dresscode-wanita-01..03.jpg  dresscode-topeng-01..02.jpg
      ├─ ornamen/     (SVG buatan agent)
      └─ og-cover.jpg (1200x630, untuk preview link di WhatsApp)
```

**Cara pemilik mengisi foto:** cukup taruh file dengan **nama persis** di folder yang sesuai (urutan `kolase-01` sampai `kolase-10` = urutan kronologis). Ekstensi default `.jpg`. Kalau memakai `.webp`/`.png`, ubah di `config.js`. Anjuran: lebar maks ±1280 px, ukuran ±200 sampai 400 KB per foto.

Setiap folder foto berisi `PANDUAN.txt` yang menjelaskan nama file yang dibutuhkan.

---

## 7. Data dan konfigurasi

### 7.1 `docs/js/config.js` (satu tempat untuk semua yang akan diganti)

Agent membuat file ini dengan struktur seperti berikut (nilai awal adalah placeholder yang jelas):

```js
window.CONFIG = {
  APPS_SCRIPT_URL: "ISI_SETELAH_DEPLOY",      // URL Web App berakhiran /exec
  SITE_NAME: "Unveiled Memories: One Last Night",
  EVENT: {
    name: "Farewell Party HIMARIA 2026",
    dateText: "Sabtu, 19 Desember 2026",
    startISO: "2026-12-19T17:30:00+07:00",    // target countdown
    endISO:   "2026-12-19T22:00:00+07:00",    // sementara, untuk kalender
    gateOpenText: "17.30 WIB",
    venue: "Ballroom Sagan Heritage Hotel Yogyakarta",
    address: "Jalan Kartini 4, Terban, Daerah Istimewa Yogyakarta 55223",
    lat: -7.780007, lng: 110.37645,
    theme: "Masquerade",
    rundown: [ /* { time, text } ... sementara */ ]
  },
  RSVP_DEADLINE: "",                          // ISO, kosongkan jika belum ada
  DEPARTEMEN: ["PI","KSK","PSDM","Sosial","Akademik","KOMINFO","RIAL","MIKAT","EKRUS"],
  PAYMENT: { bank: "BANK CONTOH", number: "1234567890", holder: "NAMA BENDAHARA", amount: "Rp 000.000" },
  CONTACT: { name: "NAMA PANITIA", wa: "62800000000", instagram: "himaria_ugm" },
  MUSIC: { src: "audio/bgm.mp3", volume: 0.6 },
  PHOTOS: [
    // x,y: offset dari tengah (satuan vw/vh), z: kedalaman px (negatif = jauh), w: lebar vw, ratio, rot: derajat
    { file: "kolase-01.jpg", x: -18, y: -12, z: -700,  w: 62, ratio: "3/2", rot: -3, caption: "" }
    // ... total 10 foto, komposisi seimbang kiri-kanan, ukuran bervariasi
  ],
  DRESSCODE: {
    pria:   ["dresscode-pria-01.jpg","dresscode-pria-02.jpg","dresscode-pria-03.jpg"],
    wanita: ["dresscode-wanita-01.jpg","dresscode-wanita-02.jpg","dresscode-wanita-03.jpg"],
    topeng: ["dresscode-topeng-01.jpg","dresscode-topeng-02.jpg"]
  }
};
```

### 7.2 Spreadsheet

Satu Spreadsheet, dua tab (dibuat otomatis oleh fungsi `setup()` di Apps Script).

**Tab `Registrasi`** (baris 1 = header, dibekukan):

| Kolom | Isi |
|---|---|
| `id` | UUID acak (isi QR) |
| `waktu_daftar` | Timestamp |
| `nama` | Nama lengkap (tercetak di Invitation Letter) |
| `email` | Huruf kecil, unik |
| `departemen` | Salah satu dari whitelist |
| `rsvp` | `Hadir` atau `Tidak Hadir` |
| `bukti_transfer` | Link file di Drive (kosong jika tidak hadir) |
| `status_pembayaran` | `Menunggu` (default) / `Terverifikasi` / `Ditolak`. **Dropdown**, diubah panitia secara manual |
| `email_terkirim` | `TRUE` / `FALSE` |
| `status_kehadiran` | `Belum` (default untuk yang hadir) / `Hadir`. Diubah otomatis saat QR di-scan. `-` untuk yang tidak hadir |
| `waktu_checkin` | Timestamp saat di-scan |
| `catatan` | Catatan panitia (mis. alasan override) |

**Tab `Log`**: `waktu`, `aksi`, `id`, `hasil`, `detail`. Mencatat error dan setiap percobaan check-in (membantu saat debugging di hari H).

### 7.3 Script Properties (Apps Script > Project Settings)

| Key | Isi |
|---|---|
| `COMMITTEE_PIN` | PIN panitia untuk scanner |
| `DRIVE_FOLDER_ID` | ID folder Drive tujuan bukti transfer |
| `SITE_URL` | URL situs GitHub Pages (tanpa slash di akhir) |
| `EVENT_NAME`, `EVENT_DATE_TEXT`, `GATE_TEXT`, `VENUE`, `ADDRESS`, `MAPS_URL` | Data yang dipakai di email |
| `RSVP_DEADLINE` | ISO, opsional. Server menolak RSVP setelah lewat |
| `MAX_REGISTRATIONS` | Batas jumlah yang hadir, opsional |
| `SENDER_NAME` | Nama pengirim email, mis. "Panitia Farewell HIMARIA" |

---

## 8. Fase kerja

Urutan yang disarankan: **Fase 1 → Jalur R (R1 sampai R5) → Jalur T (T1 sampai T7) → Fase Final**. Alasannya, pendaftaran harus bisa dibuka secepatnya. Pemilik boleh membalik urutan Jalur R dan Jalur T; keduanya hanya bergantung pada Fase 1.

Format tiap fase: **Tujuan**, **Tugas agent**, **Cek (pemilik)**.

---

### Fase 1: Fondasi

**Tujuan:** repo, struktur, konfigurasi, dan gaya dasar siap; situs "Hello" tayang di GitHub Pages.

**Tugas agent**
- Buat struktur folder sesuai Bagian 6, `.gitignore`, `docs/.nojekyll`, dan `PANDUAN.txt` di tiap folder foto.
- Buat `docs/js/config.js` sesuai 7.1 (placeholder jelas).
- Buat `docs/css/base.css`: variabel warna (4.1), font (4.2), reset, utilitas, safe-area, gaya tombol dan kartu bertema masquerade, fallback reduced-motion.
- Buat halaman kerangka `index.html`, `rsvp.html`, `scanner.html` (`noindex`), `tiket.html`. Isi cukup judul dan "segera hadir". Tambahkan `<meta>` viewport, Open Graph (`og:title`, `og:description`, `og:image` = `img/og-cover.jpg`), favicon sederhana (SVG topeng).
- Opsional: `tools/optimize-images.mjs` (sharp) yang membaca `foto-mentah/` dan menulis hasil 1280 px, kualitas ±80, ke `docs/img/...` dengan nama sama.
- Beri langkah mengaktifkan Pages: Settings > Pages > Deploy from a branch > `main` / `/docs`.

**Cek**
- [ ] Repo ada di GitHub, `.gitignore` aktif
- [ ] URL Pages terbuka di HP, font tema termuat, tidak ada 404 di tab Network (path relatif benar)
- [ ] `config.js` terbaca (cek lewat console: `CONFIG.EVENT.venue`)
- [ ] Push kecil → situs ikut berubah

---

## Jalur R: Pendaftaran, email, check-in

### R1: Spreadsheet + kerangka Apps Script

**Tujuan:** endpoint hidup dan terhubung ke spreadsheet.

**Tugas agent**
- `apps-script/Code.gs`: `doGet(e)` dan `doPost(e)` dengan router `action` (`ping`, `rsvp`, `guest`, `checkin`, `search`, `stats`), helper respons JSON via `ContentService`, helper membaca Script Properties, helper akses sheet.
- Fungsi **`setup()`**: membuat tab `Registrasi` dan `Log` dengan header di 7.2, membekukan baris 1, memasang **dropdown** untuk `status_pembayaran` dan `status_kehadiran`.
- `apps-script/appsscript.json` dengan zona waktu `Asia/Jakarta`.
- `apps-script/README-setup.md` untuk manusia: buat Spreadsheet → Extensions > Apps Script → tempel kode → isi Script Properties (7.3) → jalankan `setup()` dan setujui izin → Deploy > New deployment > Web app (**Execute as: Me**, **Who has access: Anyone**) → salin URL `/exec` ke `config.js`. Ingatkan: tiap ubah kode harus deploy **versi baru**.
- Di frontend: buat helper `api(action, payload)` yang memakai `fetch` POST dengan body `JSON.stringify(...)` tanpa header kustom (otomatis `text/plain`, menghindari preflight CORS). Implementasikan `ping`.

**Cek**
- [ ] `setup()` menghasilkan dua tab dengan header yang benar dan dropdown
- [ ] Membuka URL `/exec` di browser menampilkan JSON (bukan halaman error)
- [ ] `ping` dari halaman web sukses, tanpa error CORS di console
- [ ] PIN dan ID folder hanya ada di Script Properties, tidak ada di repo

---

### R2: Endpoint RSVP (validasi, bukti transfer, tulis ke sheet)

**Tujuan:** data RSVP aman masuk ke sheet, bukti transfer tersimpan di Drive.

**Tugas agent**
- Implementasikan `action: "rsvp"` dengan payload `{ nama, email, departemen, hadir: "ya"|"tidak", bukti?: { mime, data }, hp, t, requestId }`.
- Validasi server: `RSVP_DEADLINE` (jika terisi), `hp` (honeypot) harus kosong, waktu isi form `t` minimal ±3 detik, nama 2 sampai 60 karakter (huruf Unicode, spasi, `.`, `'`, `-`), email valid (huruf kecil, maks 120), departemen ada di whitelist, `hadir` valid. Jika `hadir = ya`: bukti **wajib**, mime hanya JPEG/PNG/WebP, cek **magic bytes**, ukuran base64 maks ±2,5 MB. Terapkan `MAX_REGISTRATIONS` jika diisi dan batasi percobaan per email lewat `CacheService`.
- Alur: simpan file ke Drive (nama `nama_id8.jpg`, tetap privat) **sebelum** lock → `LockService.tryLock` → cek email yang sudah ada:
  - sudah ada dan `Hadir` → tolak dengan pesan jelas;
  - sudah ada dan `Tidak Hadir` lalu sekarang `hadir` → perbarui baris (belum check-in);
  - belum ada → tambah baris baru dengan `id = Utilities.getUuid()`.
  Lepas lock → bila hadir, panggil `sendInvitation(row)` (stub dulu, diisi di R4) → balas `{ ok, status, emailSent }`.
- Jika file di Drive sudah terlanjur tersimpan tetapi baris ditolak, pindahkan file ke tempat sampah.
- Netralkan formula (aturan 8). Error apa pun ditulis ke tab `Log`, respons ke browser berupa pesan generik tanpa stack trace.

**Cek**
- [ ] Kirim RSVP hadir lewat console (contoh payload ada di `README-setup.md`) → baris baru + file di Drive + link terisi
- [ ] RSVP tidak hadir → baris tersimpan, tanpa file, `status_kehadiran = -`
- [ ] Email sama dua kali (sudah hadir) → ditolak
- [ ] Nama kosong, email ngawur, mime `.exe`, file kebesaran → ditolak server
- [ ] Nama `=1+1` tidak menjadi formula di sel
- [ ] Dua pengiriman bersamaan dengan email sama tidak menghasilkan dua baris
- [ ] Respons tidak membocorkan data tamu lain

---

### R3: Halaman form RSVP

**Tujuan:** `rsvp.html` lengkap sesuai 5.3.

**Tugas agent**
- Bangun form bertahap (stepper dengan indikator progres) sesuai 5.3, bertema masquerade dan konsisten dengan `base.css`.
- Info "nama tercetak di Invitation Letter" dan "email menerima Invitation Letter" harus terlihat jelas (kotak catatan bergaya emas), bukan teks kecil.
- Pembayaran: baca dari `CONFIG.PAYMENT`, tombol **Salin** nomor rekening dengan umpan balik "Tersalin".
- Unggah bukti: validasi tipe dan ukuran awal (maks 8 MB sebelum kompres), preview, kompres via `canvas`, konversi ke base64 untuk payload.
- Kirim: tombol dinonaktifkan selama proses (cegah dobel kirim), teks progres ("Mengunggah bukti...", "Mengirim..."), `requestId` unik per percobaan, penanganan timeout dan jaringan putus dengan pesan ramah dan opsi coba lagi.
- Pemetaan pesan error server ke bahasa ramah. Tampilkan status **RSVP ditutup** (deadline lewat) atau **kuota penuh**.
- Halaman sukses sesuai 5.3, varian bila `emailSent = false` ("Email mungkin tertunda, panitia akan membantu mengirim ulang").
- Honeypot tersembunyi dan field `t` (waktu form dibuka). `autocomplete` yang benar, label dan fokus yang aksesibel. Data form tidak dimasukkan ke URL.

**Cek**
- [ ] Alur hadir: isi data → hadir → pembayaran → kirim → sukses; baris dan file muncul
- [ ] Alur tidak hadir: tidak ada langkah pembayaran, langsung selesai
- [ ] Foto dari galeri iPhone (HEIC) dan Android bisa diunggah dan terkompres
- [ ] Salin rekening bekerja
- [ ] Putus jaringan di tengah kirim → pesan ramah, bisa coba lagi tanpa membuat baris ganda
- [ ] Form nyaman diisi di HP 360 px
- [ ] Tombol "Kembali ke undangan" membuka `index.html?buka=1#opening`

---

### R4: Email Invitation Letter + QR + tiket digital

**Tujuan:** tamu yang hadir menerima Invitation Letter berisi QR; ada cadangan jika gambar QR tidak tampil.

**Tugas agent**
- Implementasikan `sendInvitation(row)` dengan `MailApp.sendEmail`. Subjek: "Invitation Letter · Unveiled Memories: One Last Night". Pengirim: `SENDER_NAME`.
- Email HTML berbasis **tabel dengan CSS inline** (kompatibel Gmail/Outlook), tema marun-hitam-emas, plus versi **teks biasa**. Isi: judul, "Kepada Yth. **<Nama>**" (nama di-escape HTML), paragraf undangan singkat, detail acara (hari, tanggal, open gate, tempat, tema, dresscode), blok **QR** (gambar inline via `inlineImages`, diambil dengan `UrlFetchApp` dari `api.qrserver.com` dengan isi = UUID), kode pendek (8 karakter pertama UUID) sebagai cadangan, tombol **"Buka Tiket Digital"** (`SITE_URL/tiket.html?id=<uuid>`), **"Petunjuk Arah"**, dan **"Simpan ke Kalender"**. Tanpa JavaScript di email.
- Cek `MailApp.getRemainingDailyQuota()` sebelum kirim. Jika kuota habis atau gagal: RSVP tetap tersimpan, `email_terkirim = FALSE`, respons `emailSent: false`.
- Menu kustom di Spreadsheet (`onOpen`): **"Undangan > Kirim ulang email yang belum terkirim"** dan **"Undangan > Kirim ulang ke baris terpilih"**.
- Implementasikan `action: "guest"` (GET) yang **hanya** mengembalikan `nama` (dan status hadir/tidak) berdasarkan `id`.
- `tiket.html`: baca `?id`, validasi format UUID, ambil nama, tampilkan nama + QR yang dibuat di browser (library QR di-pin, tanpa pihak ketiga), serta tips: "Tingkatkan kecerahan layar saat scan". Id tidak valid → pesan "Tiket tidak ditemukan".

**Cek**
- [ ] Email masuk (cek juga Spam) dan tampil benar di Gmail HP dan desktop
- [ ] QR tampil sebagai gambar; scan dengan kamera HP menghasilkan UUID (bukan nama)
- [ ] Nama tercetak benar, termasuk nama dengan apostrof atau karakter khusus
- [ ] Tombol tiket digital, petunjuk arah, dan kalender bekerja
- [ ] `tiket.html` menampilkan QR yang sama dan isinya sama dengan email
- [ ] Menu "kirim ulang" bekerja; kolom `email_terkirim` akurat
- [ ] Tes ke minimal 3 jenis email (Gmail, Outlook/Yahoo, email kampus)
- [ ] Catat kuota harian (±100 penerima/hari untuk Gmail biasa; **cek dokumentasi Google** karena dapat berubah) dibanding jumlah tamu

---

### R5: Scanner check-in panitia

**Tujuan:** panitia bisa memindai QR dengan cepat dan aman; kehadiran tercatat di sheet.

**Tugas agent**
- `action: "checkin"` `{ id, pin, force? }`: periksa `COMMITTEE_PIN` (perbandingan aman), batasi PIN salah (mis. 10 kali lalu kunci 5 menit via `CacheService`). Dalam `LockService`, cari `id`. Hasil:
  - `VALID`: tandai `status_kehadiran = Hadir` dan `waktu_checkin`; kembalikan nama + departemen.
  - `ALREADY`: sudah check-in, kembalikan waktu pertama.
  - `PAYMENT_PENDING`: `status_pembayaran` bukan `Terverifikasi`. Tidak mencatat check-in kecuali `force: true` (override panitia, dicatat di `catatan`).
  - `NOT_ATTENDING`: tamu berstatus Tidak Hadir.
  - `NOT_FOUND`, `BAD_PIN`, `LOCKED`.
  Setiap percobaan dicatat di tab `Log`.
- `action: "search"` `{ q, pin }`: pencarian nama/email (maks 5 hasil, hanya nama, departemen, status) + tombol check-in manual. `action: "stats"`: jumlah terdaftar hadir vs sudah check-in.
- `scanner.html` (`noindex`, tidak ditautkan dari halaman publik): layar **PIN** dulu (PIN hanya di memori/`sessionStorage`, bukan `localStorage`), lalu kamera `html5-qrcode` (versi di-pin), panel hasil besar berwarna (hijau valid, kuning sudah check-in / pembayaran belum terverifikasi, merah tidak valid), tombol **"Tetap izinkan masuk"** untuk override, penghitung "Hadir X / Y", kolom cari manual. Setelah satu scan: jeda dan abaikan QR yang sama selama ±3 detik, jeda pemindaian selama request berjalan, indikator loading. Tampilkan semua teks dengan `textContent`. Coba `navigator.wakeLock` agar layar tidak mati (jika didukung).

**Cek**
- [ ] PIN salah ditolak; setelah beberapa kali salah terkunci sementara
- [ ] Scan QR valid → hijau + nama; sheet terisi `Hadir` dan waktu
- [ ] Scan ulang QR yang sama → kuning + waktu check-in pertama
- [ ] QR ngawur → merah "tidak ditemukan"
- [ ] Pembayaran `Menunggu` → kuning, tidak tercatat sampai "Tetap izinkan masuk" ditekan
- [ ] Dua HP scan QR yang sama bersamaan → hanya satu yang `VALID`
- [ ] Pencarian manual dan check-in manual berfungsi tanpa QR
- [ ] Kamera berjalan di HTTPS (URL Pages), di iPhone Safari dan Android Chrome
- [ ] Waktu respons wajar (1 sampai 3 detik) dan ada indikator loading
- [ ] Nama berisi `<b>x</b>` tampil sebagai teks biasa, bukan huruf tebal

---

## Jalur T: Tampilan

### T1: Kolase foto (zoom-in saat scroll)

**Tujuan:** adegan pembuka seperti `ref-kolase-1.png` dan `ref-kolase-2.png`, bertema masquerade.

**Tugas agent**
- Di `index.html` + `css/collage.css` + `js/collage.js`: bangun **adegan 3D CSS**. Pembungkus berukuran ±600vh dengan **stage `position: sticky`** setinggi `100svh` (scroll native, **tanpa membajak scroll**). Progres `p = scroll / (tinggiPembungkus - tinggiViewport)`.
- Kamera maju di sumbu Z: `camZ = p × totalKedalaman`. Posisi tiap item: `translate3d(x, y, z - camZ)` dengan `perspective` ±900 px. Item yang sudah melewati kamera disembunyikan. **Semakin jauh, semakin blur dan transparan** (blur maks ±8 px); semakin dekat ke titik fokus, semakin tajam. Haluskan dengan lerp di `requestAnimationFrame` (hentikan loop saat tidak ada perubahan atau tab tersembunyi).
- Item adegan: (a) **kartu judul** di tengah di depan: berborder emas putus-putus dengan ornamen filigree di kiri-kanan (terinspirasi referensi, versi masquerade), teks **"1 Tahun Kabinet Arkapranata HIMARIA UGM"**; (b) **10 foto** dari `CONFIG.PHOTOS` dengan posisi `x, y, z, w, ratio, rot` yang disetel tangan agar komposisi seimbang (kiri-kanan, ukuran bervariasi, kedalaman bertahap ±500 sampai 700 px); (c) **5 sampai 8 hiasan** (siluet topeng SVG, serpihan emas) di kedalaman berbeda; (d) **undangan bersegel** (amplop/kartu bertanda segel topeng) sebagai objek paling dalam.
- Kartu judul membesar dan memudar saat melewati kamera (setelah ±12% progres). Petunjuk "Scroll" beranimasi di awal, hilang setelah scroll pertama.
- Foto memakai `object-fit: cover`, border tipis emas, bayangan lembut. **Placeholder** bila file belum ada (`onerror`): kotak bertema dengan nomor ("Foto 03"). Caption (jika diisi) muncul saat foto mendekati fokus.
- Latar: gradien marun gelap ke hitam dengan vignette (bukan hijau).
- Preloader ringan ("Menyiapkan kenangan...") hingga font dan 3 foto pertama siap (batas waktu ±2,5 detik).
- Tautan kecil **"Lewati"** di pojok untuk melompat ke undangan bersegel.
- **Reduced-motion:** ganti dengan galeri vertikal sederhana (judul lalu foto berurutan, lalu undangan bersegel).
- Tombol "Buka Undangan" muncul di akhir (progres ≥ 0,97) berupa **segel lilin**; sementara hanya stub (diaktifkan di T2). **Tidak ada tombol Daftar.**

**Cek**
- [ ] Scroll terasa halus di HP kelas menengah (tanpa patah), dan di desktop
- [ ] Foto jauh blur, foto dekat tajam; judul terlihat jelas di awal
- [ ] Foto kosong menampilkan placeholder rapi; menaruh file asli bernama `kolase-01.jpg` otomatis menggantikannya
- [ ] Komposisi seimbang, tidak ada foto menabrak tepi layar secara jelek di 360 px
- [ ] "Lewati" dan mode reduced-motion berfungsi
- [ ] Total aset awal wajar (cek tab Network)

---

### T2: Buka undangan + musik + shell + menu bawah

**Tujuan:** transisi dari kolase ke undangan, musik, dan kerangka navigasi seperti `ref-menu.png`.

**Tugas agent**
- Klik **"Buka Undangan"** (ini interaksi pengguna, **wajib** karena browser memblokir autoplay dan scroll tidak dihitung sebagai interaksi): (1) mulai audio dari `CONFIG.MUSIC.src` (loop, fade-in volume 0 ke `CONFIG.MUSIC.volume` selama ±2 detik; bila file belum ada, gagal dengan tenang dan sembunyikan kontrol musik), (2) animasi **segel pecah + tirai/amplop terbuka** (±1,8 detik), (3) sembunyikan kolase, tampilkan **shell undangan**.
- Shell sesuai 4.5: kolom 480 px, 7 section kerangka dengan `id`: `opening`, `invitation`, `event`, `rsvp`, `maps`, `dresscode`, `thanks`; **menu bawah** dengan ikon SVG inline dan label tab aktif; **dua tombol musik** (mute dan play/pause); latar dekoratif di desktop.
- `js/music.js`: simpan status di `sessionStorage`, jeda saat tab tersembunyi (`visibilitychange`) dan lanjut bila sebelumnya menyala.
- Dukungan `?buka=1` (dari tombol kembali di RSVP): lewati kolase, langsung tampilkan shell di `#opening`. Karena autoplay tidak bisa jalan, musik dalam keadaan jeda dan muncul petunjuk halus "Ketuk ▶ untuk musik".

**Cek**
- [ ] Musik tidak menyala sebelum klik; menyala setelah klik di iPhone Safari dan Android Chrome
- [ ] Mute dan play/pause bekerja; musik berhenti saat tab disembunyikan
- [ ] Transisi mulus, tidak ada kilatan layar kosong
- [ ] Menu bawah: klik pindah section, tab aktif ikut berubah saat scroll
- [ ] `index.html?buka=1#opening` langsung menampilkan undangan
- [ ] Di desktop tampil sebagai kolom 480 px di tengah

---

### T3: Section Opening dan Invitation

**Tugas agent**
- Isi sesuai 5.2 nomor 1 dan 2. Bingkai ornamen filigree, topeng SVG di Opening (pakai ulang dari referensi), judul dengan efek kilau emas. **Tanpa tombol Daftar.**
- Animasi masuk section (reveal bergaya topeng/fade-up) via `IntersectionObserver`.

**Cek**
- [ ] Teks sesuai spesifikasi; "Invitation" berjudul **"Every ending holds a story worth remembering."**
- [ ] Terbaca jelas (kontras) di HP; tidak ada tombol Daftar di Opening
- [ ] Animasi tidak mengganggu dan mati pada reduced-motion

---

### T4: Section Event dan Maps

**Tugas agent**
- **Event** sesuai 5.2 nomor 3, termasuk rundown (jam sementara ditandai) dan tombol **Simpan ke Kalender** (Google Calendar: `https://calendar.google.com/calendar/render?action=TEMPLATE&text=...&dates=20261219T173000/20261219T220000&ctz=Asia/Jakarta&location=...&details=...`, serta `.ics` dibuat di JavaScript dengan `TZID=Asia/Jakarta`). Semua data dari `config.js`.
- **Maps** sesuai 5.2 nomor 5: iframe peta tersemat (lazy-load), nama + alamat, tombol Petunjuk Arah (Google Maps) dan Apple Maps.

**Cek**
- [ ] Tanggal, hari, jam, tempat, alamat tepat sesuai 5.1
- [ ] Kalender: event muncul dengan tanggal dan zona waktu benar (WIB)
- [ ] Peta menunjuk ke Sagan Heritage Hotel (verifikasi titiknya); tombol petunjuk membuka aplikasi/web Maps
- [ ] Peta tersemat tidak merusak layout di 360 px

---

### T5: Section RSVP (countdown)

**Tugas agent**
- `js/countdown.js`: hitung mundur ke `CONFIG.EVENT.startISO` (hari, jam, menit, detik) dengan tampilan angka emas. Setelah waktu lewat tampilkan "Malam terakhir kita sedang berlangsung" / "Terima kasih sudah hadir" (bergantung `endISO`).
- Teks ajakan singkat, info batas daftar bila `RSVP_DEADLINE` diisi, dan tombol **"Isi RSVP"** ke `rsvp.html`. Jika deadline sudah lewat, tombol berubah menjadi info "Pendaftaran ditutup".

**Cek**
- [ ] Countdown akurat (bandingkan dengan jam HP), memakai zona WIB walau HP berzona lain
- [ ] Tombol membuka `rsvp.html`; tombol kembali dari RSVP mengarah ke `index.html?buka=1#opening`
- [ ] Tidak lag saat countdown berjalan

---

### T6: Section Dresscode dan Thanks

**Tugas agent**
- **Dresscode** sesuai 5.2 nomor 6: teks, 4 swatch palet berlabel, tiga galeri (Pria, Wanita, Topeng) dari `CONFIG.DRESSCODE` dengan placeholder bertema bila file belum ada. Lightbox sederhana untuk memperbesar foto (opsional).
- **Thanks** sesuai 5.2 nomor 7: ucapan hangat, kontak dari `CONFIG.CONTACT` (tautan `wa.me`), Instagram, footer. Tulis copy yang tulus dan tidak klise berlebihan.

**Cek**
- [ ] Swatch warna sama persis dengan palet 4.1
- [ ] Galeri rapi dengan placeholder; foto asli menggantikan placeholder otomatis setelah file ditaruh
- [ ] Tautan WhatsApp dan Instagram benar (setelah kontak diisi)

---

### T7: Polesan masquerade, performa, aksesibilitas, preview link

**Tugas agent**
- Terapkan efek 4.3 yang belum ada (debu emas, cahaya lilin, shimmer, filigree konsisten, tombol musik topeng berputar), **satu per satu**, dan ukur dampaknya. Jika FPS turun di HP kelas menengah, kurangi atau buang efeknya.
- Audit: kontras teks, ukuran tap target ≥ 44 px, urutan fokus keyboard, `aria-label` pada menu dan tombol musik, `alt` pada gambar bermakna, `lang="id"`.
- Optimasi: `loading="lazy"` untuk gambar di luar viewport awal, ukuran gambar sesuai, tidak ada skrip yang memblokir render.
- Open Graph: pastikan preview link di WhatsApp menampilkan judul, deskripsi, dan `og-cover.jpg` (1200x630). Buat gambar OG sementara dari SVG bila pemilik belum menyediakannya.

**Cek**
- [ ] Tampilan memuaskan secara visual dan tetap ringan di HP pemilik
- [ ] Tes Lighthouse mobile (Performance, Accessibility) tanpa masalah besar
- [ ] Tempel link di WhatsApp (chat sendiri): preview benar (catatan: WhatsApp meng-cache preview, jadi tes dengan parameter `?v=2` bila perlu)
- [ ] Seluruh alur dari kolase sampai RSVP lancar di iPhone dan Android

---

### Fase Final: Pengerasan dan gladi resik

**Tugas agent**
- Audit keamanan akhir: cari secret di repo (`git log -p`, kata `PIN`, `SECRET`, `COMMITTEE`), pastikan tidak ada `innerHTML` untuk data tamu, semua endpoint memvalidasi input, deploy Apps Script terbaru yang dipakai `config.js`.
- Buat `PANDUAN-PANITIA.md` singkat: cara membuka scanner, PIN, arti warna hasil scan, cara cek manual, cara verifikasi pembayaran (ubah `status_pembayaran` di sheet), dan cara kirim ulang email.

**Cek (pemilik)**
- [ ] Semua placeholder sudah diganti: rekening, kontak, jam rundown, foto, musik, `og-cover.jpg`
- [ ] PIN panitia diganti dari nilai uji; file bukti di Drive hanya dibagikan ke panitia yang perlu
- [ ] Kuota email cukup untuk jumlah tamu (atau pengiriman dibagi beberapa hari)
- [ ] Gladi resik check-in bersama 3 sampai 5 teman: QR valid, QR dobel, lupa QR (cari manual), pembayaran belum verifikasi
- [ ] Ekspor daftar tamu (PDF/CSV) sebagai cadangan offline; siapkan hotspot/sinyal cadangan di venue
- [ ] Semua panitia penjaga pintu tahu PIN dan URL scanner

---

## 9. Cara memakai di Antigravity

1. Buat folder project, taruh `README.md` ini di root, dan taruh file referensi di `reference/` dengan nama persis seperti di 4.4.
2. Buka folder itu di Antigravity.
3. Awali chat dengan:
   ```
   Baca README.md sampai habis, termasuk file di reference/.
   Kita kerjakan per fase sesuai urutan di Bagian 8.
   Mulai dari Fase 1. Setelah selesai, tulis ringkasan dan BERHENTI.
   Jangan lanjut ke fase berikutnya sebelum aku bilang lanjut.
   ```
4. Setelah agent selesai, jalankan **Cek** fase itu satu per satu. Jika ada yang gagal, laporkan: apa yang kamu lakukan, apa yang terjadi, perangkat/browser, dan pesan error atau screenshot.
5. Jika semua centang, bilang: **"Lanjut ke fase R1"** (dan seterusnya). Tugas lengkap ada di dokumen ini, tidak perlu menempel ulang.
6. Commit di akhir tiap fase (`git commit -m "fase R1 selesai"`).

Tips:
- Review sendiri kode `Code.gs` dan `rsvp.js`, itu bagian paling sensitif.
- Jangan biarkan agent mengerjakan beberapa fase sekaligus; bug jadi sulit dilacak.
- Setiap kali `Code.gs` berubah, **deploy versi baru** di Apps Script, kalau tidak perubahan tidak terpakai.
- Detail fitur Antigravity (tempat menaruh rules, dll.) bisa berubah antarversi. Jika bingung, tempel Bagian 3 di chat pertama.

---

## 10. Jadwal dan prioritas

Acara: **Sabtu, 19 Desember 2026**. Rencana mundur yang disarankan:

| Kapan | Target |
|---|---|
| Minggu pertama | Fase 1 dan Jalur R (R1 sampai R5) jalan ujung ke ujung; pendaftaran bisa dibuka |
| Minggu kedua | Jalur T (T1 sampai T6); foto, musik, dan detail asli dimasukkan |
| **Sabtu 12 Des (H-7)** | **Freeze fitur.** Hanya perbaikan bug dan polesan (T7) |
| **Rabu 16 Des (H-3)** | **Gladi resik** check-in dan uji semua perangkat |
| 19 Des | Hari H |

Jika waktu mepet, yang **wajib**: Fase 1, R1 sampai R5, T2 dan T3 sampai T6 versi sederhana. Yang bisa disederhanakan: efek di T1 dan T7.
