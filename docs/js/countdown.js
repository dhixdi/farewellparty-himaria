/* ==========================================================
   countdown.js — Hitung mundur ke waktu acara (WIB / Asia/Jakarta)
   serta status batas pendaftaran RSVP (Fase T5)
   ========================================================== */
(function () {
  'use strict';

  var HARI_ID  = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  var BULAN_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var WIB_OFFSET_MS = 7 * 3600000;

  var timerId = null;
  var aktif   = false;
  var prev    = { h: '', j: '', m: '', d: '' };
  var statusTeksSebelumnya = '';
  var batasTeksSebelumnya  = '';

  /* ── Urai ISO string dengan asumsi WIB (+07:00) bila tanpa offset ─ */
  function parseWIBMs(isoStr) {
    if (!isoStr || typeof isoStr !== 'string') return NaN;
    var s = isoStr.trim();
    if (!s) return NaN;
    var hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(s);
    return Date.parse(hasTz ? s : s + '+07:00');
  }

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function formatBatasWIB(ms) {
    var wib = new Date(ms + WIB_OFFSET_MS);
    return (
      HARI_ID[wib.getUTCDay()] + ', ' +
      wib.getUTCDate() + ' ' +
      BULAN_ID[wib.getUTCMonth()] + ' ' +
      wib.getUTCFullYear() + ', pukul ' +
      pad2(wib.getUTCHours()) + '.' +
      pad2(wib.getUTCMinutes()) + ' WIB'
    );
  }

  function setUnit(el, key, nilai) {
    if (el && prev[key] !== nilai) {
      prev[key] = nilai;
      el.textContent = nilai;
    }
  }

  function hentikanTimer() {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  }

  /* ── Hitung & render countdown serta status deadline ────── */
  function perbarui() {
    var cfg = window.CONFIG || {};
    var ev  = cfg.EVENT || {};

    var elGrid    = document.getElementById('countdown-grid');
    var elStatus  = document.getElementById('countdown-status');
    var elHari    = document.getElementById('cd-hari');
    var elJam     = document.getElementById('cd-jam');
    var elMenit   = document.getElementById('cd-menit');
    var elDetik   = document.getElementById('cd-detik');
    var elBatas   = document.getElementById('rsvp-batas-info');
    var elBtnRsvp = document.getElementById('btn-isi-rsvp');
    var elTutup   = document.getElementById('rsvp-ditutup');

    if (!elGrid && !elBtnRsvp) return false;

    var now        = Date.now();
    var startMs    = parseWIBMs(ev.startISO);
    var endMs      = parseWIBMs(ev.endISO);
    var deadlineMs = parseWIBMs(cfg.RSVP_DEADLINE);

    // 1. Tampilan countdown
    var acaraSelesai = false;
    if (!isNaN(startMs) && now < startMs) {
      var sisaDetik = Math.max(0, Math.floor((startMs - now) / 1000));
      var hari  = Math.floor(sisaDetik / 86400);
      var jam   = Math.floor((sisaDetik % 86400) / 3600);
      var menit = Math.floor((sisaDetik % 3600) / 60);
      var detik = sisaDetik % 60;

      if (elGrid) elGrid.hidden = false;
      if (elStatus) elStatus.hidden = true;
      statusTeksSebelumnya = '';

      setUnit(elHari,  'h', pad2(hari));
      setUnit(elJam,   'j', pad2(jam));
      setUnit(elMenit, 'm', pad2(menit));
      setUnit(elDetik, 'd', pad2(detik));
    } else if (!isNaN(startMs)) {
      var teksStatus;
      if (!isNaN(endMs) && now >= endMs) {
        teksStatus = 'Terima kasih sudah hadir';
        acaraSelesai = true;
      } else {
        teksStatus = 'Malam terakhir kita sedang berlangsung';
      }

      if (elGrid) elGrid.hidden = true;
      if (elStatus) {
        elStatus.hidden = false;
        if (statusTeksSebelumnya !== teksStatus) {
          statusTeksSebelumnya = teksStatus;
          elStatus.textContent = teksStatus;
        }
      }
    }

    // 2. Status batas daftar (RSVP_DEADLINE)
    var perluPantauDeadline = false;
    if (!isNaN(deadlineMs)) {
      if (elBatas) {
        elBatas.hidden = false;
        var teksBatas = 'Batas pendaftaran: ' + formatBatasWIB(deadlineMs);
        if (batasTeksSebelumnya !== teksBatas) {
          batasTeksSebelumnya = teksBatas;
          elBatas.textContent = teksBatas;
        }
      }
      var sudahTutup = now >= deadlineMs;
      if (elBtnRsvp) elBtnRsvp.hidden = sudahTutup;
      if (elTutup)   elTutup.hidden   = !sudahTutup;
      perluPantauDeadline = !sudahTutup;
    } else {
      if (elBatas) elBatas.hidden = true;
      if (elBtnRsvp) elBtnRsvp.hidden = false;
      if (elTutup) elTutup.hidden = true;
    }

    return (!isNaN(startMs) && !acaraSelesai) || perluPantauDeadline;
  }

  function jadwalkanBerikutnya() {
    hentikanTimer();
    if (!aktif || document.hidden) return;
    var lanjut = perbarui();
    if (!lanjut) return;

    var jedaMs = 1000 - (Date.now() % 1000) + 15;
    timerId = setTimeout(jadwalkanBerikutnya, jedaMs);
  }

  function mulai() {
    aktif = true;
    if (!document.hidden) {
      jadwalkanBerikutnya();
    } else {
      perbarui();
    }
  }

  function hentikan() {
    aktif = false;
    hentikanTimer();
  }

  document.addEventListener('visibilitychange', function () {
    if (!aktif) return;
    if (document.hidden) {
      hentikanTimer();
    } else {
      jadwalkanBerikutnya();
    }
  });

  window.Countdown = {
    mulai: mulai,
    hentikan: hentikan,
    perbarui: perbarui
  };

})();
