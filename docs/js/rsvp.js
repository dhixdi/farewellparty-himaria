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
    activeAttempt: null,  // token percobaan aktif untuk cegah respons terlambat
    formOpenedAt: 0,      // timestamp saat form dibuka (ms)
    kirimSedangBerjalan: false
  };

  var REQUEST_TIMEOUT_MS = 45000;

  /* ==================================================================
     Init
  ================================================================== */
  document.addEventListener('DOMContentLoaded', function () {
    state.formOpenedAt = Date.now();
    sembunyikanError();
    setProgressMsg('');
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
    var form  = document.getElementById('form-data');
    var nama  = document.getElementById('f-nama');
    var email = document.getElementById('f-email');
    var dept  = document.getElementById('f-dept');

    if (nama) {
      nama.addEventListener('input', function () {
        sembunyikanError();
        tampilError('err-nama', '');
        setInvalid(nama, false);
      });
    }

    if (email) {
      email.addEventListener('input', function () {
        sembunyikanError();
        tampilError('err-email', '');
        setInvalid(email, false);
      });
    }

    if (dept) {
      dept.addEventListener('change', function () {
        sembunyikanError();
        tampilError('err-dept', '');
        setInvalid(dept, false);
      });
    }

    if (!form) return;

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      sembunyikanError();
      var valid = validasiStep1();
      if (valid) {
        state.nama        = nama.value.trim();
        state.email       = email.value.trim();
        state.departemen  = dept.value;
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
  var step2Timer = null;

  function initStep2() {
    var btnBack = document.getElementById('back-2');
    var btnHadir = document.getElementById('btn-hadir');
    var btnTidak = document.getElementById('btn-tidak-hadir');

    if (btnBack) btnBack.addEventListener('click', function () { pindahStep(2, 1); });

    if (btnHadir) {
      btnHadir.addEventListener('click', function () {
        sembunyikanError();
        state.hadir = true;
        setAriaPressed(btnHadir, true);
        setAriaPressed(btnTidak, false);
        clearTimeout(step2Timer);
        // Jeda kecil agar user merasakan feedback
        step2Timer = setTimeout(function () { pindahStep(2, 3); }, 180);
      });
    }

    if (btnTidak) {
      btnTidak.addEventListener('click', function () {
        sembunyikanError();
        state.hadir = false;
        setAriaPressed(btnTidak, true);
        setAriaPressed(btnHadir, false);
        clearTimeout(step2Timer);
        // Tidak hadir: lewati step 3, langsung ke step 4
        step2Timer = setTimeout(function () { pindahStep(2, 4); }, 180);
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
        var file = inputFile.files && inputFile.files[0];
        inputFile.value = ''; // izinkan memilih file bernama sama lagi
        if (file) prosesFile(file);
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
  var MAKS_B64_CHARS  = 2400000;         // jaga di bawah batas server 2.62 MB

  function prosesFile(file) {
    sembunyikanError();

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
    sembunyikanError();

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
    // Latar putih untuk PNG transparan agar tetap terbaca saat jadi JPEG
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    var quality = JPEG_QUALITY;
    var dataUrl = canvas.toDataURL('image/jpeg', quality);
    var b64     = dataUrl.split(',')[1] || '';

    while (b64.length > MAKS_B64_CHARS && quality > 0.35) {
      quality = Math.round((quality - 0.15) * 100) / 100;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
      b64     = dataUrl.split(',')[1] || '';
    }

    if (b64.length > 2600000) {
      tampilError('err-bukti', 'Ukuran hasil kompres masih terlalu besar. Pilih foto lain.');
      return;
    }

    state.buktiBase64 = b64; // hanya payload base64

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
    sembunyikanError();
    state.buktiBase64 = null;
    state.buktiNama   = '';

    var previewBox  = document.getElementById('upload-preview');
    var placeholder = document.getElementById('upload-placeholder');
    var previewImg  = document.getElementById('preview-img');
    var inputFile   = document.getElementById('f-bukti');

    if (previewImg) previewImg.src = '';
    if (previewBox) previewBox.hidden = true;
    if (placeholder) { placeholder.hidden = false; placeholder.removeAttribute('hidden'); }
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
  function pindahStep(dari, ke, fokusId) {
    // Kosongkan & sembunyikan pesan/kotak error tiap pindah langkah atau kembali
    state.activeAttempt = null;
    sembunyikanError();
    setProgressMsg('');

    var ke_el     = document.getElementById('step-' + ke);
    var sukses_el = document.getElementById('step-sukses');
    var stepper   = document.getElementById('stepper');

    // Sembunyikan semua step
    var semua = document.querySelectorAll('.rsvp-step');
    semua.forEach(function (s) { s.classList.add('rsvp-step--hidden'); });

    // Tampilkan target
    if (ke === 'sukses') {
      if (sukses_el) sukses_el.classList.remove('rsvp-step--hidden');
      updateStepper(-1); // semua done
      if (stepper) stepper.hidden = true;
    } else {
      if (stepper) { stepper.hidden = false; stepper.removeAttribute('hidden'); }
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

    // Fokus ke field spesifik jika diarahkan dari error validasi
    if (fokusId) {
      setTimeout(function () {
        var targetFokus = document.getElementById(fokusId);
        if (targetFokus && typeof targetFokus.focus === 'function') {
          targetFokus.focus();
        }
      }, 60);
    }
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
    state.requestId     = generateRequestId();
    var attempt         = state.requestId;
    state.activeAttempt = attempt;

    setKirimLoading(true);
    setProgressMsg(state.hadir ? 'Mengunggah bukti dan mengirim...' : 'Mengirim konfirmasi...');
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
      payload.bukti = {
        mime: 'image/jpeg',
        data: state.buktiBase64
      };
    }

    var timeoutId;
    var timeoutPromise = new Promise(function (resolve) {
      timeoutId = setTimeout(function () {
        resolve({ ok: false, error: 'REQUEST_TIMEOUT' });
      }, REQUEST_TIMEOUT_MS);
    });

    Promise.race([api('rsvp', payload), timeoutPromise]).then(function (res) {
      clearTimeout(timeoutId);
      if (state.activeAttempt !== attempt) return;
      state.activeAttempt = null;

      setKirimLoading(false);
      setProgressMsg('');

      if (res && res.ok) {
        tampilSukses(res);
      } else {
        var infoError = petakanError(res && res.error);
        tampilError_kirim(infoError);
      }
    }).catch(function () {
      clearTimeout(timeoutId);
      if (state.activeAttempt !== attempt) return;
      state.activeAttempt = null;

      setKirimLoading(false);
      setProgressMsg('');
      tampilError_kirim(petakanError('NETWORK_ERROR'));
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
      var pesan = 'RSVP-mu berhasil tercatat! Kami tidak sabar untuk bertemu denganmu di malam yang penuh kenangan ini. Pantau emailmu untuk invitation letter dan juga folder spam.';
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

  /**
   * Pemetaan pesan error dari server (Code.gs) & jaringan (api.js):
   * - `retry: true` HANYA untuk kegagalan jaringan atau timeout.
   * - Error validasi server TIDAK memunculkan "Coba Lagi", melainkan
   *   tombol navigasi menuju langkah yang relevan untuk diperbaiki.
   */
  var PETA_ERROR = {
    // Jaringan & timeout -> retry: true
    'NETWORK_ERROR': {
      pesan: 'Gagal terhubung ke server. Periksa koneksi internetmu lalu coba lagi.',
      retry: true,
      navigasi: null
    },
    'REQUEST_TIMEOUT': {
      pesan: 'Permintaan memakan waktu terlalu lama (timeout). Periksa koneksimu lalu coba lagi.',
      retry: true,
      navigasi: null
    },
    'TIMEOUT': {
      pesan: 'Koneksi timeout. Silakan coba lagi.',
      retry: true,
      navigasi: null
    },
    'Server sedang sibuk, silakan coba beberapa saat lagi': {
      pesan: 'Server sedang sibuk dan melewati batas waktu tunggu. Silakan coba lagi.',
      retry: true,
      navigasi: null
    },

    // Validasi nama -> Step 1
    'Nama tidak valid': {
      pesan: 'Nama yang kamu masukkan tidak valid.',
      retry: false,
      navigasi: { langkah: 1, label: 'Perbaiki Nama di Data Diri', fokus: 'f-nama' }
    },
    'Nama harus antara 2 sampai 60 karakter': {
      pesan: 'Nama harus antara 2 sampai 60 karakter.',
      retry: false,
      navigasi: { langkah: 1, label: 'Perbaiki Nama di Data Diri', fokus: 'f-nama' }
    },
    'Nama mengandung karakter yang tidak diizinkan': {
      pesan: 'Nama mengandung karakter yang tidak diizinkan. Gunakan huruf, spasi, titik, apostrof, atau tanda hubung.',
      retry: false,
      navigasi: { langkah: 1, label: 'Perbaiki Nama di Data Diri', fokus: 'f-nama' }
    },
    'NAMA_TOO_SHORT': {
      pesan: 'Nama terlalu pendek, minimal 2 karakter.',
      retry: false,
      navigasi: { langkah: 1, label: 'Perbaiki Nama di Data Diri', fokus: 'f-nama' }
    },
    'NAMA_TOO_LONG': {
      pesan: 'Nama terlalu panjang, maksimal 60 karakter.',
      retry: false,
      navigasi: { langkah: 1, label: 'Perbaiki Nama di Data Diri', fokus: 'f-nama' }
    },

    // Validasi email -> Step 1
    'Email tidak valid': {
      pesan: 'Alamat email tidak valid.',
      retry: false,
      navigasi: { langkah: 1, label: 'Perbaiki Email di Data Diri', fokus: 'f-email' }
    },
    'Format email tidak valid': {
      pesan: 'Format email tidak valid.',
      retry: false,
      navigasi: { langkah: 1, label: 'Perbaiki Email di Data Diri', fokus: 'f-email' }
    },
    'INVALID_EMAIL': {
      pesan: 'Format email tidak valid.',
      retry: false,
      navigasi: { langkah: 1, label: 'Perbaiki Email di Data Diri', fokus: 'f-email' }
    },
    'Email ini sudah terdaftar sebagai peserta hadir': {
      pesan: 'Email ini sudah terdaftar sebagai peserta hadir. Jika bukan kamu atau ada kendala, hubungi panitia.',
      retry: false,
      navigasi: { langkah: 1, label: 'Ubah Email di Data Diri', fokus: 'f-email' }
    },
    'Email ini sudah terdaftar': {
      pesan: 'Email ini sudah terdaftar sebelumnya. Jika ingin mengubah data, gunakan email lain atau hubungi panitia.',
      retry: false,
      navigasi: { langkah: 1, label: 'Ubah Email di Data Diri', fokus: 'f-email' }
    },
    'DUPLICATE': {
      pesan: 'Email ini sudah terdaftar sebelumnya.',
      retry: false,
      navigasi: { langkah: 1, label: 'Ubah Email di Data Diri', fokus: 'f-email' }
    },

    // Validasi departemen -> Step 1
    'Departemen tidak valid': {
      pesan: 'Departemen atau biro yang dipilih tidak valid.',
      retry: false,
      navigasi: { langkah: 1, label: 'Pilih Ulang Departemen', fokus: 'f-dept' }
    },
    'INVALID_DEPT': {
      pesan: 'Departemen yang dipilih tidak valid.',
      retry: false,
      navigasi: { langkah: 1, label: 'Pilih Ulang Departemen', fokus: 'f-dept' }
    },
    'MISSING_FIELD': {
      pesan: 'Ada data yang belum lengkap. Periksa kembali datamu.',
      retry: false,
      navigasi: { langkah: 1, label: 'Perbaiki Data Diri', fokus: 'f-nama' }
    },

    // Validasi kehadiran -> Step 2
    'Pilihan kehadiran tidak valid': {
      pesan: 'Pilihan kehadiran tidak valid.',
      retry: false,
      navigasi: { langkah: 2, label: 'Pilih Ulang Kehadiran', fokus: 'btn-hadir' }
    },

    // Validasi bukti transfer -> Step 3
    'Bukti transfer wajib diunggah': {
      pesan: 'Foto bukti transfer wajib diunggah.',
      retry: false,
      navigasi: { langkah: 3, label: 'Unggah Bukti Transfer', fokus: 'upload-dropzone' }
    },
    'Format file tidak didukung. Gunakan JPG, PNG, atau WebP': {
      pesan: 'Format foto tidak didukung server. Gunakan gambar JPG, PNG, atau WebP.',
      retry: false,
      navigasi: { langkah: 3, label: 'Unggah Ulang Bukti', fokus: 'upload-dropzone' }
    },
    'Ukuran file terlalu besar (maks ~2 MB)': {
      pesan: 'Ukuran foto melebihi batas server (~2 MB). Pilih foto yang lebih kecil.',
      retry: false,
      navigasi: { langkah: 3, label: 'Unggah Ulang Bukti', fokus: 'upload-dropzone' }
    },
    'File tidak sesuai dengan format yang dinyatakan': {
      pesan: 'File gambar rusak atau format tidak sesuai. Silakan unggah ulang foto lain.',
      retry: false,
      navigasi: { langkah: 3, label: 'Unggah Ulang Bukti', fokus: 'upload-dropzone' }
    },
    'MISSING_BUKTI': {
      pesan: 'Foto bukti transfer wajib diunggah.',
      retry: false,
      navigasi: { langkah: 3, label: 'Unggah Bukti Transfer', fokus: 'upload-dropzone' }
    },

    // Penolakan non-langkah / anti-bot / status pendaftaran
    'Maaf, pendaftaran sudah ditutup': {
      pesan: 'Maaf, pendaftaran RSVP sudah ditutup.',
      retry: false,
      navigasi: null
    },
    'RSVP_CLOSED': {
      pesan: 'Maaf, pendaftaran RSVP sudah ditutup.',
      retry: false,
      navigasi: null
    },
    'Maaf, kuota peserta sudah penuh': {
      pesan: 'Maaf, kuota peserta hadir sudah penuh.',
      retry: false,
      navigasi: null
    },
    'QUOTA_FULL': {
      pesan: 'Maaf, kuota kehadiran sudah penuh.',
      retry: false,
      navigasi: null
    },
    'Terlalu banyak percobaan. Silakan tunggu beberapa menit': {
      pesan: 'Terlalu banyak percobaan untuk email ini. Tunggu beberapa menit sebelum mencoba lagi.',
      retry: false,
      navigasi: null
    },
    'RATE_LIMIT': {
      pesan: 'Terlalu banyak percobaan. Tunggu beberapa menit sebelum mencoba lagi.',
      retry: false,
      navigasi: null
    },
    'Formulir dikirim terlalu cepat': {
      pesan: 'Pengisian terlalu cepat. Periksa kembali datamu lalu kirim ulang.',
      retry: false,
      navigasi: { langkah: 1, label: 'Periksa Data Diri', fokus: 'f-nama' }
    },
    'Permintaan tidak valid': {
      pesan: 'Permintaan tidak valid. Muat ulang halaman atau periksa datamu.',
      retry: false,
      navigasi: { langkah: 1, label: 'Periksa Data Diri', fokus: 'f-nama' }
    },
    'BOT_SUSPECTED': {
      pesan: 'Pengiriman terdeteksi tidak wajar. Muat ulang halaman dan coba lagi.',
      retry: false,
      navigasi: null
    }
  };

  function petakanError(kodeError) {
    if (!kodeError || typeof kodeError !== 'string') {
      return PETA_ERROR['NETWORK_ERROR'];
    }

    var teks = kodeError.trim();
    if (!teks) {
      return PETA_ERROR['NETWORK_ERROR'];
    }

    if (PETA_ERROR[teks]) {
      return PETA_ERROR[teks];
    }

    // Error jaringan / timeout dari api.js
    if (teks.indexOf('Gagal terhubung ke server') === 0 || /network|failed to fetch/i.test(teks)) {
      return PETA_ERROR['NETWORK_ERROR'];
    }
    if (/timeout|timed out|kehabisan waktu/i.test(teks)) {
      return PETA_ERROR['REQUEST_TIMEOUT'];
    }

    // Pesan error lain dari server (bukan jaringan/timeout): jangan tampilkan Coba Lagi
    return {
      pesan: teks,
      retry: false,
      navigasi: null
    };
  }

  function tampilError_kirim(errorObj) {
    // errorObj: { pesan, retry, navigasi } — atau string untuk fallback
    var pesan, retry, navigasi;
    if (typeof errorObj === 'string') {
      var mapped = petakanError(errorObj);
      pesan    = mapped.pesan;
      retry    = mapped.retry;
      navigasi = mapped.navigasi;
    } else if (errorObj && typeof errorObj === 'object') {
      pesan    = String(errorObj.pesan || '').trim();
      retry    = errorObj.retry === true;
      navigasi = errorObj.navigasi || null;
    } else {
      pesan = '';
    }

    // Jangan pernah tampilkan kotak error yang kosong
    if (!pesan) {
      sembunyikanError();
      return;
    }

    var box      = document.getElementById('error-box');
    var msg      = document.getElementById('error-msg');
    var btnRetry = document.getElementById('btn-retry');

    // Hapus tombol navigasi lama jika ada
    var oldNav = box && box.querySelector('.btn-nav-error');
    if (oldNav) oldNav.parentNode.removeChild(oldNav);

    if (msg) msg.textContent = pesan;

    // Tombol "Coba Lagi" HANYA muncul untuk kegagalan jaringan atau timeout
    if (btnRetry) {
      if (retry) {
        btnRetry.removeAttribute('hidden');
        btnRetry.hidden = false;
      } else {
        btnRetry.hidden = true;
      }
    }

    // Tombol navigasi ke langkah relevan untuk kesalahan validasi server
    if (navigasi && box) {
      var btnNav = document.createElement('button');
      btnNav.type = 'button';
      btnNav.className = 'btn btn--outline btn--kecil btn-nav-error';
      btnNav.textContent = '\u2190 ' + navigasi.label;
      var targetLangkah = navigasi.langkah;
      var targetFokus   = navigasi.fokus || null;
      btnNav.addEventListener('click', function () {
        sembunyikanError();
        pindahStep(4, targetLangkah, targetFokus);
      });
      box.appendChild(btnNav);
    }

    if (box) {
      box.removeAttribute('hidden');
      box.hidden = false;
    }
  }

  function sembunyikanError() {
    var box      = document.getElementById('error-box');
    var msg      = document.getElementById('error-msg');
    var btnRetry = document.getElementById('btn-retry');

    if (msg) msg.textContent = '';
    if (btnRetry) btnRetry.hidden = true;

    if (!box) return;
    var oldNav = box.querySelector('.btn-nav-error');
    if (oldNav) oldNav.parentNode.removeChild(oldNav);
    box.hidden = true;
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
