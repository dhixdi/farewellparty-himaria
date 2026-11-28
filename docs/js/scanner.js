/**
 * scanner.js — Logika Scanner Check-in Panitia
 * Fase R5 — Farewell Party HIMARIA 2026
 *
 * Fitur:
 *   - Layar PIN panitia (hanya disimpan di memori & sessionStorage, bukan localStorage/URL)
 *   - Kamera QR via html5-qrcode (jeda selama request, abaikan QR sama ±3 detik)
 *   - Panel hasil berwarna: hijau (VALID), kuning (ALREADY / PAYMENT_PENDING + override), merah (NOT_FOUND / NOT_ATTENDING)
 *   - Penghitung "Hadir X / Y" real-time
 *   - Pencarian manual tamu (nama, email, kode tiket) + check-in manual
 *   - Screen Wake Lock agar layar panitia tetap menyala saat bertugas
 *   - Seluruh output data tamu memakai textContent (tanpa innerHTML)
 */

(function () {
  'use strict';

  var SESSION_PIN_KEY   = 'himaria_scanner_pin';
  var DEBOUNCE_SAME_MS  = 3000;
  var REQUEST_TIMEOUT_MS = 20000;

  var state = {
    pin:               '',
    authenticated:     false,
    qrInstance:        null,
    cameras:           [],
    cameraIndex:       0,
    cameraActive:      false,
    isBusy:            false,
    waitingOverride:   false,
    pendingOverrideId: '',
    pendingSource:     'scan',
    lastScanText:      '',
    lastScanAt:        0,
    lastQuery:         '',
    wakeLock:          null
  };

  /* ==================================================================
     Inisialisasi DOM
  ================================================================== */
  document.addEventListener('DOMContentLoaded', function () {
    bindPinScreen();
    bindScannerScreen();
    checkSavedSessionPin();
    document.addEventListener('visibilitychange', onVisibilityChange);
  });

  function $(id) {
    return document.getElementById(id);
  }

  /* ==================================================================
     Helper Komunikasi API dengan Timeout
  ================================================================== */
  function apiWithTimeout(action, payload, timeoutMs) {
    var ms = timeoutMs || REQUEST_TIMEOUT_MS;
    var timer;
    var timeoutPromise = new Promise(function (resolve) {
      timer = setTimeout(function () {
        resolve({
          ok:     false,
          status: 'TIMEOUT',
          error:  'Koneksi lambat atau terputus. Silakan coba lagi.'
        });
      }, ms);
    });

    return Promise.race([
      window.api(action, payload).then(function (res) {
        clearTimeout(timer);
        return res;
      }),
      timeoutPromise
    ]).catch(function () {
      clearTimeout(timer);
      return {
        ok:     false,
        status: 'ERROR',
        error:  'Gagal menghubungi server. Periksa koneksi internet Anda.'
      };
    });
  }

  /* ==================================================================
     Layar 1 — PIN Panitia
  ================================================================== */
  function bindPinScreen() {
    var form      = $('form-pin');
    var inputPin  = $('input-pin');
    var toggleBtn = $('btn-toggle-pin');

    if (toggleBtn && inputPin) {
      toggleBtn.addEventListener('click', function () {
        var showing = inputPin.type === 'text';
        inputPin.type = showing ? 'password' : 'text';
        toggleBtn.textContent = showing ? 'Tampil' : 'Sembunyi';
        toggleBtn.setAttribute('aria-pressed', showing ? 'false' : 'true');
        toggleBtn.setAttribute('aria-label', showing ? 'Tampilkan PIN' : 'Sembunyikan PIN');
      });
    }

    if (inputPin) {
      inputPin.addEventListener('input', function () {
        setPinError('');
      });
    }

    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var rawPin = inputPin ? inputPin.value.trim() : '';
        if (!rawPin) {
          setPinError('Masukkan PIN panitia terlebih dahulu.');
          if (inputPin) inputPin.focus();
          return;
        }
        verifyAndEnter(rawPin, true);
      });
    }
  }

  function checkSavedSessionPin() {
    var saved = '';
    try {
      saved = sessionStorage.getItem(SESSION_PIN_KEY) || '';
    } catch (_) {
      saved = '';
    }
    if (saved) {
      verifyAndEnter(saved, false);
    }
  }

  function verifyAndEnter(pin, showFeedback) {
    var submitBtn   = $('btn-pin-submit');
    var submitLabel = $('pin-submit-label');

    setPinError('');
    if (submitBtn) submitBtn.disabled = true;
    if (submitLabel) submitLabel.textContent = 'Memeriksa PIN…';

    apiWithTimeout('stats', { pin: pin }).then(function (res) {
      if (submitBtn) submitBtn.disabled = false;
      if (submitLabel) submitLabel.textContent = 'Masuk Scanner';

      if (!res || !res.ok) {
        clearSavedPin();
        if (showFeedback || (res && res.status === 'LOCKED')) {
          setPinError((res && res.error) || 'Gagal memverifikasi PIN.');
        }
        return;
      }

      state.pin           = pin;
      state.authenticated = true;
      try {
        sessionStorage.setItem(SESSION_PIN_KEY, pin);
      } catch (_) {}

      var inputPin = $('input-pin');
      if (inputPin) inputPin.value = '';

      updateStatsDisplay(res);
      enterScannerView();
    });
  }

  function setPinError(msg) {
    var errEl = $('pin-error');
    if (!errEl) return;
    if (!msg) {
      errEl.textContent = '';
      errEl.setAttribute('hidden', '');
    } else {
      errEl.textContent = msg;
      errEl.removeAttribute('hidden');
    }
  }

  function clearSavedPin() {
    state.pin           = '';
    state.authenticated = false;
    try {
      sessionStorage.removeItem(SESSION_PIN_KEY);
    } catch (_) {}
  }

  function logoutToPin(errorMsg) {
    stopCamera();
    releaseWakeLock();
    clearSavedPin();
    resetScannerUi();

    var screenPin = $('screen-pin');
    var screenScn = $('screen-scanner');
    if (screenScn) screenScn.setAttribute('hidden', '');
    if (screenPin) screenPin.removeAttribute('hidden');

    if (errorMsg) {
      setPinError(errorMsg);
    }
    var inputPin = $('input-pin');
    if (inputPin) inputPin.focus();
  }

  /* ==================================================================
     Layar 2 — Scanner & Statistik
  ================================================================== */
  function bindScannerScreen() {
    var btnLogout   = $('btn-logout');
    var btnRefresh  = $('btn-refresh-stats');
    var btnCamTog   = $('btn-cam-toggle');
    var btnCamSw    = $('btn-cam-switch');
    var btnCamRetry = $('btn-cam-retry');
    var btnAllow    = $('btn-override-allow');
    var btnCancel   = $('btn-override-cancel');
    var formSearch  = $('form-search');

    if (btnLogout) {
      btnLogout.addEventListener('click', function () {
        logoutToPin('');
      });
    }

    if (btnRefresh) {
      btnRefresh.addEventListener('click', function () {
        loadStats(true);
      });
    }

    if (btnCamTog) {
      btnCamTog.addEventListener('click', toggleCameraPause);
    }

    if (btnCamSw) {
      btnCamSw.addEventListener('click', switchCamera);
    }

    if (btnCamRetry) {
      btnCamRetry.addEventListener('click', function () {
        startCamera();
      });
    }

    if (btnAllow) {
      btnAllow.addEventListener('click', function () {
        if (!state.pendingOverrideId || state.isBusy) return;
        var targetId = state.pendingOverrideId;
        var source   = state.pendingSource || 'scan';
        submitCheckin(targetId, true, source);
      });
    }

    if (btnCancel) {
      btnCancel.addEventListener('click', function () {
        clearOverrideHold();
        setIdlePanel();
        resumeCameraDecode();
      });
    }

    if (formSearch) {
      formSearch.addEventListener('submit', function (e) {
        e.preventDefault();
        runSearch();
      });
    }
  }

  function enterScannerView() {
    var screenPin = $('screen-pin');
    var screenScn = $('screen-scanner');
    if (screenPin) screenPin.setAttribute('hidden', '');
    if (screenScn) screenScn.removeAttribute('hidden');

    setIdlePanel();
    requestWakeLock();
    startCamera();
  }

  function resetScannerUi() {
    state.isBusy            = false;
    state.waitingOverride   = false;
    state.pendingOverrideId = '';
    state.lastScanText      = '';
    state.lastScanAt        = 0;
    state.lastQuery         = '';

    setScanLoading(false);
    setIdlePanel();

    var inputSearch = $('input-search');
    if (inputSearch) inputSearch.value = '';
    setSearchMsg('');
    clearSearchResults();
  }

  function loadStats(manualTrigger) {
    if (!state.authenticated || !state.pin) return;
    var btnRefresh = $('btn-refresh-stats');
    if (manualTrigger && btnRefresh) btnRefresh.disabled = true;

    apiWithTimeout('stats', { pin: state.pin }).then(function (res) {
      if (manualTrigger && btnRefresh) btnRefresh.disabled = false;

      if (!res) return;
      if (res.status === 'BAD_PIN' || res.status === 'LOCKED') {
        logoutToPin(res.error || 'Sesi PIN tidak valid.');
        return;
      }
      if (res.ok) {
        updateStatsDisplay(res);
      }
    });
  }

  function updateStatsDisplay(res) {
    var elHadir = $('stat-hadir');
    var elTotal = $('stat-total');
    if (elHadir) elHadir.textContent = String(res.sudah_checkin || 0);
    if (elTotal) elTotal.textContent = String(res.total_hadir || 0);
  }

  /* ==================================================================
     Kamera QR (html5-qrcode)
  ================================================================== */
  function startCamera(preferredCameraId) {
    if (typeof window.Html5Qrcode === 'undefined') {
      showCameraPlaceholder(
        'Library kamera gagal dimuat. Periksa koneksi internet atau gunakan Cari Tamu Manual di bawah.'
      );
      setCameraStatus('Kamera tidak tersedia', 'mati');
      return;
    }

    hideCameraPlaceholder();
    setCameraStatus('Memulai kamera…', 'jeda');

    stopCamera().then(function () {
      if (!state.authenticated) return;

      if (!state.qrInstance) {
        state.qrInstance = new window.Html5Qrcode('reader');
      }

      var cameraConfig = preferredCameraId
        ? preferredCameraId
        : { facingMode: 'environment' };

      var scanConfig = {
        fps: 10,
        qrbox: function (viewfinderWidth, viewfinderHeight) {
          var side = Math.floor(Math.min(viewfinderWidth, viewfinderHeight) * 0.72);
          var clamped = Math.max(180, Math.min(260, side));
          return { width: clamped, height: clamped };
        },
        aspectRatio: 1.0
      };

      state.qrInstance
        .start(cameraConfig, scanConfig, onQrDecoded, onQrFrameError)
        .then(function () {
          state.cameraActive = true;
          updateCamToggleLabel();
          setCameraStatus('Kamera aktif — arahkan ke QR', 'aktif');
          discoverCameras(Boolean(preferredCameraId));
        })
        .catch(function (err) {
          state.cameraActive = false;
          updateCamToggleLabel();
          setCameraStatus('Kamera tidak aktif', 'mati');
          showCameraPlaceholder(formatCameraError(err));
        });
    });
  }

  function discoverCameras(hasExplicitId) {
    if (typeof window.Html5Qrcode === 'undefined' || !window.Html5Qrcode.getCameras) return;
    window.Html5Qrcode.getCameras()
      .then(function (devices) {
        if (!Array.isArray(devices) || devices.length === 0) return;
        state.cameras = devices;

        if (!hasExplicitId && devices.length >= 2) {
          var backIdx = devices.findIndex(function (d) {
            return /back|rear|belakang|environment/i.test(d.label || '');
          });
          state.cameraIndex = backIdx >= 0 ? backIdx : devices.length - 1;
        }

        var btnSwitch = $('btn-cam-switch');
        if (btnSwitch) {
          if (devices.length >= 2) {
            btnSwitch.removeAttribute('hidden');
          } else {
            btnSwitch.setAttribute('hidden', '');
          }
        }
      })
      .catch(function () {});
  }

  function switchCamera() {
    if (!state.cameras || state.cameras.length < 2) return;
    state.cameraIndex = (state.cameraIndex + 1) % state.cameras.length;
    var nextCam = state.cameras[state.cameraIndex];
    if (nextCam && nextCam.id) {
      startCamera(nextCam.id);
    }
  }

  function toggleCameraPause() {
    if (!state.qrInstance || !state.cameraActive) {
      startCamera();
      return;
    }

    var qrState = getQrState();
    if (qrState === 2) {
      pauseCameraDecode();
      setCameraStatus('Kamera dijeda', 'jeda');
    } else if (qrState === 3) {
      clearOverrideHold();
      resumeCameraDecode();
      setCameraStatus('Kamera aktif — arahkan ke QR', 'aktif');
    } else {
      startCamera();
    }
    updateCamToggleLabel();
  }

  function getQrState() {
    if (!state.qrInstance || typeof state.qrInstance.getState !== 'function') return 0;
    try {
      return state.qrInstance.getState();
    } catch (_) {
      return 0;
    }
  }

  function pauseCameraDecode() {
    if (!state.qrInstance || !state.cameraActive) return;
    try {
      if (getQrState() === 2) {
        state.qrInstance.pause(false);
        updateCamToggleLabel();
      }
    } catch (_) {}
  }

  function resumeCameraDecode() {
    state.lastScanAt = Date.now();
    if (!state.qrInstance || !state.cameraActive) return;
    try {
      if (getQrState() === 3) {
        state.qrInstance.resume();
        setCameraStatus('Kamera aktif — arahkan ke QR', 'aktif');
        updateCamToggleLabel();
      }
    } catch (_) {}
  }

  function stopCamera() {
    if (!state.qrInstance) {
      state.cameraActive = false;
      updateCamToggleLabel();
      return Promise.resolve();
    }

    var qrState = getQrState();
    if (qrState === 2 || qrState === 3) {
      return state.qrInstance
        .stop()
        .catch(function () {})
        .then(function () {
          state.cameraActive = false;
          updateCamToggleLabel();
        });
    }

    state.cameraActive = false;
    updateCamToggleLabel();
    return Promise.resolve();
  }

  function updateCamToggleLabel() {
    var btn = $('btn-cam-toggle');
    if (!btn) return;
    if (!state.cameraActive) {
      btn.textContent = 'Aktifkan';
      return;
    }
    btn.textContent = getQrState() === 3 ? 'Lanjut' : 'Jeda';
  }

  function setCameraStatus(text, tone) {
    var el  = $('cam-status');
    var dot = $('cam-dot');
    if (el) el.textContent = text;
    if (dot) {
      dot.className = 'cam-dot' + (tone ? ' cam-dot--' + tone : '');
    }
  }

  function showCameraPlaceholder(msg) {
    var box = $('cam-placeholder');
    var txt = $('cam-placeholder-msg');
    if (txt) txt.textContent = msg;
    if (box) box.removeAttribute('hidden');
  }

  function hideCameraPlaceholder() {
    var box = $('cam-placeholder');
    if (box) box.setAttribute('hidden', '');
  }

  function formatCameraError(err) {
    var raw = String((err && (err.message || err.name)) || err || '');
    if (!window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
      return 'Kamera memerlukan koneksi HTTPS. Buka halaman lewat link resmi GitHub Pages.';
    }
    if (/NotAllowed|Permission/i.test(raw)) {
      return 'Izin kamera ditolak. Izinkan akses kamera di pengaturan browser lalu tekan Aktifkan Kamera.';
    }
    if (/NotFound|Requested device not found/i.test(raw)) {
      return 'Kamera tidak ditemukan pada perangkat ini. Gunakan Cari Tamu Manual di bawah.';
    }
    if (/NotReadable|TrackStartError/i.test(raw)) {
      return 'Kamera sedang digunakan aplikasi lain. Tutup aplikasi lain lalu coba lagi.';
    }
    return 'Tidak dapat menyalakan kamera. Coba muat ulang halaman atau gunakan Cari Tamu Manual.';
  }

  function onQrFrameError() {
    // Abaikan noise frame saat belum ada QR di kotak scan
  }

  /* ==================================================================
     Pemindaian QR & Request Check-in
  ================================================================== */
  function onQrDecoded(decodedText) {
    var text = String(decodedText || '').trim();
    if (!text) return;
    if (state.isBusy || state.waitingOverride) return;

    // Abaikan QR yang sama selama ±3 detik
    if (text === state.lastScanText && (Date.now() - state.lastScanAt) < DEBOUNCE_SAME_MS) {
      return;
    }

    state.lastScanText = text;
    state.lastScanAt   = Date.now();

    submitCheckin(text, false, 'scan');
  }

  function submitCheckin(id, force, source) {
    if (!state.authenticated || !state.pin || state.isBusy) return;

    state.isBusy = true;
    pauseCameraDecode();
    setScanLoading(true);
    setOverrideButtonsDisabled(true);

    apiWithTimeout('checkin', {
      id:    id,
      pin:   state.pin,
      force: Boolean(force)
    }).then(function (res) {
      state.isBusy = false;
      setScanLoading(false);
      setOverrideButtonsDisabled(false);

      if (!res || res.status === 'BAD_PIN' || res.status === 'LOCKED') {
        logoutToPin((res && res.error) || 'Sesi PIN berakhir atau dikunci.');
        return;
      }

      handleCheckinResponse(id, res, source);
    });
  }

  function handleCheckinResponse(id, res, source) {
    var status = res.status || (res.ok ? 'VALID' : 'ERROR');

    if (status === 'VALID') {
      clearOverrideHold();
      renderResultPanel({
        tone:   'valid',
        badge:  res.override ? 'CHECK-IN BERHASIL (OVERRIDE)' : 'CHECK-IN BERHASIL',
        nama:   res.nama || 'Tamu Terdaftar',
        meta:   joinMeta([res.departemen, res.waktu_text]),
        detail: res.override
          ? 'Diizinkan masuk oleh panitia meski pembayaran belum Terverifikasi.'
          : 'Silakan persilakan tamu memasuki area acara.',
        showOverride: false
      });
      loadStats(false);
      var resultsList = $('search-results');
      if (state.lastQuery && resultsList && resultsList.children.length > 0) {
        runSearch(true);
      }
      resumeAfterCooldown();
    } else if (status === 'ALREADY') {
      clearOverrideHold();
      renderResultPanel({
        tone:   'warn',
        badge:  'SUDAH CHECK-IN',
        nama:   res.nama || 'Tamu Terdaftar',
        meta:   joinMeta([res.departemen, res.waktu_text ? 'Check-in pertama: ' + res.waktu_text : '']),
        detail: 'QR ini sudah dipindai sebelumnya. Pastikan bukan QR yang digandakan.',
        showOverride: false
      });
      resumeAfterCooldown();
    } else if (status === 'PAYMENT_PENDING') {
      state.waitingOverride   = true;
      state.pendingOverrideId = id;
      state.pendingSource     = source || 'scan';
      setCameraStatus('Dijeda — konfirmasi pembayaran tamu', 'jeda');
      updateCamToggleLabel();
      renderResultPanel({
        tone:   'warn',
        badge:  'PEMBAYARAN BELUM TERVERIFIKASI',
        nama:   res.nama || 'Tamu Terdaftar',
        meta:   joinMeta([
          res.departemen,
          'Status pembayaran: ' + (res.status_pembayaran || 'Menunggu')
        ]),
        detail: 'Check-in belum dicatat. Verifikasi bukti transfer dahulu sebelum mengizinkan masuk.',
        showOverride: true
      });
    } else if (status === 'NOT_ATTENDING') {
      clearOverrideHold();
      renderResultPanel({
        tone:   'bad',
        badge:  'TIDAK HADIR PADA RSVP',
        nama:   res.nama || 'Tamu',
        meta:   res.departemen || '',
        detail: res.error || 'Tamu ini tercatat memilih Tidak Hadir.',
        showOverride: false
      });
      resumeAfterCooldown();
    } else {
      clearOverrideHold();
      renderResultPanel({
        tone:   'bad',
        badge:  status === 'NOT_FOUND' ? 'TIDAK DITEMUKAN' : 'GAGAL CHECK-IN',
        nama:   status === 'NOT_FOUND' ? 'Tiket Tidak Dikenal' : 'Pemeriksaan Gagal',
        meta:   '',
        detail: res.error || 'QR code tidak terdaftar dalam daftar peserta.',
        showOverride: false
      });
      resumeAfterCooldown();
    }

    if (source === 'manual') {
      var panel = $('result-panel');
      if (panel && panel.scrollIntoView) {
        panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  }

  function resumeAfterCooldown() {
    // Perbarui timestamp scan terakhir saat kembali siap agar HP tamu yang masih
    // berada di depan kamera tidak langsung terdeteksi ulang menjadi ALREADY.
    resumeCameraDecode();
  }

  function clearOverrideHold() {
    state.waitingOverride   = false;
    state.pendingOverrideId = '';
  }

  function setOverrideButtonsDisabled(disabled) {
    var allow  = $('btn-override-allow');
    var cancel = $('btn-override-cancel');
    if (allow) allow.disabled = disabled;
    if (cancel) cancel.disabled = disabled;
  }

  function setScanLoading(loading) {
    var overlay = $('scan-loading');
    if (!overlay) return;
    if (loading) {
      overlay.removeAttribute('hidden');
    } else {
      overlay.setAttribute('hidden', '');
    }
  }

  /* ==================================================================
     Panel Hasil (Selalu textContent — Anti XSS)
  ================================================================== */
  function setIdlePanel() {
    renderResultPanel({
      tone:   'idle',
      badge:  'SIAP MEMINDAI',
      nama:   'Arahkan kamera ke QR tamu',
      meta:   'Pastikan kecerahan layar HP tamu cukup terang',
      detail: '',
      showOverride: false
    });
  }

  function renderResultPanel(opts) {
    var panel        = $('result-panel');
    var badgeEl      = $('res-badge');
    var namaEl       = $('res-nama');
    var metaEl       = $('res-meta');
    var detailEl     = $('res-detail');
    var overrideWrap = $('res-override-wrap');

    if (panel) {
      panel.className = 'result-panel result-panel--' + (opts.tone || 'idle');
    }
    if (badgeEl) badgeEl.textContent = opts.badge || '';
    if (namaEl) namaEl.textContent   = opts.nama || '';

    if (metaEl) {
      if (opts.meta) {
        metaEl.textContent = opts.meta;
        metaEl.removeAttribute('hidden');
      } else {
        metaEl.textContent = '';
        metaEl.setAttribute('hidden', '');
      }
    }

    if (detailEl) {
      if (opts.detail) {
        detailEl.textContent = opts.detail;
        detailEl.removeAttribute('hidden');
      } else {
        detailEl.textContent = '';
        detailEl.setAttribute('hidden', '');
      }
    }

    if (overrideWrap) {
      if (opts.showOverride) {
        overrideWrap.removeAttribute('hidden');
      } else {
        overrideWrap.setAttribute('hidden', '');
      }
    }
  }

  function joinMeta(parts) {
    return parts
      .map(function (p) { return String(p || '').trim(); })
      .filter(Boolean)
      .join(' \u00B7 ');
  }

  /* ==================================================================
     Pencarian Manual (Maks 5 hasil, semua node memakai textContent)
  ================================================================== */
  function runSearch(silent) {
    if (!state.authenticated || !state.pin) return;

    var input = $('input-search');
    var btn   = $('btn-search');
    var q     = silent ? state.lastQuery : (input ? input.value.trim() : '');

    if (q.length < 2) {
      if (!silent) {
        setSearchMsg('Ketik minimal 2 karakter nama, email, atau kode tiket.');
        clearSearchResults();
      }
      return;
    }

    state.lastQuery = q;
    if (!silent) {
      setSearchMsg('Mencari tamu…');
      clearSearchResults();
      if (btn) btn.disabled = true;
    }

    apiWithTimeout('search', { q: q, pin: state.pin }).then(function (res) {
      if (!silent && btn) btn.disabled = false;

      if (!res) {
        if (!silent) setSearchMsg('Gagal menghubungi server.');
        return;
      }

      if (res.status === 'BAD_PIN' || res.status === 'LOCKED') {
        logoutToPin(res.error || 'Sesi PIN berakhir atau dikunci.');
        return;
      }

      if (!res.ok) {
        if (!silent) setSearchMsg(res.error || 'Pencarian gagal.');
        return;
      }

      var items = Array.isArray(res.results) ? res.results : [];
      if (items.length === 0) {
        setSearchMsg('Tidak ada tamu yang cocok dengan "' + q + '".');
        clearSearchResults();
        return;
      }

      setSearchMsg(items.length >= 5 ? 'Menampilkan 5 hasil teratas.' : '');
      renderSearchResults(items);
    });
  }

  function setSearchMsg(msg) {
    var el = $('search-msg');
    if (!el) return;
    if (!msg) {
      el.textContent = '';
      el.setAttribute('hidden', '');
    } else {
      el.textContent = msg;
      el.removeAttribute('hidden');
    }
  }

  function clearSearchResults() {
    var list = $('search-results');
    if (!list) return;
    while (list.firstChild) {
      list.removeChild(list.firstChild);
    }
  }

  function renderSearchResults(items) {
    var list = $('search-results');
    if (!list) return;
    clearSearchResults();

    items.forEach(function (guest) {
      var li = document.createElement('li');
      li.className = 'search-item';

      var info = document.createElement('div');
      info.className = 'search-item__info';

      var namaEl = document.createElement('div');
      namaEl.className = 'search-item__nama';
      namaEl.textContent = guest.nama || 'Tanpa Nama';
      info.appendChild(namaEl);

      var subEl = document.createElement('div');
      subEl.className = 'search-item__sub';
      var shortId = guest.id ? String(guest.id).substring(0, 8).toUpperCase() : '';
      subEl.textContent = joinMeta([guest.departemen, shortId ? '#' + shortId : '']);
      info.appendChild(subEl);

      var badges = document.createElement('div');
      badges.className = 'search-item__badges';

      var isHadirRsvp = guest.rsvp === 'Hadir';
      var isPaid      = guest.status_pembayaran === 'Terverifikasi';
      var isCheckedIn = guest.status_kehadiran === 'Hadir';

      badges.appendChild(makeBadge(
        isHadirRsvp ? 'RSVP Hadir' : (guest.rsvp || 'Tidak Hadir'),
        isHadirRsvp ? 'ok' : 'bad'
      ));

      if (isHadirRsvp) {
        badges.appendChild(makeBadge(
          isPaid ? 'Bayar: Terverifikasi' : 'Bayar: ' + (guest.status_pembayaran || 'Menunggu'),
          isPaid ? 'ok' : 'warn'
        ));
        badges.appendChild(makeBadge(
          isCheckedIn
            ? 'Check-in' + (guest.waktu_text ? ' (' + guest.waktu_text + ')' : '')
            : 'Belum Check-in',
          isCheckedIn ? 'ok' : ''
        ));
      }

      info.appendChild(badges);
      li.appendChild(info);

      var aksiWrap = document.createElement('div');
      aksiWrap.className = 'search-item__aksi';

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-manual-ci';

      if (!isHadirRsvp) {
        btn.textContent = 'Tidak Hadir';
        btn.disabled = true;
      } else if (isCheckedIn) {
        btn.textContent = 'Sudah Masuk';
        btn.disabled = true;
      } else {
        btn.textContent = 'Check-in';
        btn.addEventListener('click', function () {
          if (state.isBusy || state.waitingOverride) return;
          submitCheckin(guest.id, false, 'manual');
        });
      }

      aksiWrap.appendChild(btn);
      li.appendChild(aksiWrap);
      list.appendChild(li);
    });
  }

  function makeBadge(label, tone) {
    var span = document.createElement('span');
    span.className = 'badge-mini' + (tone ? ' badge-mini--' + tone : '');
    span.textContent = label;
    return span;
  }

  /* ==================================================================
     Wake Lock (Layar Tetap Menyala)
  ================================================================== */
  function requestWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      navigator.wakeLock.request('screen')
        .then(function (lock) {
          state.wakeLock = lock;
          lock.addEventListener('release', function () {
            state.wakeLock = null;
          });
        })
        .catch(function () {});
    } catch (_) {}
  }

  function releaseWakeLock() {
    if (!state.wakeLock) return;
    try {
      state.wakeLock.release().catch(function () {});
    } catch (_) {}
    state.wakeLock = null;
  }

  function onVisibilityChange() {
    if (document.visibilityState === 'visible' && state.authenticated) {
      requestWakeLock();
    }
  }
})();
