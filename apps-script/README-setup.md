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

---

## 4. Isi Script Properties

1. Klik ⚙️ **Project Settings** di sidebar kiri.
2. Scroll ke bawah ke bagian **Script Properties**.
3. Klik **Add script property** untuk tiap property berikut:

| Property | Isi | Keterangan |
|---|---|---|
| `COMMITTEE_PIN` | Contoh: `1234` | PIN untuk scanner panitia. **Ganti sebelum hari H!** |
| `DRIVE_FOLDER_ID` | ID folder Google Drive | Buat folder baru di Drive → salin ID dari URL (`drive.google.com/drive/folders/`**`ID_INI`**) |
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

> ⚠️ **Jangan masukkan nilai-nilai ini ke repo atau frontend.** Property ini hanya
> tersimpan di server Google dan hanya bisa dibaca oleh script.

---

## 5. Jalankan setup()

1. Kembali ke **Editor** (ikon `< >`).
2. Di dropdown fungsi (di atas), pilih **`setup`**.
3. Klik **▶ Run**.
4. Saat diminta izin:
   - Klik **Review permissions** → pilih akun Google kamu.
   - Jika muncul peringatan "This app isn't verified":
     klik **Advanced** → **Go to (nama project) (unsafe)**.
   - Klik **Allow**.
5. Tunggu sampai muncul dialog **"✅ Setup selesai!"**.
6. Buka Spreadsheet: harus ada dua tab:
   - **Registrasi** — 12 kolom header, baris 1 dibekukan, dropdown di kolom `status_pembayaran` dan `status_kehadiran`.
   - **Log** — 5 kolom header, baris 1 dibekukan.

---

## 6. Deploy sebagai Web App

1. Di Apps Script Editor, klik **Deploy → New deployment**.
2. Klik ⚙️ di samping "Select type" → pilih **Web app**.
3. Isi:
   - **Description**: `v1 — R1 kerangka + ping`
   - **Execute as**: **Me** (agar script bisa akses Spreadsheet dan Drive kamu)
   - **Who has access**: **Anyone** (agar frontend bisa memanggil tanpa login)
4. Klik **Deploy**.
5. Salin **Web app URL** (berakhiran `/exec`).

---

## 7. Tempel URL di config.js

Buka `docs/js/config.js` di repo, ganti:

```js
APPS_SCRIPT_URL: "ISI_SETELAH_DEPLOY",
```

menjadi:

```js
APPS_SCRIPT_URL: "https://script.google.com/macros/s/XXXXXXX/exec",
```

(pakai URL yang kamu salin di langkah 6)

---

## 8. Tes

### Tes 1: Buka URL /exec di browser
Tempel URL Web App di browser. Harus muncul:
```json
{"ok":true,"msg":"pong","ts":"2026-..."}
```

Kalau muncul halaman error HTML, periksa:
- Deploy sudah "Anyone"?
- Sudah deploy **versi baru** setelah edit kode?

### Tes 2: Ping dari halaman web
1. Buka situs (GitHub Pages atau `localhost`) di browser.
2. Buka DevTools Console (F12).
3. Ketik:
```js
api('ping').then(r => console.log(r))
```
4. Harus muncul `{ok: true, msg: "pong", ts: "..."}` **tanpa error CORS**.

Kalau ada error CORS:
- Pastikan **tidak ada header kustom** di fetch (sudah dihandle oleh `api.js`).
- Pastikan deploy "Anyone", bukan "Anyone with Google Account".

### Tes 3: Cek tidak ada secret di repo
Cari di seluruh repo:
```bash
grep -ri "PIN\|SECRET\|COMMITTEE\|FOLDER_ID" docs/ apps-script/Code.gs
```
Harus **tidak ada** nilai PIN atau folder ID yang tertulis langsung.

---

## ⚠️ Penting: Tiap Ubah Kode, Deploy Versi Baru

Setiap kali `Code.gs` diubah, perubahan **tidak otomatis aktif** di Web App.

Langkah:
1. Simpan kode (**Ctrl+S**).
2. **Deploy → Manage deployments**.
3. Klik ✏️ (edit) pada deployment yang aktif.
4. Di dropdown **Version**, pilih **New version**.
5. Klik **Deploy**.

> Jika lupa langkah ini, Web App masih memakai kode versi lama!

---

## Contoh Payload untuk Tes Fase Selanjutnya

### RSVP hadir (fase R2)
```json
{
  "action": "rsvp",
  "nama": "Budi Santoso",
  "email": "budi@mail.ugm.ac.id",
  "departemen": "KOMINFO",
  "hadir": "ya",
  "bukti": {
    "mime": "image/jpeg",
    "data": "<base64>"
  },
  "hp": "",
  "t": 1700000000000,
  "requestId": "req-abc123"
}
```

### RSVP tidak hadir (fase R2)
```json
{
  "action": "rsvp",
  "nama": "Ani Lestari",
  "email": "ani@mail.ugm.ac.id",
  "departemen": "PI",
  "hadir": "tidak",
  "hp": "",
  "t": 1700000000000,
  "requestId": "req-def456"
}
```

### Check-in (fase R5)
```json
{
  "action": "checkin",
  "id": "<uuid dari QR>",
  "pin": "<COMMITTEE_PIN>"
}
```
