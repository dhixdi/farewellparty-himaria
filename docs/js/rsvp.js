/**
 * rsvp.js — Logika Form RSVP Bertahap
 * Fase R3 — Farewell Party HIMARIA 2026
 *
 * Alur:
 *   Step 1: Data Diri (nama, email, departemen)
 *   Step 2: Konfirmasi kehadiran (hadir / tidak hadir)
 *   Step 3: Pembayaran + upload bukti (hanya jika hadir)
 *   Step 4: Ringkasan + kirim
 *   Step 5: Sukses
 */

(function () {
  'use strict';

  /* ==================================================================
     State Global
  ================================================================== */
  var state = {
    nama: '',
    email: '',
    departemen: '',
    hadir: null,          // true = hadir, false = tidak hadir
    buktiBase64: null,    // string base64 JPEG setelah kompres
    buktiNama: '',
    requestId: '',        // UUID per percobaan kirim
    formOpenedAt: 0,      // timestamp saat form dibuka (ms)
    kirimSedangBerjalan: false
  };

  /* ==================================================================
     Init
  ================================================================== */
  document.addEventListener('DOMContentLoaded', function () {
    state.formOpenedAt = Date.now();
    populasiDepartemen();
    initStep1();
    initStep2();
    initStep3();
    initStep4();
  });

  /* ==================================================================
     Populasi dropdown departemen dari CONFIG
  ================================================================== */
  function populasiDepartemen() {
    var select = document.getElementById('f-dept');
    if (!select) return;
    var depts = (window.CONFIG && window.CONFIG.DEPARTEMEN) || [];
    depts.forEach(function (d) {
      var opt = document.createElement('option');
      opt.value = d;
      opt.textContent = d;
      select.appendChild(opt);
    });
  }

  /* ==================================================================
     Step 1 — Data Diri
  ================================================================== */
  function initStep1() {
    var form = document.getElementById('form-data');
    if (!form) return;

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var valid = validasiStep1();
      if (valid) {
        state.nama        = document.getElementById('f-nama').value.trim();
        state.email       = document.getElementById('f-email').value.trim();
        state.departemen  = document.getElementById('f-dept').value;
        pindahStep(1, 2);
      }
    });
  }

  function validasiStep1() {
    var ok = true;

    var nama  = document.getElementById('f-nama');
    var email = document.getElementById('f-email');
    var dept  = document.getElementById('f-dept');

    // Nama
    var namaVal = nama.value.trim();
    if (namaVal.length < 2 || namaVal.length > 60) {
      tampilError('err-nama', 'Nama harus antara 2–60 karakter.');
      setInvalid(nama, true);
      ok = false;
    } else {
      tampilError('err-nama', '');
      setInvalid(nama, false);
    }

    // Email
    var emailVal = email.value.trim();
    if (!emailVal || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
      tampilError('err-email', 'Masukkan alamat email yang valid.');
      setInvalid(email, true);
      ok = false;
    } else {
      tampilError('err-email', '');
      setInvalid(email, false);
    }

    // Departemen
    if (!dept.value) {
      tampilError('err-dept', 'Pilih departemen atau biro kamu.');
      setInvalid(dept, true);
      ok = false;
    } else {
      tampilError('err-dept', '');
      setInvalid(dept, false);
    }

    return ok;
  }

  /* ==================================================================
     Step 2 — Kehadiran
  ================================================================== */
  function initStep2() {
    var btnBack = document.getElementById('back-2');
    var btnHadir = document.getElementById('btn-hadir');
    var btnTidak = document.getElementById('btn-tidak-hadir');

    if (btnBack) btnBack.addEventListener('click', function () { pindahStep(2, 1); });

    if (btnHadir) {
      btnHadir.addEventListener('click', function () {
        state.hadir = true;
        setAriaPressed(btnHadir, true);
        setAriaPressed(btnTidak, false);
        // Jeda kecil agar user merasakan feedback
        setTimeout(function () { pindahStep(2, 3); }, 180);
      });
    }

    if (btnTidak) {
      btnTidak.addEventListener('click', function () {
        state.hadir = false;
        setAriaPressed(btnTidak, true);
        setAriaPressed(btnHadir, false);
        // Tidak hadir: lewati step 3, langsung ke step 4
        setTimeout(function () { pindahStep(2, 4); }, 180);
      });
    }
  }

  /* ==================================================================
     Step 3 — Pembayaran + Upload
  ================================================================== */
  function initStep3() {
    var btnBack  = document.getElementById('back-3');
    var btnKe4   = document.getElementById('btn-ke-4');
    var btnSalin = document.getElementById('btn-salin');
    var dropzone = document.getElementById('upload-dropzone');
    var inputFile = document.getElementById('f-bukti');
    var btnHapus = document.getElementById('btn-hapus-foto');

    if (btnBack) btnBack.addEventListener('click', function () { pindahStep(3, 2); });

    if (btnKe4) {
      btnKe4.addEventListener('click', function () {
        if (validasiStep3()) pindahStep(3, 4);
      });
    }

    // Salin nomor rekening
    if (btnSalin) {
      btnSalin.addEventListener('click', function () {
        var nomor = (window.CONFIG && window.CONFIG.PAYMENT && window.CONFIG.PAYMENT.number) || '';
        if (!nomor) return;
        var label = document.getElementById('salin-label');
        navigator.clipboard.writeText(nomor).then(function () {
          btnSalin.classList.add('btn-salin--tersalin');
          if (label) label.textContent = 'Tersalin!';
          setTimeout(function () {
            btnSalin.classList.remove('btn-salin--tersalin');
            if (label) label.textContent = 'Salin';
          }, 2000);
        }).catch(function () {
          // Fallback: seleksi manual
          var el = document.getElementById('pay-nomor');
          if (el) {
            var range = document.createRange();
            range.selectNode(el);
            window.getSelection().removeAllRanges();
            window.getSelection().addRange(range);
          }
        });
      });
    }

    // Dropzone — klik untuk memilih file
    if (dropzone && inputFile) {
      dropzone.addEventListener('click', function (e) {
        // Jangan trigger jika klik pada tombol hapus
        if (e.target.closest('#btn-hapus-foto')) return;
        inputFile.click();
      });

      dropzone.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          inputFile.click();
        }
      });

      // Drag & drop
      dropzone.addEventListener('dragover', function (e) {
        e.preventDefault();
        dropzone.classList.add('upload-dropzone--drag');
      });

      dropzone.addEventListener('dragleave', function () {
        dropzone.classList.remove('upload-dropzone--drag');
      });

      dropzone.addEventListener('drop', function (e) {
        e.preventDefault();
        dropzone.classList.remove('upload-dropzone--drag');
        var file = e.dataTransfer.files[0];
        if (file) prosesFile(file);
      });

      inputFile.addEventListener('change', function () {
        if (inputFile.files[0]) prosesFile(inputFile.files[0]);
      });
    }

    // Hapus foto
    if (btnHapus) {
      btnHapus.addEventListener('click', function (e) {
        e.stopPropagation();
        hapusFoto();
      });
    }
  }

  function validasiStep3() {
    if (!state.buktiBase64) {
      tampilError('err-bukti', 'Mohon unggah foto bukti transfer terlebih dahulu.');
      return false;
    }
    tampilError('err-bukti', '');
    return true;
  }

  /* ----- File processing + kompres ----- */
  var MAKS_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB sebelum kompres
  var MAKS_DIM        = 1280;
  var JPEG_QUALITY    = 0.8;

  function prosesFile(file) {
    // Validasi tipe
    var tipeOK = /^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) ||
                 /\.(jpg|jpeg|png|webp|heic|heif)$/i.test(file.name);
    if (!tipeOK) {
      tampilError('err-bukti', 'Format tidak didukung. Gunakan JPG, PNG, atau WebP.');
      return;
    }

    // Validasi ukuran
    if (file.size > MAKS_SIZE_BYTES) {
      tampilError('err-bukti', 'Ukuran file terlalu besar (maks 8 MB).');
      return;
    }

    tampilError('err-bukti', '');

    var reader = new FileReader();
    reader.onload = function (e) {
      var img = new Image();
      img.onload = function () {
        kompresGambar(img, file.name);
      };
      img.onerror = function () {
        tampilError('err-bukti', 'Gagal membaca gambar. Coba file lain.');
      };
      img.src = e.target.result;
    };
    reader.onerror = function () {
      tampilError('err-bukti', 'Gagal membaca file. Coba lagi.');
    };
    reader.readAsDataURL(file);

    state.buktiNama = file.name;
  }

  function kompresGambar(img, namaFile) {
    var w = img.naturalWidth;
    var h = img.naturalHeight;

    // Skala turun jika terlalu besar
    if (w > MAKS_DIM || h > MAKS_DIM) {
      if (w >= h) { h = Math.round(h * MAKS_DIM / w); w = MAKS_DIM; }
      else         { w = Math.round(w * MAKS_DIM / h); h = MAKS_DIM; }
    }

    var canvas = document.createElement('canvas');
    canvas.width  = w;
    canvas.height = h;
    var ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);

    var dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    state.buktiBase64 = dataUrl.split(',')[1]; // hanya payload base64

    // Tampilkan preview
    var previewBox = document.getElementById('upload-preview');
    var placeholder = document.getElementById('upload-placeholder');
    var previewImg  = document.getElementById('preview-img');
    var previewInfo = document.getElementById('preview-info');

    if (previewImg) previewImg.src = dataUrl;
    if (previewInfo) {
      var kb = Math.round(state.buktiBase64.length * 3 / 4 / 1024);
      previewInfo.textContent = namaFile + ' \u2022 ' + w + '\u00D7' + h + 'px \u2022 ~' + kb + ' KB (setelah kompres)';
    }
    if (placeholder) placeholder.hidden = true;
    if (previewBox)  { previewBox.hidden = false; previewBox.removeAttribute('hidden'); }

    tampilError('err-bukti', '');
  }

  function hapusFoto() {
    state.buktiBase64 = null;
    state.buktiNama   = '';

    var previewBox  = document.getElementById('upload-preview');
    var placeholder = document.getElementById('upload-placeholder');
    var previewImg  = document.getElementById('preview-img');
    var inputFile   = document.getElementById('f-bukti');

    if (previewImg) previewImg.src = '';
    if (previewBox) previewBox.hidden = true;
    if (placeholder) placeholder.hidden = false;
    if (inputFile)  inputFile.value = '';

    tampilError('err-bukti', '');
  }

  /* ==================================================================
     Step 4 — Ringkasan + Kirim
  ================================================================== */
  function initStep4() {
    var btnBack  = document.getElementById('back-4');
    var btnKirim = document.getElementById('btn-kirim');
    var btnRetry = document.getElementById('btn-retry');

    if (btnBack) {
      btnBack.addEventListener('click', function () {
        if (state.hadir) pindahStep(4, 3);
        else             pindahStep(4, 2);
      });
    }

    if (btnKirim) btnKirim.addEventListener('click', kirimRsvp);
    if (btnRetry) btnRetry.addEventListener('click', kirimRsvp);
  }

  /* ==================================================================
     Pindah Step
  ================================================================== */
  function pindahStep(dari, ke) {
    var dari_el = document.getElementById('step-' + dari);
    var ke_el   = document.getElementById('step-' + ke);
    var sukses_el = document.getElementById('step-sukses');

    // Sembunyikan semua
    var semua = document.querySelectorAll('.rsvp-step');
    semua.forEach(function (s) { s.classList.add('rsvp-step--hidden'); });

    // Tampilkan target
    if (ke === 'sukses') {
      if (sukses_el) sukses_el.classList.remove('rsvp-step--hidden');
      updateStepper(-1); // semua done
      document.getElementById('stepper').hidden = true;
    } else {
      if (ke_el) ke_el.classList.remove('rsvp-step--hidden');
      updateStepper(ke);
    }

    // Jika pindah ke step 2 — isi nota
    if (ke === 2) {
      isiNota('nota-nama', 'nota-email', 'nota-dept');
    }

    // Jika pindah ke step 3 — isi info pembayaran
    if (ke === 3) {
      isiNota('nota-nama-3', 'nota-email-3', 'nota-dept-3');
      isiInfoPembayaran();
      // Reset hadir button visual
      var btnHadir = document.getElementById('btn-hadir');
      var btnTidak = document.getElementById('btn-tidak-hadir');
      if (btnHadir) setAriaPressed(btnHadir, true);
      if (btnTidak) setAriaPressed(btnTidak, false);
    }

    // Jika pindah ke step 4 — isi ringkasan
    if (ke === 4) {
      isiRingkasan();
    }

    // Scroll ke atas card
    var card = document.getElementById('rsvp-card');
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function updateStepper(aktif) {
    var total = [1, 2, 3, 4];
    total.forEach(function (n) {
      var el   = document.getElementById('step-ind-' + n);
      if (!el) return;

      el.classList.remove('stepper__step--active', 'stepper__step--done', 'stepper__step--skip');
      el.removeAttribute('aria-current');

      if (aktif === -1 || n < aktif) {
        el.classList.add('stepper__step--done');
      } else if (n === aktif) {
        el.classList.add('stepper__step--active');
        el.setAttribute('aria-current', 'step');
      }

      // Step 3 dilewati jika tidak hadir
      if (n === 3 && state.hadir === false) {
        el.classList.add('stepper__step--skip');
      }
    });

    // Update garis
    ['1-2', '2-3', '3-4'].forEach(function (pair) {
      var lineEl = document.getElementById('line-' + pair);
      if (!lineEl) return;
      var fromN = parseInt(pair.split('-')[0], 10);
      if (aktif === -1 || fromN < aktif) {
        lineEl.classList.add('stepper__line--done');
      } else {
        lineEl.classList.remove('stepper__line--done');
      }
    });
  }

  /* ==================================================================
     Isi konten dinamis
  ================================================================== */
  function isiNota(idNama, idEmail, idDept) {
    var n = document.getElementById(idNama);
    var e = document.getElementById(idEmail);
    var d = document.getElementById(idDept);
    if (n) n.textContent = state.nama;
    if (e) e.textContent = state.email;
    if (d) d.textContent = state.departemen;
  }

  function isiInfoPembayaran() {
    var pay = (window.CONFIG && window.CONFIG.PAYMENT) || {};
    setTextContent('pay-bank',    pay.bank   || '—');
    setTextContent('pay-nomor',   pay.number || '—');
    setTextContent('pay-holder',  pay.holder || '—');
    setTextContent('pay-nominal', pay.amount || '—');
  }

  function isiRingkasan() {
    setTextContent('sum-nama',  state.nama);
    setTextContent('sum-email', state.email);
    setTextContent('sum-dept',  state.departemen);

    var badge = document.getElementById('sum-hadir-badge');
    if (badge) {
      badge.textContent = state.hadir ? 'Hadir' : 'Tidak Hadir';
      badge.className = 'nota-emas__badge ' + (state.hadir ? 'nota-emas__badge--hadir' : 'nota-emas__badge--tidak');
    }

    var buktiWrap = document.getElementById('sum-bukti-wrap');
    var sumBuktiImg = document.getElementById('sum-bukti-img');
    if (state.hadir && state.buktiBase64) {
      if (sumBuktiImg) sumBuktiImg.src = 'data:image/jpeg;base64,' + state.buktiBase64;
      if (buktiWrap)  { buktiWrap.hidden = false; buktiWrap.removeAttribute('hidden'); }
    } else {
      if (buktiWrap) buktiWrap.hidden = true;
    }

    // Reset state kirim
    setProgressMsg('');
    sembunyikanError();
  }

  /* ==================================================================
     Kirim ke Apps Script
  ================================================================== */
  function kirimRsvp() {
    if (state.kirimSedangBerjalan) return;

    // Generate requestId baru untuk setiap percobaan
    state.requestId = generateRequestId();

    setKirimLoading(true);
    setProgressMsg(state.hadir ? 'Mengunggah bukti...' : 'Mengirim...');
    sembunyikanError();

    // Field honeypot
    var hp = document.getElementById('hp');
    var hpVal = hp ? hp.value : '';

    var payload = {
      nama:        state.nama,
      email:       state.email,
      departemen:  state.departemen,
      hadir:       state.hadir ? 'ya' : 'tidak',
      hp:          hpVal,
      t:           state.formOpenedAt,
      requestId:   state.requestId
    };

    if (state.hadir && state.buktiBase64) {
      setProgressMsg('Mengirim data...');
      payload.bukti = state.buktiBase64;
    }

    api('rsvp', payload).then(function (res) {
      setKirimLoading(false);
      setProgressMsg('');

      if (res && res.ok) {
        tampilSukses(res);
      } else {
        var pesanError = petakanError(res && res.error);
        tampilError_kirim(pesanError);
      }
    }).catch(function (err) {
      setKirimLoading(false);
      setProgressMsg('');
      tampilError_kirim('Terjadi kesalahan tak terduga. Silakan coba lagi.');
    });
  }

  /* ==================================================================
     Halaman Sukses
  ================================================================== */
  function tampilSukses(res) {
    pindahStep(4, 'sukses');

    var pesanEl    = document.getElementById('sukses-pesan');
    var emailNote  = document.getElementById('sukses-email-note');

    if (state.hadir) {
      var pesan = 'RSVP-mu berhasil tercatat! Kami tidak sabar untuk bertemu denganmu di malam yang penuh kenangan ini. Pantau emailmu untuk tiket masuk.';
      if (pesanEl) pesanEl.textContent = pesan;

      if (emailNote) {
        if (res.emailSent === false) {
          emailNote.textContent = 'Email konfirmasi mungkin tertunda. Panitia akan membantu mengirim ulang jika diperlukan.';
          emailNote.hidden = false;
          emailNote.removeAttribute('hidden');
        } else {
          emailNote.hidden = true;
        }
      }
    } else {
      var pesanTidak = 'Terima kasih sudah mengisi konfirmasi. Kami menerima kabarmu dan berharap dapat bertemu di lain kesempatan.';
      if (pesanEl) pesanEl.textContent = pesanTidak;
      // Tidak hadir: tidak ada email dikirim, jadi tidak tampilkan note email
      if (emailNote) emailNote.hidden = true;
    }
  }

  /* ==================================================================
     Error handling
  ================================================================== */
  var PETA_ERROR = {
    'RSVP_CLOSED':    'Maaf, pendaftaran RSVP sudah ditutup.',
    'QUOTA_FULL':     'Maaf, kuota kehadiran sudah penuh.',
    'DUPLICATE':      'Email ini sudah terdaftar sebelumnya.',
    'INVALID_DEPT':   'Departemen yang dipilih tidak valid.',
    'MISSING_FIELD':  'Ada data yang belum lengkap. Periksa kembali formulirmu.',
    'INVALID_EMAIL':  'Format email tidak valid.',
    'NAMA_TOO_SHORT': 'Nama terlalu pendek, minimal 2 karakter.',
    'NAMA_TOO_LONG':  'Nama terlalu panjang, maksimal 60 karakter.',
    'MISSING_BUKTI':  'Foto bukti transfer wajib diunggah.',
    'RATE_LIMIT':     'Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.',
    'BOT_SUSPECTED':  'Pengiriman terdeteksi tidak wajar. Muat ulang halaman dan coba lagi.',
    'SERVER_ERROR':   'Terjadi masalah di server. Coba beberapa saat lagi.'
  };

  function petakanError(kodeError) {
    if (!kodeError) return 'Terjadi kesalahan. Silakan coba lagi.';
    return PETA_ERROR[kodeError] ||
           'Gagal mengirim: ' + kodeError + '. Silakan coba lagi atau hubungi panitia.';
  }

  function tampilError_kirim(pesan) {
    var box = document.getElementById('error-box');
    var msg = document.getElementById('error-msg');
    if (msg) msg.textContent = pesan;
    if (box) { box.hidden = false; box.removeAttribute('hidden'); }
  }

  function sembunyikanError() {
    var box = document.getElementById('error-box');
    if (box) box.hidden = true;
  }

  /* ==================================================================
     UI Helpers
  ================================================================== */
  function setKirimLoading(aktif) {
    state.kirimSedangBerjalan = aktif;
    var btnKirim = document.getElementById('btn-kirim');
    var btnBack  = document.getElementById('back-4');
    var btnRetry = document.getElementById('btn-retry');
    var label    = document.getElementById('kirim-label');

    if (btnKirim) {
      if (aktif) {
        btnKirim.classList.add('btn--loading');
        btnKirim.setAttribute('disabled', 'disabled');
        if (label) label.textContent = 'Mengirim...';
      } else {
        btnKirim.classList.remove('btn--loading');
        btnKirim.removeAttribute('disabled');
        if (label) label.textContent = 'Kirim Konfirmasi';
      }
    }

    if (btnBack)  btnBack.disabled  = aktif;
    if (btnRetry) btnRetry.disabled = aktif;
  }

  function setProgressMsg(msg) {
    var el = document.getElementById('progress-msg');
    if (el) el.textContent = msg;
  }

  function tampilError(id, pesan) {
    var el = document.getElementById(id);
    if (el) el.textContent = pesan;
  }

  function setInvalid(el, invalid) {
    if (!el) return;
    if (invalid) el.classList.add('invalid');
    else         el.classList.remove('invalid');
  }

  function setAriaPressed(el, ditekan) {
    if (!el) return;
    el.setAttribute('aria-pressed', ditekan ? 'true' : 'false');
  }

  function setTextContent(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  /* ==================================================================
     UUID sederhana untuk requestId
  ================================================================== */
  function generateRequestId() {
    // Gunakan crypto.randomUUID jika tersedia, fallback manual
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    // Fallback: timestamp + random
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

})();
