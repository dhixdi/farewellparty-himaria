// ============================================================
//  Code.gs — Backend Farewell Party HIMARIA 2026
//  "Unveiled Memories: One Last Night"
//
//  Web App endpoint : doGet / doPost
//  Database         : Google Spreadsheet (Registrasi & Log)
//
//  R1 : Router, setup(), ping, helpers
//  R2 : handleRsvp  (validasi, bukti transfer, tulis sheet)
//  R4 : handleGuest, sendInvitation, menu kirim ulang
//  R5 : handleCheckin, handleSearch, handleStats
// ============================================================

// ===================== KONSTANTA =====================

var SHEET_REG = 'Registrasi';
var SHEET_LOG = 'Log';

var HEADERS_REG = [
  'id', 'waktu_daftar', 'nama', 'email', 'departemen',
  'rsvp', 'bukti_transfer', 'status_pembayaran',
  'email_terkirim', 'status_kehadiran', 'waktu_checkin', 'catatan'
];

var HEADERS_LOG = ['waktu', 'aksi', 'id', 'hasil', 'detail'];

var DEPARTEMEN_OK = [
  'PI', 'KSK', 'PSDM', 'Sosial', 'Akademik',
  'KOMINFO', 'RIAL', 'MIKAT', 'EKRUS'
];

var MIME_OK = ['image/jpeg', 'image/png', 'image/webp'];

// Batas ukuran base64 ≈ 2,5 MB string
var MAX_B64_LEN = 2621440;

// Rate limit: maks percobaan per email dalam jendela waktu
var RL_MAX    = 8;
var RL_WINDOW = 300; // detik (5 menit)

var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Keamanan scanner panitia (R5)
var PIN_MAX_FAIL       = 10;  // maks percobaan PIN salah
var PIN_LOCK_SECONDS   = 300; // kunci 5 menit via CacheService
var MAX_SEARCH_RESULTS = 5;   // maks hasil pencarian manual


// ===================== ROUTER =====================

function doGet(e) {
  var params = (e && e.parameter) || {};
  var action = params.action || 'ping';

  try {
    switch (action) {
      case 'ping':  return ok_({ msg: 'pong', ts: new Date().toISOString() });
      case 'guest': return handleGuest(params);
      case 'stats': return err_('Gunakan metode POST dengan PIN di body');
      default:      return err_('Aksi tidak dikenal');
    }
  } catch (ex) {
    writeLog_('doGet', '', 'ERROR', ex.message);
    return err_('Terjadi kesalahan pada server');
  }
}

function doPost(e) {
  var body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (_) {
    return err_('Format request tidak valid');
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return err_('Format request tidak valid');
  }

  var action = typeof body.action === 'string' ? body.action : '';

  try {
    switch (action) {
      case 'ping':    return ok_({ msg: 'pong', ts: new Date().toISOString() });
      case 'rsvp':    return handleRsvp(body);
      case 'guest':   return handleGuest(body);
      case 'checkin': return handleCheckin(body);
      case 'search':  return handleSearch(body);
      case 'stats':   return handleStats(body);
      default:        return err_('Aksi tidak dikenal');
    }
  } catch (ex) {
    writeLog_('doPost:' + action, body.id || '', 'ERROR', ex.message);
    return err_('Terjadi kesalahan pada server');
  }
}


// ===================== HANDLER: RSVP (R2) =====================

function handleRsvp(body) {
  try {
    // ---- 1. Validasi input ----
    var vErr = validateRsvpInput_(body);
    if (vErr) return err_(vErr);

    var email = body.email.toLowerCase().trim();
    var nama  = body.nama.trim();
    var dept  = body.departemen.trim();
    var hadir = body.hadir.toLowerCase().trim() === 'ya';
    var reqId = typeof body.requestId === 'string' ? body.requestId.slice(0, 64) : '';

    // ---- 2. Rate limit per email ----
    var rlMsg = rateLimitEmail_(email);
    if (rlMsg) return err_(rlMsg);

    // ---- 3. Cek deadline ----
    var dl = prop_('RSVP_DEADLINE');
    if (dl) {
      var dlDate = new Date(dl);
      if (!isNaN(dlDate.getTime()) && new Date() > dlDate) {
        return err_('Maaf, pendaftaran sudah ditutup');
      }
    }

    // ---- 4. Fast-fail kuota sebelum upload ke Drive (dicek ulang di dalam lock) ----
    if (hadir && isQuotaFull_()) {
      return err_('Maaf, kuota peserta sudah penuh');
    }

    // ---- 5. Generate UUID di awal (untuk nama file dan baris baru) ----
    var newUuid = Utilities.getUuid();
    var id8 = newUuid.substring(0, 8);

    // ---- 6. Jika hadir, simpan bukti ke Drive SEBELUM lock ----
    var driveFileId = null;
    var driveUrl    = '';

    if (hadir) {
      var bukti = body.bukti;
      var b64 = stripDataUrl_(bukti.data);
      var saved = saveProofToDrive_(nama, id8, bukti.mime, b64);
      if (!saved.ok) return err_(saved.error);
      driveFileId = saved.fileId;
      driveUrl    = saved.url;
    }

    // ---- 7. Lock → cek duplikat → tulis ----
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(15000)) {
      if (driveFileId) trashFile_(driveFileId);
      writeLog_('RSVP', '', 'LOCK_FAIL', email + (reqId ? ' [' + reqId + ']' : ''));
      return err_('Server sedang sibuk, silakan coba beberapa saat lagi');
    }

    var result;
    try {
      result = processRsvpInLock_(email, nama, dept, hadir, driveUrl, newUuid);
    } catch (ex) {
      lock.releaseLock();
      if (driveFileId) trashFile_(driveFileId);
      throw ex;
    }
    lock.releaseLock();

    // ---- 8. Jika ditolak, bersihkan file di Drive ----
    if (!result.ok && driveFileId) {
      trashFile_(driveFileId);
    }

    // ---- 9. Jika hadir dan berhasil, kirim email (stub R4) ----
    var emailSent = false;
    if (result.ok && hadir) {
      try {
        emailSent = sendInvitation(result.rowData);
      } catch (_) {
        emailSent = false;
      }
      // Tandai di sheet
      try {
        var sheet = sheetReg_();
        var row = result.rowData._row;
        if (sheet && row) {
          sheet.getRange(row, colReg_('email_terkirim')).setValue(emailSent ? true : false);
        }
      } catch (_) { /* jangan gagalkan response */ }
    }

    // ---- 10. Respons ----
    var logSuffix = reqId ? ' [' + reqId + ']' : '';
    if (result.ok) {
      writeLog_('RSVP', result.rowData.id, 'OK',
        (hadir ? 'Hadir' : 'Tidak Hadir') + ' — ' + nama + logSuffix);
      return ok_({ status: result.status, emailSent: emailSent });
    } else {
      writeLog_('RSVP', '', 'REJECTED', result.error + ' — ' + email + logSuffix);
      return err_(result.error);
    }

  } catch (ex) {
    writeLog_('RSVP', '', 'ERROR', ex.message);
    return err_('Terjadi kesalahan saat memproses pendaftaran');
  }
}


// ---- Validasi input RSVP ----

function validateRsvpInput_(b) {
  // Honeypot harus kosong
  if (b.hp !== undefined && b.hp !== null && String(b.hp) !== '') {
    return 'Permintaan tidak valid';
  }

  // Waktu isi form (timestamp ms saat form dibuka) wajib ada & minimal ~3 detik
  var tNum = Number(b.t);
  if (!b.t || !isFinite(tNum) || tNum <= 0) {
    return 'Permintaan tidak valid';
  }
  var elapsed = (Date.now() - tNum) / 1000;
  if (elapsed < 3) {
    return 'Formulir dikirim terlalu cepat';
  }

  // Nama: 2–60 karakter, huruf Unicode + spasi . ' -
  if (typeof b.nama !== 'string') {
    return 'Nama tidak valid';
  }
  var nama = b.nama.trim();
  if (nama.length < 2 || nama.length > 60) {
    return 'Nama harus antara 2 sampai 60 karakter';
  }
  if (!/^[\p{L}\s.'\-]+$/u.test(nama)) {
    return 'Nama mengandung karakter yang tidak diizinkan';
  }

  // Email: maks 120 karakter, format valid
  if (typeof b.email !== 'string') {
    return 'Email tidak valid';
  }
  var email = b.email.trim();
  if (!email || email.length > 120 || email.indexOf('..') !== -1) {
    return 'Email tidak valid';
  }
  if (!/^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/i.test(email)) {
    return 'Format email tidak valid';
  }

  // Departemen: harus ada di whitelist
  if (typeof b.departemen !== 'string' || DEPARTEMEN_OK.indexOf(b.departemen.trim()) === -1) {
    return 'Departemen tidak valid';
  }

  // Hadir: "ya" atau "tidak"
  if (typeof b.hadir !== 'string') {
    return 'Pilihan kehadiran tidak valid';
  }
  var hadir = b.hadir.toLowerCase().trim();
  if (hadir !== 'ya' && hadir !== 'tidak') {
    return 'Pilihan kehadiran tidak valid';
  }

  // Jika hadir, bukti wajib dan harus valid
  if (hadir === 'ya') {
    if (!b.bukti || typeof b.bukti !== 'object' || !b.bukti.data || !b.bukti.mime) {
      return 'Bukti transfer wajib diunggah';
    }

    if (typeof b.bukti.mime !== 'string' || MIME_OK.indexOf(b.bukti.mime) === -1) {
      return 'Format file tidak didukung. Gunakan JPG, PNG, atau WebP';
    }

    var b64 = stripDataUrl_(b.bukti.data);
    if (!b64) {
      return 'Bukti transfer wajib diunggah';
    }
    if (b64.length > MAX_B64_LEN) {
      return 'Ukuran file terlalu besar (maks ~2 MB)';
    }

    if (!checkMagicBytes_(b64, b.bukti.mime)) {
      return 'File tidak sesuai dengan format yang dinyatakan';
    }
  }

  return null; // valid
}


// ---- Proses dalam lock ----

function processRsvpInLock_(email, nama, dept, hadir, driveUrl, newUuid) {
  var sheet = sheetReg_();
  if (!sheet) throw new Error('Tab Registrasi tidak ditemukan');

  var existing = findRegByEmail_(email);
  var now = new Date();

  if (existing) {
    // Sudah ada dan Hadir → tolak
    if (String(existing.rsvp) === 'Hadir') {
      return { ok: false, error: 'Email ini sudah terdaftar sebagai peserta hadir' };
    }

    // Sudah ada dan Tidak Hadir → sekarang mau hadir? update baris
    if (hadir) {
      if (isQuotaFull_()) {
        return { ok: false, error: 'Maaf, kuota peserta sudah penuh' };
      }

      var r = existing._row;
      var rowId = String(existing.id || '').trim() || newUuid;
      if (!existing.id) {
        sheet.getRange(r, colReg_('id')).setValue(rowId);
      }

      // Perbarui kolom 2..10 sekaligus (waktu_daftar .. status_kehadiran)
      sheet.getRange(r, 2, 1, 9).setValues([[
        now,
        sanitize_(nama),
        sanitize_(email),
        sanitize_(dept),
        'Hadir',
        driveUrl,
        'Menunggu',
        false,
        'Belum'
      ]]);

      return {
        ok: true,
        status: 'updated',
        rowData: {
          id: rowId, nama: nama, email: email,
          departemen: dept, rsvp: 'Hadir', _row: r
        }
      };
    } else {
      // Sudah Tidak Hadir, kirim Tidak Hadir lagi → tolak
      return { ok: false, error: 'Email ini sudah terdaftar' };
    }
  }

  // ---- Baris baru ----
  if (hadir && isQuotaFull_()) {
    return { ok: false, error: 'Maaf, kuota peserta sudah penuh' };
  }

  var rowValues;
  if (hadir) {
    rowValues = [
      newUuid,            // id
      now,                // waktu_daftar
      sanitize_(nama),    // nama
      sanitize_(email),   // email (sudah lowercase, cegah formula)
      sanitize_(dept),    // departemen
      'Hadir',            // rsvp
      driveUrl,           // bukti_transfer
      'Menunggu',         // status_pembayaran
      false,              // email_terkirim
      'Belum',            // status_kehadiran
      '',                 // waktu_checkin
      ''                  // catatan
    ];
  } else {
    rowValues = [
      newUuid,
      now,
      sanitize_(nama),
      sanitize_(email),
      sanitize_(dept),
      'Tidak Hadir',
      '',                 // bukti_transfer
      '',                 // status_pembayaran
      '',                 // email_terkirim (tidak kirim email)
      '-',                // status_kehadiran
      '',                 // waktu_checkin
      ''                  // catatan
    ];
  }

  sheet.appendRow(rowValues);
  var lastRow = sheet.getLastRow();

  return {
    ok: true,
    status: hadir ? 'registered' : 'declined',
    rowData: {
      id: newUuid, nama: nama, email: email,
      departemen: dept, rsvp: hadir ? 'Hadir' : 'Tidak Hadir',
      _row: lastRow
    }
  };
}


// ---- Cari registrasi berdasarkan email (case-insensitive) ----

function findRegByEmail_(email) {
  var target = String(email || '').toLowerCase().trim();
  var all = allReg_();
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].email || '').toLowerCase().trim() === target) {
      return all[i];
    }
  }
  return null;
}


// ---- Rate limit per email (CacheService) ----

function rateLimitEmail_(email) {
  var cache = CacheService.getScriptCache();
  var key = 'rl_' + email;
  var current = parseInt(cache.get(key), 10) || 0;

  if (current >= RL_MAX) {
    return 'Terlalu banyak percobaan. Silakan tunggu beberapa menit';
  }

  cache.put(key, String(current + 1), RL_WINDOW);
  return null;
}


// ---- Cek kuota maksimal ----

function isQuotaFull_() {
  var maxReg = parseInt(prop_('MAX_REGISTRATIONS'), 10);
  if (!maxReg || maxReg <= 0) return false;
  return countHadir_() >= maxReg;
}

function countHadir_() {
  var all = allReg_();
  var count = 0;
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].rsvp) === 'Hadir') count++;
  }
  return count;
}


// ---- Magic bytes ----

function checkMagicBytes_(b64, mime) {
  try {
    if (b64.length < 8) return false;
    // Decode 24 karakter base64 pertama = 18 byte
    var raw = Utilities.base64Decode(b64.substring(0, 24));
    var bytes = [];
    for (var i = 0; i < Math.min(raw.length, 18); i++) {
      bytes.push(raw[i] & 0xFF);
    }
    if (bytes.length < 4) return false;

    switch (mime) {
      case 'image/jpeg':
        // FF D8 FF
        return bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF;

      case 'image/png':
        // 89 50 4E 47
        return bytes[0] === 0x89 && bytes[1] === 0x50
            && bytes[2] === 0x4E && bytes[3] === 0x47;

      case 'image/webp':
        // RIFF....WEBP
        return bytes.length >= 12
            && bytes[0] === 0x52 && bytes[1] === 0x49
            && bytes[2] === 0x46 && bytes[3] === 0x46
            && bytes[8] === 0x57 && bytes[9] === 0x45
            && bytes[10] === 0x42 && bytes[11] === 0x50;

      default:
        return false;
    }
  } catch (_) {
    return false;
  }
}


// ---- Simpan bukti transfer ke Drive ----

function saveProofToDrive_(nama, id8, mime, b64) {
  try {
    var folderId = propReq_('DRIVE_FOLDER_ID');
    var folder = DriveApp.getFolderById(folderId);

    // Bersihkan nama (normalisasi aksen) untuk nama file
    var cleanNama = nama
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9\s]/g, '')
      .trim()
      .replace(/\s+/g, '_');
    if (cleanNama.length > 30) cleanNama = cleanNama.substring(0, 30);
    if (!cleanNama) cleanNama = 'bukti';

    var extMap = {
      'image/jpeg': 'jpg',
      'image/png':  'png',
      'image/webp': 'webp'
    };
    var ext = extMap[mime] || 'jpg';
    var fileName = cleanNama + '_' + id8 + '.' + ext;

    var decoded = Utilities.base64Decode(b64);
    var blob = Utilities.newBlob(decoded, mime, fileName);
    var file = folder.createFile(blob);

    // File tetap privat (default). Tidak di-share.
    return {
      ok: true,
      fileId: file.getId(),
      url: file.getUrl()
    };
  } catch (ex) {
    writeLog_('DRIVE', '', 'ERROR', 'Gagal simpan file: ' + ex.message);
    return { ok: false, error: 'Gagal menyimpan bukti transfer. Silakan coba lagi' };
  }
}


// ---- Pindahkan file ke sampah (jika baris ditolak) ----

function trashFile_(fileId) {
  try {
    DriveApp.getFileById(fileId).setTrashed(true);
  } catch (_) {
    // Abaikan — file mungkin sudah terhapus
  }
}


// ---- Strip prefix data URL & spasi/baris baru ----

function stripDataUrl_(b64) {
  if (typeof b64 !== 'string') return '';
  var idx = b64.indexOf(',');
  var clean = idx >= 0 ? b64.substring(idx + 1) : b64;
  return clean.replace(/\s+/g, '');
}


// ---- Kirim Invitation Letter (R4) ----

/**
 * @param {Object} rowData  { id, nama, email, departemen, rsvp, _row }
 * @returns {boolean} true jika email berhasil terkirim
 */
function sendInvitation(rowData) {
  try {
    if (!rowData || !rowData.email || !rowData.id) return false;

    // Cek kuota email harian
    if (MailApp.getRemainingDailyQuota() <= 0) {
      writeLog_('EMAIL', rowData.id, 'QUOTA_EMPTY', 'Kuota email harian habis');
      return false;
    }

    var id      = String(rowData.id).trim();
    var nama    = String(rowData.nama || '');
    var email   = String(rowData.email || '').trim();
    if (!id || !email) return false;
    var id8     = id.substring(0, 8);

    var siteUrl     = prop_('SITE_URL').replace(/\/$/, '');
    var mapsUrl     = prop_('MAPS_URL');
    var eventName   = prop_('EVENT_NAME')   || 'Farewell Party HIMARIA 2026';
    var eventDate   = prop_('EVENT_DATE_TEXT') || 'Sabtu, 19 Desember 2026';
    var gateText    = prop_('GATE_TEXT')    || '17.30 WIB';
    var venue       = prop_('VENUE')        || 'Ballroom Sagan Heritage Hotel Yogyakarta';
    var address     = prop_('ADDRESS')      || 'Jalan Kartini 4, Terban, DIY 55223';
    var senderName  = prop_('SENDER_NAME')  || 'Panitia Farewell HIMARIA';

    var tiketUrl = siteUrl + '/tiket.html?id=' + encodeURIComponent(id);

    // Buat URL "Simpan ke Google Calendar"
    var calTitle   = encodeURIComponent(eventName + ' - Unveiled Memories: One Last Night');
    var calDates   = '20261219T173000/20261219T230000'; // local Jakarta ISO basic
    var calLoc     = encodeURIComponent(venue + ', ' + address);
    var calDetails = encodeURIComponent('Dresscode: Masquerade\n\nTiket digital: ' + tiketUrl);
    var calUrl = 'https://calendar.google.com/calendar/render?action=TEMPLATE'
      + '&text='    + calTitle
      + '&dates='   + calDates
      + '&location='+ calLoc
      + '&details=' + calDetails;

    // Ambil QR code sebagai blob via UrlFetchApp (langsung getBlob, tanpa getAs/konversi)
    var qrSize = 250;
    var qrDataUrl = 'https://api.qrserver.com/v1/create-qr-code/?size=' + qrSize + 'x' + qrSize
      + '&data=' + encodeURIComponent(id)
      + '&ecc=M&margin=1&format=png';

    var qrStatusCode  = 0;
    var qrContentType = '';
    var qrRawBytes    = 0;
    var qrBlob        = null;
    var inlineImages  = {};

    try {
      var qrResp = UrlFetchApp.fetch(qrDataUrl, { muteHttpExceptions: true });
      qrStatusCode = qrResp.getResponseCode();

      // Baca Content-Type asli dari header HTTP sebelum setContentType
      var respHeaders = qrResp.getHeaders() || {};
      var headerCt = '';
      var headerKeys = Object.keys(respHeaders);
      for (var h = 0; h < headerKeys.length; h++) {
        if (headerKeys[h].toLowerCase() === 'content-type') {
          headerCt = String(respHeaders[headerKeys[h]] || '');
          break;
        }
      }

      var rawBlob = qrResp.getBlob();
      var blobCt = rawBlob ? String(rawBlob.getContentType() || '') : '';
      qrContentType = String(headerCt || blobCt).trim();
      var mimeOnly = qrContentType.split(';')[0].trim().toLowerCase();
      var byteArr = rawBlob ? rawBlob.getBytes() : null;
      qrRawBytes = byteArr ? byteArr.length : 0;

      // Validasi: hanya embed <img> jika HTTP 200, Content-Type diawali "image/", dan >= 200 byte
      if (qrStatusCode === 200 && mimeOnly.indexOf('image/') === 0 && qrRawBytes >= 200) {
        qrBlob = rawBlob.setName('qr.png').setContentType(mimeOnly);
        if (qrBlob.getBytes().length >= 200) {
          inlineImages['qrcode'] = qrBlob;
        } else {
          qrBlob = null;
        }
      }
    } catch (qrEx) {
      qrContentType = qrContentType || ('error: ' + qrEx.message);
      qrBlob = null;
    }

    var namaEsc  = escapeHtml_(nama);
    var venueEsc = escapeHtml_(venue);
    var addrEsc  = escapeHtml_(address);

    // Blok QR: gambar atau blok cadangan (kode pendek + tombol Tiket Digital)
    var qrBlock;
    if (qrBlob && inlineImages['qrcode']) {
      qrBlock =
        '<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 0 8px">' +
        '<img src="cid:qrcode" width="' + qrSize + '" height="' + qrSize + '" alt="QR Code Tiket" ' +
        'style="display:block;border:4px solid #cfa957;border-radius:4px;background:#fff">' +
        '</td></tr>' +
        '<tr><td align="center" style="padding:0 0 8px;font-family:\'Courier New\',monospace;font-size:18px;letter-spacing:4px;color:#cfa957">' +
        escapeHtml_(id8.toUpperCase()) +
        '</td></tr>' +
        '<tr><td align="center" style="font-family:Georgia,serif;font-size:11px;color:#9b8c7a;padding-bottom:4px">' +
        'Tunjukkan kode ini saat check-in' +
        '</td></tr></table>';
    } else {
      qrBlock =
        '<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 0 8px">' +
        '<div style="display:inline-block;padding:20px 32px;border:4px solid #cfa957;border-radius:4px;' +
        'background:#1a0710;font-family:\'Courier New\',monospace;font-size:28px;letter-spacing:6px;color:#cfa957">' +
        escapeHtml_(id8.toUpperCase()) +
        '</div>' +
        '</td></tr>' +
        '<tr><td align="center" style="font-family:Georgia,serif;font-size:11px;color:#9b8c7a;padding-bottom:4px">' +
        'Kode tiket — buka Tiket Digital di bawah untuk QR Code atau tunjukkan kode ini saat check-in' +
        '</td></tr></table>';
    }

    var htmlBody =
      '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
      '<body style="margin:0;padding:0;background:#0e0508;font-family:Georgia,\'Times New Roman\',serif">' +

      // Wrapper
      '<table width="100%" cellpadding="0" cellspacing="0" style="background:#0e0508">' +
      '<tr><td align="center" style="padding:24px 16px">' +

      // Card
      '<table width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;' +
      'background:#1a0710;border:1px solid #3b1a26;border-radius:8px;overflow:hidden">' +

      // Header strip
      '<tr><td style="background:#3b0b17;border-bottom:2px solid #cfa957;padding:28px 32px;text-align:center">' +
      '<p style="margin:0 0 4px;font-family:Georgia,serif;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#9b8c7a">You Are Cordially Invited</p>' +
      '<h1 style="margin:0 0 6px;font-size:22px;font-weight:bold;color:#cfa957;line-height:1.3">' +
      escapeHtml_(eventName) + '</h1>' +
      '<p style="margin:0;font-family:Georgia,serif;font-size:14px;font-style:italic;color:#bfc3cc">' +
      '&ldquo;Unveiled Memories: One Last Night&rdquo;</p>' +
      '</td></tr>' +

      // Body
      '<tr><td style="padding:28px 32px">' +

      // Greeting
      '<p style="margin:0 0 8px;font-size:13px;color:#9b8c7a">Kepada Yth.</p>' +
      '<p style="margin:0 0 20px;font-size:20px;font-weight:bold;color:#ecdfd6">' + namaEsc + '</p>' +

      // Invitation paragraph
      '<p style="margin:0 0 24px;font-size:14px;line-height:1.75;color:#bfc3cc">' +
      'Dengan penuh kebanggaan dan kehangatan, kami mengundang Anda untuk hadir dalam malam ' +
      'perpisahan yang tak terlupakan — satu malam terakhir bersama, dibalut keindahan dan kenangan. ' +
      'Kehadiran Anda akan menjadi bagian dari cerita yang selalu kami ingat.' +
      '</p>' +

      // Event detail box
      '<table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #3b1a26;border-radius:6px;margin-bottom:24px">' +
      '<tr><td style="padding:16px 20px">' +

      '<table width="100%" cellpadding="0" cellspacing="0">' +

      '<tr><td width="20" valign="top" style="padding:4px 10px 4px 0;font-size:16px">📅</td>' +
      '<td style="padding:4px 0"><span style="font-size:11px;text-transform:uppercase;letter-spacing:2px;color:#9b8c7a">Tanggal</span><br>' +
      '<span style="font-size:14px;color:#ecdfd6">' + escapeHtml_(eventDate) + '</span></td></tr>' +

      '<tr><td valign="top" style="padding:4px 10px 4px 0;font-size:16px">🕔</td>' +
      '<td style="padding:4px 0"><span style="font-size:11px;text-transform:uppercase;letter-spacing:2px;color:#9b8c7a">Open Gate</span><br>' +
      '<span style="font-size:14px;color:#ecdfd6">' + escapeHtml_(gateText) + '</span></td></tr>' +

      '<tr><td valign="top" style="padding:4px 10px 4px 0;font-size:16px">📍</td>' +
      '<td style="padding:4px 0"><span style="font-size:11px;text-transform:uppercase;letter-spacing:2px;color:#9b8c7a">Venue</span><br>' +
      '<span style="font-size:14px;color:#ecdfd6">' + venueEsc + '</span><br>' +
      '<span style="font-size:12px;color:#9b8c7a">' + addrEsc + '</span></td></tr>' +

      '<tr><td valign="top" style="padding:4px 10px 4px 0;font-size:16px">🎭</td>' +
      '<td style="padding:4px 0"><span style="font-size:11px;text-transform:uppercase;letter-spacing:2px;color:#9b8c7a">Dresscode</span><br>' +
      '<span style="font-size:14px;color:#cfa957;font-style:italic">Masquerade</span></td></tr>' +

      '</table>' +
      '</td></tr></table>' +

      // Divider
      '<hr style="border:none;border-top:1px solid #3b1a26;margin:0 0 24px">' +

      // QR block
      '<p style="margin:0 0 4px;text-align:center;font-size:11px;text-transform:uppercase;letter-spacing:2px;color:#9b8c7a">Tiket Digital Anda</p>' +
      qrBlock +

      // CTA buttons
      '<table width="100%" cellpadding="0" cellspacing="0" style="margin-top:20px">' +
      '<tr><td align="center" style="padding-bottom:12px">' +
      '<a href="' + tiketUrl + '" style="display:inline-block;padding:12px 28px;background:#cfa957;' +
      'color:#0e0508;font-weight:bold;text-decoration:none;border-radius:4px;font-size:13px;letter-spacing:1px">' +
      'Buka Tiket Digital</a>' +
      '</td></tr>' +

      '<tr><td align="center" style="padding-bottom:12px">' +
      '<a href="' + mapsUrl + '" style="display:inline-block;padding:10px 24px;border:1px solid #cfa957;' +
      'color:#cfa957;text-decoration:none;border-radius:4px;font-size:13px">' +
      'Petunjuk Arah</a>' +
      '</td></tr>' +

      '<tr><td align="center">' +
      '<a href="' + calUrl + '" style="display:inline-block;padding:10px 24px;border:1px solid #3b1a26;' +
      'color:#9b8c7a;text-decoration:none;border-radius:4px;font-size:12px">' +
      'Simpan ke Google Calendar</a>' +
      '</td></tr>' +
      '</table>' +

      // Footer
      '<hr style="border:none;border-top:1px solid #3b1a26;margin:28px 0 16px">' +
      '<p style="margin:0;font-size:11px;color:#5a4040;text-align:center;line-height:1.6">' +
      'Email ini dikirim khusus untuk ' + namaEsc + '.<br>' +
      'Jangan bagikan QR atau kode tiket kepada siapa pun.<br>' +
      'Panitia Farewell Party HIMARIA 2026' +
      '</p>' +

      '</td></tr>' + // end Body td
      '</table>' + // end Card
      '</td></tr>' +
      '</table>' + // end Wrapper
      '</body></html>';

    // Versi teks biasa
    var plainBody = buildPlainTextEmail_(rowData, tiketUrl, mapsUrl);

    var mailOptions = {
      name:     senderName,
      htmlBody: htmlBody
    };
    if (qrBlob && inlineImages['qrcode']) {
      mailOptions.inlineImages = inlineImages;
    }

    var finalBlobBytes = qrBlob ? qrBlob.getBytes().length : 0;
    Logger.log(
      '[sendInvitation] QR URL=' + qrDataUrl +
      ' | code=' + qrStatusCode +
      ' | Content-Type=' + (qrContentType || '(kosong)') +
      ' | blob.getBytes().length=' + finalBlobBytes +
      ' | rawBytes=' + qrRawBytes +
      ' | pakaiImg=' + Boolean(mailOptions.inlineImages)
    );
    MailApp.sendEmail(email, 'Invitation Letter \u00B7 Unveiled Memories: One Last Night', plainBody, mailOptions);
    return true;

  } catch (ex) {
    writeLog_('EMAIL', (rowData && rowData.id) || '', 'ERROR', ex.message);
    return false;
  }
}


// ---- Helper: bangun versi teks biasa email ----

function buildPlainTextEmail_(rowData, tiketUrl, mapsUrl) {
  var nama      = String(rowData.nama || '');
  var eventName = prop_('EVENT_NAME')      || 'Farewell Party HIMARIA 2026';
  var eventDate = prop_('EVENT_DATE_TEXT') || 'Sabtu, 19 Desember 2026';
  var gateText  = prop_('GATE_TEXT')       || '17.30 WIB';
  var venue     = prop_('VENUE')           || 'Ballroom Sagan Heritage Hotel Yogyakarta';
  var address   = prop_('ADDRESS')         || 'Jalan Kartini 4, Terban, DIY 55223';
  var id8       = String(rowData.id || '').substring(0, 8).toUpperCase();

  return [
    'INVITATION LETTER',
    '"Unveiled Memories: One Last Night"',
    '================================',
    '',
    'Kepada Yth. ' + nama + ',',
    '',
    'Dengan penuh kebanggaan dan kehangatan, kami mengundang Anda untuk hadir dalam malam',
    'perpisahan yang tak terlupakan — satu malam terakhir bersama, dibalut keindahan dan kenangan.',
    '',
    '--- DETAIL ACARA ---',
    'Acara   : ' + eventName,
    'Tanggal : ' + eventDate,
    'Open gate: ' + gateText,
    'Venue   : ' + venue,
    'Alamat  : ' + address,
    'Dresscode: Masquerade',
    '',
    '--- TIKET DIGITAL ---',
    'Kode tiket : ' + id8,
    'Buka tiket : ' + tiketUrl,
    '',
    '--- PETUNJUK ARAH ---',
    mapsUrl,
    '',
    '================================',
    'Email ini dikirim khusus untuk ' + nama + '.',
    'Jangan bagikan kode tiket kepada siapa pun.',
    'Panitia Farewell Party HIMARIA 2026'
  ].join('\n');
}


// ---- Helper: escape HTML untuk konten email ----

function escapeHtml_(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}


// ===================== HANDLER: GUEST (R4) =====================

function handleGuest(params) {
  var id = typeof params.id === 'string' ? params.id.trim() : '';

  // Validasi format UUID
  if (!UUID_RE.test(id)) {
    return err_('ID tidak valid');
  }

  var row = findRegById_(id);
  if (!row) {
    return ok_({ ok: true, found: false, error: 'NOT_FOUND' });
  }

  // Hanya kembalikan nama dan status hadir — jangan bocorkan data lain
  var hadir = String(row.rsvp || '') === 'Hadir';
  return ok_({ nama: String(row.nama || ''), hadir: hadir });
}


// ===================== HANDLER: SCANNER PANITIA (R5) =====================

/**
 * Check-in peserta via QR UUID atau pilih manual.
 * Payload: { id, pin, force? }
 * Status hasil: VALID | ALREADY | PAYMENT_PENDING | NOT_ATTENDING | NOT_FOUND | BAD_PIN | LOCKED
 */
function handleCheckin(body) {
  var rawId = typeof body.id === 'string' ? body.id.trim() : '';

  var authErr = verifyPin_(body.pin, 'CHECKIN', rawId.slice(0, 64));
  if (authErr) return authErr;

  if (!rawId || !UUID_RE.test(rawId)) {
    writeLog_('CHECKIN', rawId.slice(0, 64), 'NOT_FOUND', 'Format QR/ID tidak valid');
    return err_('Tiket tidak ditemukan', { status: 'NOT_FOUND' });
  }

  var force = body.force === true;

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    writeLog_('CHECKIN', rawId, 'LOCK_FAIL', 'Server sibuk saat check-in');
    return err_('Server sedang sibuk, silakan coba scan ulang', { status: 'ERROR' });
  }

  try {
    var sheet = sheetReg_();
    if (!sheet) {
      writeLog_('CHECKIN', rawId, 'ERROR', 'Tab Registrasi tidak ditemukan');
      return err_('Terjadi kesalahan pada server', { status: 'ERROR' });
    }

    var row = findRegById_(rawId);
    if (!row) {
      writeLog_('CHECKIN', rawId, 'NOT_FOUND', 'UUID tidak ditemukan di sheet');
      return err_('Tiket tidak ditemukan', { status: 'NOT_FOUND' });
    }

    var nama       = String(row.nama || '');
    var departemen = String(row.departemen || '');
    var rsvp       = String(row.rsvp || '').trim();
    var pembayaran = String(row.status_pembayaran || '').trim();
    var kehadiran  = String(row.status_kehadiran || '').trim();

    if (rsvp !== 'Hadir') {
      writeLog_('CHECKIN', rawId, 'NOT_ATTENDING', nama + ' (rsvp=' + (rsvp || '-') + ')');
      return err_('Tamu terdaftar dengan status Tidak Hadir', {
        status:     'NOT_ATTENDING',
        nama:       nama,
        departemen: departemen
      });
    }

    if (kehadiran === 'Hadir') {
      var firstInfo = formatWaktuInfo_(row.waktu_checkin);
      writeLog_('CHECKIN', rawId, 'ALREADY', nama + ' — sudah check-in (' + (firstInfo.text || '-') + ')');
      return err_('Tamu sudah check-in sebelumnya', {
        status:            'ALREADY',
        nama:              nama,
        departemen:        departemen,
        waktu_checkin:     firstInfo.iso,
        waktu_text:        firstInfo.text,
        status_pembayaran: pembayaran
      });
    }

    var isVerified = pembayaran === 'Terverifikasi';
    if (!isVerified && !force) {
      writeLog_('CHECKIN', rawId, 'PAYMENT_PENDING', nama + ' (pembayaran=' + (pembayaran || 'kosong') + ')');
      return err_('Pembayaran belum terverifikasi', {
        status:            'PAYMENT_PENDING',
        nama:              nama,
        departemen:        departemen,
        status_pembayaran: pembayaran || 'Menunggu'
      });
    }

    var now = new Date();
    var nowInfo = formatWaktuInfo_(now);

    // Tulis status_kehadiran dan waktu_checkin sekaligus secara atomik
    sheet.getRange(row._row, colReg_('status_kehadiran'), 1, 2).setValues([['Hadir', now]]);

    var override = !isVerified && force;
    if (override) {
      var prevNote = String(row.catatan || '').trim();
      var overrideNote = '[Override check-in ' + nowInfo.text + ': status_pembayaran=' + (pembayaran || 'Menunggu') + ']';
      var nextNote = prevNote ? (prevNote + ' | ' + overrideNote) : overrideNote;
      sheet.getRange(row._row, colReg_('catatan')).setValue(sanitize_(nextNote));
    }

    SpreadsheetApp.flush();

    writeLog_(
      'CHECKIN',
      rawId,
      override ? 'VALID_OVERRIDE' : 'VALID',
      nama + ' (' + departemen + ')' + (override ? ' — override pembayaran: ' + (pembayaran || 'Menunggu') : '')
    );

    return ok_({
      status:            'VALID',
      nama:              nama,
      departemen:        departemen,
      waktu_checkin:     nowInfo.iso,
      waktu_text:        nowInfo.text,
      status_pembayaran: pembayaran,
      override:          override
    });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Pencarian manual tamu berdasarkan nama, email, atau awalan UUID.
 * Payload: { q, pin } — maks 5 hasil, tanpa membocorkan email/bukti transfer.
 */
function handleSearch(body) {
  var authErr = verifyPin_(body.pin, 'SEARCH', '');
  if (authErr) return authErr;

  var q = typeof body.q === 'string' ? body.q.trim().toLowerCase() : '';
  if (q.length < 2) {
    return err_('Masukkan minimal 2 karakter untuk mencari');
  }

  var all = allReg_();
  var results = [];

  for (var i = 0; i < all.length; i++) {
    var r     = all[i];
    var nama  = String(r.nama || '');
    var email = String(r.email || '');
    var id    = String(r.id || '');

    if (
      nama.toLowerCase().indexOf(q) !== -1 ||
      email.toLowerCase().indexOf(q) !== -1 ||
      id.toLowerCase().indexOf(q) === 0
    ) {
      var waktuInfo = formatWaktuInfo_(r.waktu_checkin);
      results.push({
        id:                id,
        nama:              nama,
        departemen:        String(r.departemen || ''),
        rsvp:              String(r.rsvp || ''),
        status_pembayaran: String(r.status_pembayaran || ''),
        status_kehadiran:  String(r.status_kehadiran || ''),
        waktu_checkin:     waktuInfo.iso,
        waktu_text:        waktuInfo.text
      });
      if (results.length >= MAX_SEARCH_RESULTS) break;
    }
  }

  return ok_({ results: results });
}

/**
 * Statistik ringkas kehadiran untuk panel panitia.
 * Payload: { pin }
 */
function handleStats(body) {
  var authErr = verifyPin_(body.pin, 'STATS', '');
  if (authErr) return authErr;

  var all = allReg_();
  var totalHadir = 0;
  var sudahCheckin = 0;

  for (var i = 0; i < all.length; i++) {
    if (String(all[i].rsvp || '').trim() === 'Hadir') {
      totalHadir++;
      if (String(all[i].status_kehadiran || '').trim() === 'Hadir') {
        sudahCheckin++;
      }
    }
  }

  return ok_({
    sudah_checkin: sudahCheckin,
    total_hadir:   totalHadir,
    belum_checkin: totalHadir - sudahCheckin,
    ts:            new Date().toISOString()
  });
}


// ---- Helper keamanan PIN & waktu check-in (R5) ----

function constantTimeEqual_(a, b) {
  var s1 = String(a || '');
  var s2 = String(b || '');
  var maxLen = Math.max(s1.length, s2.length);
  var diff = s1.length ^ s2.length;

  for (var i = 0; i < maxLen; i++) {
    var c1 = i < s1.length ? s1.charCodeAt(i) : 0;
    var c2 = i < s2.length ? s2.charCodeAt(i) : 0;
    diff |= (c1 ^ c2);
  }

  return diff === 0 && s1.length > 0;
}

function verifyPin_(rawPin, aksi, idForLog) {
  var expected = prop_('COMMITTEE_PIN').trim();
  if (!expected) {
    writeLog_(aksi, idForLog || '', 'ERROR', 'COMMITTEE_PIN belum diatur');
    return err_('PIN panitia belum dikonfigurasi di Script Properties', { status: 'CONFIG_ERROR' });
  }

  var cache = CacheService.getScriptCache();
  var lockedUntil = Number(cache.get('pin_locked_until') || 0);
  if (lockedUntil > Date.now()) {
    var rem = Math.max(1, Math.ceil((lockedUntil - Date.now()) / 1000));
    writeLog_(aksi, idForLog || '', 'LOCKED', 'Terkunci sisa ' + rem + ' dtk');
    return err_(
      'Terlalu banyak percobaan PIN salah. Coba lagi dalam ' + Math.ceil(rem / 60) + ' menit',
      { status: 'LOCKED', retryAfter: rem }
    );
  }

  var provided = (typeof rawPin === 'string' || typeof rawPin === 'number')
    ? String(rawPin).trim()
    : '';

  if (!constantTimeEqual_(provided, expected)) {
    var fails = (parseInt(cache.get('pin_fail_count'), 10) || 0) + 1;
    if (fails >= PIN_MAX_FAIL) {
      var until = Date.now() + PIN_LOCK_SECONDS * 1000;
      cache.put('pin_locked_until', String(until), PIN_LOCK_SECONDS);
      cache.remove('pin_fail_count');
      writeLog_(aksi, idForLog || '', 'LOCKED', 'PIN salah ke-' + fails + ', dikunci 5 menit');
      return err_(
        'Terlalu banyak percobaan PIN salah. Scanner dikunci selama 5 menit',
        { status: 'LOCKED', retryAfter: PIN_LOCK_SECONDS }
      );
    }

    cache.put('pin_fail_count', String(fails), PIN_LOCK_SECONDS);
    var left = PIN_MAX_FAIL - fails;
    writeLog_(aksi, idForLog || '', 'BAD_PIN', 'Percobaan salah ' + fails + '/' + PIN_MAX_FAIL);
    return err_('PIN salah (sisa percobaan: ' + left + ')', {
      status:       'BAD_PIN',
      attemptsLeft: left
    });
  }

  try {
    if (cache.get('pin_fail_count')) cache.remove('pin_fail_count');
  } catch (_) {}

  return null;
}

function findRegById_(id) {
  var target = String(id || '').trim().toLowerCase();
  if (!target) return null;
  var all = allReg_();
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].id || '').trim().toLowerCase() === target) {
      return all[i];
    }
  }
  return null;
}

function formatWaktuInfo_(val) {
  if (!val) return { iso: '', text: '' };
  var dt = val instanceof Date ? val : new Date(val);
  if (!isNaN(dt.getTime())) {
    return {
      iso:  dt.toISOString(),
      text: Utilities.formatDate(dt, 'Asia/Jakarta', 'dd/MM HH:mm:ss') + ' WIB'
    };
  }
  var raw = String(val).trim();
  return { iso: raw, text: raw };
}


// ===================== RESPONS JSON =====================

function ok_(data) {
  var payload = { ok: true };
  for (var k in data) {
    if (data.hasOwnProperty(k)) payload[k] = data[k];
  }
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function err_(msg, extra) {
  var payload = { ok: false, error: String(msg) };
  if (extra && typeof extra === 'object') {
    for (var k in extra) {
      if (extra.hasOwnProperty(k)) payload[k] = extra[k];
    }
  }
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}


// ===================== SCRIPT PROPERTIES =====================

function prop_(key) {
  return PropertiesService.getScriptProperties().getProperty(key) || '';
}

function propReq_(key) {
  var val = prop_(key);
  if (!val) throw new Error('Script Property "' + key + '" belum diisi');
  return val;
}


// ===================== AKSES SHEET =====================

function ss_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function sheetReg_() {
  return ss_().getSheetByName(SHEET_REG);
}

function sheetLog_() {
  return ss_().getSheetByName(SHEET_LOG);
}

function allReg_() {
  var sheet = sheetReg_();
  if (!sheet) return [];
  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  var hdr = data[0];
  return data.slice(1).map(function(row, i) {
    var obj = {};
    hdr.forEach(function(h, j) { obj[h] = row[j]; });
    obj._row = i + 2;
    return obj;
  });
}

function findReg_(field, value) {
  var all = allReg_();
  for (var i = 0; i < all.length; i++) {
    if (all[i][field] === value) return all[i];
  }
  return null;
}

function colReg_(headerName) {
  var idx = HEADERS_REG.indexOf(headerName);
  if (idx === -1) throw new Error('Kolom tidak dikenal: ' + headerName);
  return idx + 1;
}


// ===================== LOGGING =====================

function writeLog_(aksi, id, hasil, detail) {
  try {
    var sheet = sheetLog_();
    if (!sheet) return;
    sheet.appendRow([
      new Date(),
      String(aksi),
      String(id || ''),
      String(hasil || ''),
      String(detail || '').slice(0, 500)
    ]);
  } catch (_) {}
}


// ===================== SANITASI =====================

function sanitize_(val) {
  if (typeof val !== 'string') return val;
  if (/^[=+\-@]/.test(val)) return "'" + val;
  return val;
}


// ===================== MENU SPREADSHEET (R4) =====================

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Undangan')
    .addItem('Kirim ulang email yang belum terkirim', 'kirimUlangBelumTerkirim')
    .addItem('Kirim ulang ke baris terpilih', 'kirimUlangBarisTerpilih')
    .addToUi();
}

/**
 * Iterasi semua baris Registrasi → cari yang rsvp=Hadir & email_terkirim=FALSE
 * → kirim email → update kolom email_terkirim
 */
function kirimUlangBelumTerkirim() {
  var sheet = sheetReg_();
  if (!sheet) {
    SpreadsheetApp.getUi().alert('Tab Registrasi tidak ditemukan.');
    return;
  }

  var all = allReg_();
  var sent = 0;
  var failed = 0;

  for (var i = 0; i < all.length; i++) {
    var row = all[i];
    var isHadir = String(row.rsvp || '') === 'Hadir';
    var emailSent = row.email_terkirim;
    // Anggap belum terkirim jika nilai falsy atau teks "FALSE"
    var belumTerkirim = !emailSent || String(emailSent).toUpperCase() === 'FALSE';

    if (!isHadir || !belumTerkirim) continue;

    var ok = false;
    try {
      ok = sendInvitation(row);
    } catch (_) {
      ok = false;
    }

    try {
      sheet.getRange(row._row, colReg_('email_terkirim')).setValue(ok);
    } catch (_) {}

    if (ok) sent++;
    else failed++;
  }

  SpreadsheetApp.getUi().alert(
    'Selesai.\n\nTerkirim : ' + sent + '\nGagal     : ' + failed
  );
}

/**
 * Kirim ulang email untuk baris yang sedang dipilih di Spreadsheet.
 * Proses semua baris dalam selection yang rsvp=Hadir.
 */
function kirimUlangBarisTerpilih() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  var selection = sheet.getActiveRange();
  if (!selection) {
    SpreadsheetApp.getUi().alert('Pilih baris terlebih dahulu.');
    return;
  }

  var startRow = selection.getRow();
  var numRows  = selection.getNumRows();
  var hdr      = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];

  var colId    = hdr.indexOf('id');
  var colNama  = hdr.indexOf('nama');
  var colEmail = hdr.indexOf('email');
  var colRsvp  = hdr.indexOf('rsvp');
  var colSent  = hdr.indexOf('email_terkirim');

  if (colId === -1 || colEmail === -1) {
    SpreadsheetApp.getUi().alert('Pastikan kursor berada di tab Registrasi.');
    return;
  }

  var sent = 0;
  var failed = 0;
  var skipped = 0;

  for (var r = startRow; r < startRow + numRows; r++) {
    if (r === 1) { skipped++; continue; } // skip header
    var rowData_ = sheet.getRange(r, 1, 1, hdr.length).getValues()[0];
    var isHadir = String(rowData_[colRsvp] || '') === 'Hadir';

    if (!isHadir) { skipped++; continue; }

    var rowObj = {
      id:          String(rowData_[colId]    || ''),
      nama:        String(rowData_[colNama]  || ''),
      email:       String(rowData_[colEmail] || ''),
      departemen:  '',
      rsvp:        'Hadir',
      _row:        r
    };
    if (!rowObj.id || !rowObj.email) { skipped++; continue; }

    var ok = false;
    try {
      ok = sendInvitation(rowObj);
    } catch (_) {
      ok = false;
    }

    if (colSent !== -1) {
      try {
        sheet.getRange(r, colSent + 1).setValue(ok);
      } catch (_) {}
    }

    if (ok) sent++;
    else failed++;
  }

  SpreadsheetApp.getUi().alert(
    'Selesai.\n\nTerkirim : ' + sent + '\nGagal    : ' + failed + '\nDilewati : ' + skipped
  );
}


// ===================== SETUP =====================

function setup() {
  var spreadsheet = ss_();

  // ---- Tab Registrasi ----
  var reg = spreadsheet.getSheetByName(SHEET_REG);
  if (!reg) {
    reg = spreadsheet.insertSheet(SHEET_REG);
  } else {
    reg.clear();
    reg.clearDataValidations();
  }

  var regH = reg.getRange(1, 1, 1, HEADERS_REG.length);
  regH.setValues([HEADERS_REG]);
  regH.setFontWeight('bold');
  regH.setBackground('#5a1426');
  regH.setFontColor('#cfa957');
  reg.setFrozenRows(1);

  var regWidths = [300, 170, 200, 250, 120, 100, 300, 160, 130, 150, 170, 200];
  regWidths.forEach(function(w, i) { reg.setColumnWidth(i + 1, w); });

  var rulePembayaran = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Menunggu', 'Terverifikasi', 'Ditolak'], true)
    .setAllowInvalid(false)
    .build();
  reg.getRange(2, 8, 999).setDataValidation(rulePembayaran);

  var ruleKehadiran = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Belum', 'Hadir', '-'], true)
    .setAllowInvalid(false)
    .build();
  reg.getRange(2, 10, 999).setDataValidation(ruleKehadiran);

  // ---- Tab Log ----
  var log = spreadsheet.getSheetByName(SHEET_LOG);
  if (!log) {
    log = spreadsheet.insertSheet(SHEET_LOG);
  } else {
    log.clear();
  }

  var logH = log.getRange(1, 1, 1, HEADERS_LOG.length);
  logH.setValues([HEADERS_LOG]);
  logH.setFontWeight('bold');
  logH.setBackground('#5a1426');
  logH.setFontColor('#cfa957');
  log.setFrozenRows(1);

  var logWidths = [170, 120, 300, 120, 400];
  logWidths.forEach(function(w, i) { log.setColumnWidth(i + 1, w); });

  spreadsheet.setActiveSheet(reg);

  SpreadsheetApp.getUi().alert(
    '✅ Setup selesai!\n\n' +
    'Tab "Registrasi" dan "Log" sudah dibuat.\n\n' +
    'Langkah selanjutnya:\n' +
    '1. Buka ⚙️ Project Settings → Script Properties\n' +
    '2. Isi semua property yang dibutuhkan (lihat README-setup.md)\n' +
    '3. Deploy → New deployment → Web app\n' +
    '   • Execute as: Me\n' +
    '   • Who has access: Anyone\n' +
    '4. Salin URL …/exec ke docs/js/config.js'
  );
}