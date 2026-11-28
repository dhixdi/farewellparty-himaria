# Setup Apps Script — Panduan Langkah demi Langkah

Panduan ini menjelaskan cara menyiapkan backend (Google Apps Script + Spreadsheet)
untuk undangan digital **Unveiled Memories: One Last Night**.

> ⏱ Estimasi waktu: 10–15 menit

---

## 1. Buat Google Spreadsheet baru

1. Buka [Google Sheets](https://sheets.google.com) → **Blank spreadsheet**.
2. Beri nama, misalnya: `Farewell Party HIMARIA 2026`.
3. Biarkan terbuka — kita akan kembali ke sini.

---

## 2. Buka Apps Script Editor

1. Di Spreadsheet tadi, klik **Extensions → Apps Script**.
2. Sebuah tab baru terbuka: editor Apps Script.

---

## 3. Tempel kode

### Code.gs
1. Di editor, hapus isi file `Code.gs` bawaan.
2. Buka file `apps-script/Code.gs` dari repo ini.
3. **Salin seluruh isinya**, lalu tempel di editor.
4. Tekan **Ctrl+S** untuk menyimpan.

### appsscript.json (manifest)
1. Di sisi kiri editor, klik ⚙️ **Project Settings**.
2. Centang **Show "appsscript.json" manifest file in editor**.
3. Kembali ke **Editor** (ikon `< >`).
4. Klik file `appsscript.json` di sidebar.
5. **Ganti seluruh isinya** dengan isi file `apps-script/appsscript.json` dari repo.
6. Simpan (**Ctrl+S**).

> ℹ️ **Catatan izin Drive:** `oauthScopes` di `appsscript.json` harus memakai scope
> `https://www.googleapis.com/auth/drive` penuh (bukan `drive.file`) karena folder
> tujuan bukti transfer dibuat secara manual oleh pemilik di Google Drive, bukan dibuat oleh script.

---

## 4. Isi Script Properties

1. Klik ⚙️ **Project Settings** di sidebar kiri.
2. Scroll ke bawah ke bagian **Script Properties**.
3. Klik **Add script property** untuk tiap property berikut:

| Property | Isi | Keterangan |
|---|---|---|
| `COMMITTEE_PIN` | Contoh: `1234` | PIN untuk scanner panitia. **Ganti sebelum hari H!** |
| `DRIVE_FOLDER_ID` | ID folder Google Drive | Buat folder baru di Drive → salin ID dari URL |
| `SITE_URL` | `https://USERNAME.github.io/REPO` | URL GitHub Pages kamu, **tanpa slash di akhir** |
| `EVENT_NAME` | `Farewell Party HIMARIA 2026` | |
| `EVENT_DATE_TEXT` | `Sabtu, 19 Desember 2026` | |
| `GATE_TEXT` | `17.30 WIB` | |
| `VENUE` | `Ballroom Sagan Heritage Hotel Yogyakarta` | |
| `ADDRESS` | `Jalan Kartini 4, Terban, DIY 55223` | |
| `MAPS_URL` | `https://maps.google.com/maps/dir/?api=1&destination=-7.780007,110.37645` | |
| `SENDER_NAME` | `Panitia Farewell HIMARIA` | Nama pengirim email |
| `RSVP_DEADLINE` | *(kosongkan jika belum ditentukan)* | Format ISO: `2026-12-15T23:59:59+07:00` |
| `MAX_REGISTRATIONS` | *(kosongkan jika tidak dibatasi)* | Angka, misal `150` |

4. Klik **Save script properties**.

---

## 5. Jalankan setup()

1. Kembali ke **Editor** (ikon `< >`).
2. Di dropdown fungsi (di atas), pilih **`setup`**.
3. Klik **▶ Run**.
4. Saat diminta izin: klik **Review permissions** → pilih akun Google → Allow.
5. Tunggu sampai muncul dialog **"✅ Setup selesai!"**.

---

## 6. Deploy sebagai Web App

1. Di Apps Script Editor, klik **Deploy → New deployment**.
2. Klik ⚙️ di samping "Select type" → pilih **Web app**.
3. Isi:
   - **Description**: `v2 — R2 endpoint RSVP`
   - **Execute as**: **Me**
   - **Who has access**: **Anyone**
4. Klik **Deploy**.
5. Salin **Web app URL** (berakhiran `/exec`).

---

## 7. Tempel URL di config.js

Buka `docs/js/config.js`, ganti:
```js
APPS_SCRIPT_URL: "ISI_SETELAH_DEPLOY",
```
menjadi URL yang kamu salin di langkah 6.

---

## 8. Tes

### Tes 1: Buka URL /exec di browser
Harus muncul: `{"ok":true,"msg":"pong","ts":"..."}`

### Tes 2: Ping dari Console
```js
api('ping').then(r => console.log(r))
```

---

## ⚠️ Penting: Tiap Ubah Kode, Deploy Versi Baru

1. Simpan kode (**Ctrl+S**).
2. **Deploy → Manage deployments**.
3. Klik ✏️ (edit) pada deployment aktif.
4. Di dropdown **Version**, pilih **New version**.
5. Klik **Deploy**.

---

## Tes R2: Endpoint RSVP

> ⚠️ Pastikan sudah deploy **versi baru** setelah menempel Code.gs terbaru!

### Tes R2-A: RSVP tidak hadir
Buka situs di browser → F12 → Console → tempel:
```js
api('rsvp', {
  nama: 'Ani Lestari',
  email: 'ani@mail.ugm.ac.id',
  departemen: 'PI',
  hadir: 'tidak',
  hp: '',
  t: Date.now() - 10000,
  requestId: 'test-1'
}).then(r => console.log(r))
```
**Harapan**: `{ok: true, status: "declined", emailSent: false}`.
Cek Spreadsheet: baris baru, `rsvp = Tidak Hadir`, `status_kehadiran = -`.

### Tes R2-B: RSVP hadir (dengan JPEG dummy 1×1 px)
```js
var TINY_JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AKwA//9k=';

api('rsvp', {
  nama: 'Budi Santoso',
  email: 'budi@mail.ugm.ac.id',
  departemen: 'KOMINFO',
  hadir: 'ya',
  bukti: { mime: 'image/jpeg', data: TINY_JPEG },
  hp: '',
  t: Date.now() - 10000,
  requestId: 'test-2'
}).then(r => console.log(r))
```
**Harapan**: `{ok: true, status: "registered", emailSent: false}`.
Cek Spreadsheet: `rsvp = Hadir`, `bukti_transfer` = link Drive. Cek Drive folder: file ada.

### Tes R2-C: Email duplikat (sudah hadir)
Jalankan Tes R2-B lagi dengan email sama (`requestId: 'test-3'`).
**Harapan**: `{ok: false, error: "Email ini sudah terdaftar sebagai peserta hadir"}`.
Tidak ada baris baru di Sheet dan file sementara di Drive otomatis masuk Trash.

### Tes R2-D: Validasi ditolak (nama kosong, email ngawur, mime .exe, file kebesaran)
```js
// Nama kosong → error "Nama harus antara 2 sampai 60 karakter"
api('rsvp', { nama:'', email:'x@x.com', departemen:'PI', hadir:'tidak', hp:'', t:Date.now()-10000 }).then(r=>console.log('nama kosong:', r))

// Email ngawur → error "Format email tidak valid"
api('rsvp', { nama:'Test User', email:'bukan-email', departemen:'PI', hadir:'tidak', hp:'', t:Date.now()-10000 }).then(r=>console.log('email ngawur:', r))

// Departemen palsu → error "Departemen tidak valid"
api('rsvp', { nama:'Test User', email:'t@t.com', departemen:'PALSU', hadir:'tidak', hp:'', t:Date.now()-10000 }).then(r=>console.log('dept palsu:', r))

// Mime bukan gambar / .exe (atau byte EXE berlabel image/jpeg) → ditolak
api('rsvp', {
  nama:'Test User', email:'exe@test.com', departemen:'PI', hadir:'ya',
  bukti:{ mime:'application/x-msdownload', data:'TVqQAAMAAAA=' },
  hp:'', t:Date.now()-10000
}).then(r=>console.log('mime exe:', r))

api('rsvp', {
  nama:'Test User', email:'spoof@test.com', departemen:'PI', hadir:'ya',
  bukti:{ mime:'image/jpeg', data:'TVqQAAMAAAAEAAAA//8AALg=' },
  hp:'', t:Date.now()-10000
}).then(r=>console.log('spoof exe:', r))

// File kebesaran (> ~2,5 MB base64) → error "Ukuran file terlalu besar (maks ~2 MB)"
api('rsvp', {
  nama:'Test User', email:'big@test.com', departemen:'PI', hadir:'ya',
  bukti:{ mime:'image/jpeg', data: TINY_JPEG + 'A'.repeat(2700000) },
  hp:'', t:Date.now()-10000
}).then(r=>console.log('file besar:', r))
```

### Tes R2-E: Cegah formula injection
```js
// 1) "=1+1" langsung ditolak validasi nama (tidak masuk sel sama sekali)
api('rsvp', { nama:'=1+1', email:'formula1@test.com', departemen:'PI', hadir:'tidak', hp:'', t:Date.now()-10000 }).then(r=>console.log('=1+1:', r))

// 2) Nama berawalan "-" (valid di regex nama) masuk sel dengan awalan apostrof "'", bukan formula
api('rsvp', { nama:'-Ani Test', email:'formula2@test.com', departemen:'PI', hadir:'tidak', hp:'', t:Date.now()-10000 }).then(r=>console.log('-Ani:', r))
```
Cek Spreadsheet: `=1+1` tidak masuk sheet, dan `-Ani Test` tersimpan sebagai teks `'-Ani Test` (bukan formula).

### Tes R2-F: Dua pengiriman bersamaan (LockService)
```js
Promise.all([
  api('rsvp', { nama:'Race Satu', email:'race@mail.ugm.ac.id', departemen:'PI', hadir:'tidak', hp:'', t:Date.now()-10000, requestId:'r1' }),
  api('rsvp', { nama:'Race Dua',  email:'race@mail.ugm.ac.id', departemen:'PI', hadir:'tidak', hp:'', t:Date.now()-10000, requestId:'r2' })
]).then(res => console.log(res))
```
**Harapan**: satu sukses (`ok: true`), satu ditolak (`ok: false`), di Sheet hanya ada **1 baris** untuk `race@mail.ugm.ac.id`.

### Tes R2-G: Respons tidak membocorkan data tamu lain
Pastikan respons hanya berisi `{ok, status, emailSent}` atau `{ok: false, error}` (tanpa daftar tamu, email lain, PIN, atau stack trace).

---

---

## Tes R4: Email Invitation + Tiket Digital

> ⚠️ Pastikan sudah deploy **versi baru** setelah menempel `Code.gs` terbaru!
> Di Apps Script: **Deploy → Manage deployments → Edit → New version → Deploy**.

### Tes R4-A: Kirim email undangan secara manual via console

Buka situs di browser → F12 → Console, lalu tempel:

```js
// Ganti uuid dan email dengan data nyata dari sheet Registrasi
api('rsvp', {
  nama: 'Tes Kirim R4',
  email: 'emailmu@gmail.com',
  departemen: 'PI',
  hadir: 'ya',
  bukti: { mime: 'image/jpeg', data: '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AKwA//9k=' },
  hp: '',
  t: Date.now() - 10000,
  requestId: 'test-r4'
}).then(r => console.log(r))
```

**Harapan**: `{ ok: true, status: "registered", emailSent: true }`
Cek inbox email: harus ada email dengan subject "Invitation Letter · Unveiled Memories: One Last Night".

---

### Tes R4-B: Verifikasi endpoint `guest`

```js
// Ambil UUID dari sheet Registrasi (kolom A), ganti di sini
var testUuid = 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx';

api('guest', { id: testUuid }).then(r => console.log(r))
```

**Harapan**:
- Jika UUID terdaftar sebagai Hadir: `{ ok: true, nama: "Nama Peserta", hadir: true }`
- Jika UUID tidak ada: `{ ok: true, found: false, error: "NOT_FOUND" }`
- Jika format UUID salah: `{ ok: false, error: "ID tidak valid" }`

---

### Tes R4-C: Buka halaman tiket digital

```
https://<USERNAME>.github.io/<REPO>/tiket.html?id=<uuid-dari-sheet>
```

**Harapan:**
1. Spinner loading muncul sesaat
2. Kartu tiket tampil: nama peserta, QR code (isi = UUID), kode pendek (8 char), info acara
3. Layar tidak mati (wakeLock aktif)

Coba juga URL dengan UUID palsu:
```
tiket.html?id=00000000-0000-0000-0000-000000000000
```
Harus tampil pesan "Tiket Tidak Ditemukan".

Coba URL tanpa parameter:
```
tiket.html
```
Harus langsung tampil pesan error (tanpa memanggil server).

---

### Tes R4-D: Menu kirim ulang di Spreadsheet

1. Buka Spreadsheet → refresh halaman (Ctrl+R).
2. Pastikan menu **Undangan** muncul di menu bar.
3. Pilih **Undangan → Kirim ulang email yang belum terkirim**.
   - Hanya baris dengan `rsvp = Hadir` dan `email_terkirim = FALSE` yang diproses.
   - Muncul dialog: "Selesai. Terkirim: N | Gagal: M".
4. Pilih satu baris di sheet, lalu **Undangan → Kirim ulang ke baris terpilih**.
   - Email dikirim ulang untuk baris yang dipilih.

---

### Tes R4-E: Cek kuota email

Di Apps Script Editor, jalankan fungsi berikut di console (Run → ▶):

```js
function cekKuota() {
  Logger.log('Sisa kuota email: ' + MailApp.getRemainingDailyQuota());
}
```

Kuota harian Google Workspace: 1500 email/hari. Akun pribadi: 100 email/hari.

---

### Tes R4-F: Email tanpa QR (simulasi UrlFetchApp gagal)

Jika `api.qrserver.com` tidak dapat dijangkau (misalnya koneksi lambat), `sendInvitation()` tetap mengirim email dengan **blok kode teks** (8 karakter UUID) sebagai pengganti gambar QR. Email tidak gagal karena QR tidak wajib.

---

## Tes R5: Scanner Check-in Panitia

> ⚠️ Pastikan sudah:
> 1. Mengisi **`COMMITTEE_PIN`** di **Project Settings → Script Properties** (jangan pakai PIN lemah di hari H!).
> 2. Menempel `Code.gs` terbaru, **Save**, lalu **Deploy → Manage deployments → Edit → New version → Deploy**.

### Tes R5-A: Statistik & PIN via Console

Buka `https://<USERNAME>.github.io/<REPO>/scanner.html` → F12 → Console:

```js
// 1) PIN salah → ditolak + tampil sisa percobaan
api('stats', { pin: '0000' }).then(r => console.log('PIN salah:', r))

// 2) PIN benar → mengembalikan sudah_checkin & total_hadir
api('stats', { pin: 'PIN_KAMU' }).then(r => console.log('Stats:', r))
```

### Tes R5-B: Endpoint Check-in (`checkin`)

```js
// Ganti dengan UUID peserta Hadir & PIN kamu
var uuid = 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx';
var pin  = 'PIN_KAMU';

// 1) Jika status_pembayaran = Menunggu → status PAYMENT_PENDING (belum tercatat)
api('checkin', { id: uuid, pin: pin }).then(r => console.log('Check-in 1:', r))

// 2) Override panitia (force: true) atau setelah pembayaran Terverifikasi → status VALID
api('checkin', { id: uuid, pin: pin, force: true }).then(r => console.log('Override:', r))

// 3) Scan ulang UUID yang sama → status ALREADY + waktu_text
api('checkin', { id: uuid, pin: pin }).then(r => console.log('Ulang:', r))

// 4) QR ngawur → status NOT_FOUND
api('checkin', { id: 'bukan-uuid', pin: pin }).then(r => console.log('Ngawur:', r))
```

### Tes R5-C: Pencarian Manual (`search`)

```js
api('search', { q: 'an', pin: 'PIN_KAMU' }).then(r => console.log('Cari:', r))
```

**Harapan**: maks 5 hasil, hanya berisi `id`, `nama`, `departemen`, `rsvp`, `status_pembayaran`, `status_kehadiran`, `waktu_checkin`, `waktu_text` (tanpa email atau link bukti transfer).

### Tes R5-D: Anti Race-Condition & Keamanan XSS

1. **Dua HP scan bersamaan** (atau `Promise.all` 2x `api('checkin', { id, pin })` untuk peserta yang `Terverifikasi` dan belum check-in): hanya **1** yang menghasilkan `status: "VALID"`, sisanya `status: "ALREADY"`.
2. **Nama berisi HTML** (mis. `<b>x</b>`): saat di-scan atau dicari manual di `scanner.html`, teks harus tampil apa adanya sebagai `<b>x</b>`, bukan huruf tebal.
3. **Brute-force PIN**: coba masukkan PIN salah 10 kali berturut-turut → percobaan ke-10 mendapat `status: "LOCKED"` selama 5 menit (tercatat di tab `Log`).
