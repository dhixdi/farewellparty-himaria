// ============================================================
//  Code.gs — Backend Farewell Party HIMARIA 2026
//  "Unveiled Memories: One Last Night"
//
//  Web App endpoint: doGet / doPost
//  Database       : Google Spreadsheet (Registrasi & Log)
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

  var action = body.action || '';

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


// ===================== HANDLER STUBS (R2 / R4 / R5) =====================

/** @stub — diimplementasikan di fase R2 */
function handleRsvp(body) {
  return err_('RSVP belum aktif');
}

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

/**
 * Balas dengan JSON sukses.
 * @param {Object} data  Properti tambahan (digabung dengan {ok:true}).
 */
function ok_(data) {
  var payload = { ok: true };
  for (var k in data) {
    if (data.hasOwnProperty(k)) payload[k] = data[k];
  }
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Balas dengan JSON error.
 * Tidak pernah membocorkan stack trace ke klien.
 * @param {string} msg  Pesan error yang aman ditampilkan.
 */
function err_(msg) {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: false, error: String(msg) }))
    .setMimeType(ContentService.MimeType.JSON);
}


// ===================== SCRIPT PROPERTIES =====================

/**
 * Baca satu Script Property, kembalikan string kosong jika tidak ada.
 */
function prop_(key) {
  return PropertiesService.getScriptProperties().getProperty(key) || '';
}

/**
 * Baca Script Property, lempar error jika kosong.
 */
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

/**
 * Ambil semua data registrasi sebagai array of objects.
 * Tiap object punya properti sesuai header + `_row` (nomor baris di sheet).
 */
function allReg_() {
  var sheet = sheetReg_();
  if (!sheet) return [];
  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];            // hanya header
  var hdr = data[0];
  return data.slice(1).map(function(row, i) {
    var obj = {};
    hdr.forEach(function(h, j) { obj[h] = row[j]; });
    obj._row = i + 2;                         // baris 1 = header
    return obj;
  });
}

/**
 * Cari satu registrasi berdasarkan field.
 * @returns {Object|null}
 */
function findReg_(field, value) {
  var all = allReg_();
  for (var i = 0; i < all.length; i++) {
    if (all[i][field] === value) return all[i];
  }
  return null;
}

/**
 * Nomor kolom (1-based) dari nama header di tab Registrasi.
 */
function colReg_(headerName) {
  var idx = HEADERS_REG.indexOf(headerName);
  if (idx === -1) throw new Error('Kolom tidak dikenal: ' + headerName);
  return idx + 1;
}


// ===================== LOGGING =====================

/**
 * Tulis satu baris ke tab Log. Tidak pernah melempar error.
 */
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
  } catch (_) {
    // Logging tidak boleh menggagalkan operasi utama
  }
}


// ===================== SANITASI =====================

/**
 * Cegah formula injection (aturan 8 README).
 * Nilai yang diawali  = + - @  diberi awalan apostrof agar tidak
 * ditafsir sebagai formula oleh Sheets.
 */
function sanitize_(val) {
  if (typeof val !== 'string') return val;
  if (/^[=+\-@]/.test(val)) return "'" + val;
  return val;
}


// ===================== SETUP =====================

/**
 * Jalankan SEKALI untuk membuat tab Registrasi dan Log
 * beserta header, freeze, dan dropdown.
 *
 * Idempoten: aman dijalankan ulang (tab yang sudah ada di-clear).
 *
 * Cara menjalankan:
 *   Editor Apps Script → pilih fungsi setup → ▶ Run
 *   Setujui izin saat diminta.
 */
function setup() {
  var spreadsheet = ss_();

  // ---- Tab Registrasi ------------------------------------------------
  var reg = spreadsheet.getSheetByName(SHEET_REG);
  if (!reg) {
    reg = spreadsheet.insertSheet(SHEET_REG);
  } else {
    reg.clear();
    reg.clearDataValidations();
  }

  // Header
  var regH = reg.getRange(1, 1, 1, HEADERS_REG.length);
  regH.setValues([HEADERS_REG]);
  regH.setFontWeight('bold');
  regH.setBackground('#5a1426');
  regH.setFontColor('#cfa957');
  reg.setFrozenRows(1);

  // Lebar kolom agar mudah dibaca
  var regWidths = [300, 170, 200, 250, 120, 100, 300, 160, 130, 150, 170, 200];
  regWidths.forEach(function(w, i) { reg.setColumnWidth(i + 1, w); });

  // Dropdown: status_pembayaran (kolom 8), baris 2 s/d 1000
  var rulePembayaran = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Menunggu', 'Terverifikasi', 'Ditolak'], true)
    .setAllowInvalid(false)
    .build();
  reg.getRange(2, 8, 999).setDataValidation(rulePembayaran);

  // Dropdown: status_kehadiran (kolom 10), baris 2 s/d 1000
  var ruleKehadiran = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Belum', 'Hadir', '-'], true)
    .setAllowInvalid(false)
    .build();
  reg.getRange(2, 10, 999).setDataValidation(ruleKehadiran);

  // ---- Tab Log -------------------------------------------------------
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

  // ---- Selesai -------------------------------------------------------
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
