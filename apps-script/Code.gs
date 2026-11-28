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


// ===================== ROUTER =====================

function doGet(e) {
  var params = (e && e.parameter) || {};
  var action = params.action || 'ping';

  try {
    switch (action) {
      case 'ping':  return ok_({ msg: 'pong', ts: new Date().toISOString() });
      case 'guest': return handleGuest(params);
      case 'stats': return handleStats(params);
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


// ---- Kirim Invitation Letter (stub — diisi di R4) ----

/**
 * @param {Object} rowData  { id, nama, email, departemen, rsvp, _row }
 * @returns {boolean} true jika email berhasil terkirim
 */
function sendInvitation(rowData) {
  // Stub: belum mengirim email, selalu return false
  // Akan diimplementasikan di fase R4
  return false;
}


// ===================== HANDLER STUBS (R4 / R5) =====================

/** @stub — diimplementasikan di fase R4 */
function handleGuest(params) {
  return err_('Fitur belum aktif');
}

/** @stub — diimplementasikan di fase R5 */
function handleCheckin(body) {
  return err_('Check-in belum aktif');
}

/** @stub — diimplementasikan di fase R5 */
function handleSearch(body) {
  return err_('Pencarian belum aktif');
}

/** @stub — diimplementasikan di fase R5 */
function handleStats(params) {
  return err_('Statistik belum aktif');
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

function err_(msg) {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: false, error: String(msg) }))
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
