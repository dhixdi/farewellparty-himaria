/* ==========================================================
   invitation.js — Transisi kolase → undangan, menu bawah,
   IntersectionObserver, animasi segel + tirai, ?buka=1 (T2)
   ========================================================== */
(function () {
  'use strict';

  /* ── Konstanta ──────────────────────────────────────────── */
  var JEDA_TIRAI_TUTUP = 480;   // ms: segel pecah + lipatan amplop buka
  var JEDA_TIRAI_BUKA  = 860;   // ms: tirai tertutup penuh → tukar tampilan & buka
  var DURASI_TOTAL     = 1800;  // ms: selesai penuh (±1,8 detik)
  var SECTION_IDS      = ['opening', 'invitation', 'event', 'rsvp', 'maps', 'dresscode', 'thanks'];

  /* ── DOM ──────────────────────────────────────────────── */
  var preloader      = document.getElementById('preloader');
  var kolaseWrapper  = document.getElementById('kolase-wrapper');
  var kolaseReduced  = document.getElementById('kolase-reduced');
  var itemBersegel   = document.getElementById('item-bersegel');
  var shellUndangan  = document.getElementById('shell-undangan');
  var menuBawah      = document.getElementById('menu-bawah');
  var btnBuka        = document.getElementById('btn-buka-undangan');
  var btnBukaReduced = document.getElementById('btn-buka-undangan-reduced');
  var btnLewati      = document.getElementById('btn-lewati');
  var tirai          = document.getElementById('tirai-transisi');
  var musikPetunjuk  = document.getElementById('musik-petunjuk');

  /* ── State ──────────────────────────────────────────────── */
  var tabs           = [];
  var sections       = [];
  var sudahInitMenu      = false;
  var sudahMuatAcaraPeta = false;
  var sedangMembuka      = false;
  var tabSaatIni         = '';

  function isReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /* ── Gulir instan tanpa terpengaruh scroll-behavior: smooth ─ */
  function gulirInstan(y) {
    var targetY = y || 0;
    try {
      window.scrollTo({ top: targetY, behavior: 'instant' });
    } catch (e) {
      var htmlStyle = document.documentElement.style;
      htmlStyle.scrollBehavior = 'auto';
      window.scrollTo(0, targetY);
      htmlStyle.scrollBehavior = '';
    }
    document.documentElement.scrollTop = targetY;
    document.body.scrollTop = targetY;
  }

  /* ── Menu bawah: inisialisasi ────────────────────────────── */
  function inisialisasiMenu() {
    if (sudahInitMenu) return;
    sudahInitMenu = true;

    SECTION_IDS.forEach(function (id) {
      var tab = document.querySelector('.menu-tab[data-section="' + id + '"]');
      var sec = document.getElementById(id);
      if (tab && sec) {
        tabs.push(tab);
        sections.push(sec);
        tab.addEventListener('click', function () {
          setTabAktif(id);
          sec.scrollIntoView({ behavior: isReducedMotion() ? 'auto' : 'smooth', block: 'start' });
        });
      }
    });
  }

  /* ── Set tab aktif ──────────────────────────────────────── */
  function setTabAktif(id) {
    if (id === tabSaatIni) return;
    tabSaatIni = id;
    tabs.forEach(function (tab) {
      var aktif = tab.getAttribute('data-section') === id;
      tab.classList.toggle('tab-aktif', aktif);
      if (aktif) {
        tab.setAttribute('aria-current', 'location');
      } else {
        tab.removeAttribute('aria-current');
      }
    });
  }

  /* ── Tentukan tab aktif dari posisi viewport saat ini ───── */
  function perbaruiTabAktif() {
    if (!sections.length) return;
    var tengahY = window.innerHeight * 0.45;
    var aktifId = sections[0].id;

    for (var i = 0; i < sections.length; i++) {
      var rect = sections[i].getBoundingClientRect();
      if (rect.top <= tengahY && rect.bottom > tengahY) {
        aktifId = sections[i].id;
        break;
      }
    }

    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
      aktifId = sections[sections.length - 1].id;
    }

    setTabAktif(aktifId);
  }

  /* ── IntersectionObserver + fallback scroll: tab aktif ─── */
  function mulaiObserver() {
    if (sections.length === 0) return;

    if ('IntersectionObserver' in window) {
      var observer = new IntersectionObserver(function () {
        perbaruiTabAktif();
      }, {
        root: null,
        threshold: [0, 0.25, 0.5]
      });

      sections.forEach(function (sec) {
        observer.observe(sec);
      });
    }

    window.addEventListener('scroll', function () {
      if (shellUndangan && shellUndangan.hidden) return;
      perbaruiTabAktif();
    }, { passive: true });
  }

  /* ── Reveal observer (animasi masuk elemen .reveal) ─────── */
  function mulaiRevealObserver() {
    var reveals = document.querySelectorAll('.reveal');
    if (!reveals.length) return;

    if (isReducedMotion() || !('IntersectionObserver' in window)) {
      reveals.forEach(function (el) { el.classList.add('terlihat'); });
      return;
    }

    var ro = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add('terlihat');
          ro.unobserve(e.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });

    reveals.forEach(function (el) {
      var rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight && rect.bottom > 0) {
        el.classList.add('terlihat');
      } else {
        ro.observe(el);
      }
    });
  }

  /* ── Isi teks section Opening & Invitation dari CONFIG ──── */
  function muatKontenPembuka() {
    var cfg = window.CONFIG;
    if (!cfg) return;

    var elJudul = document.getElementById('opening-judul');
    var elSub   = document.getElementById('opening-sub');
    var elMeta  = document.getElementById('opening-meta');

    if (cfg.SITE_NAME) {
      var bagian = cfg.SITE_NAME.split(':');
      if (elJudul && bagian[0]) elJudul.textContent = bagian[0].trim();
      if (elSub && bagian[1])   elSub.textContent   = bagian.slice(1).join(':').trim();
    }

    if (elMeta && cfg.EVENT) {
      elMeta.textContent = '';
      if (cfg.EVENT.name) {
        var b1 = document.createElement('span');
        b1.className = 'opening-meta-baris';
        b1.textContent = cfg.EVENT.name;
        elMeta.appendChild(b1);
      }
      if (cfg.EVENT.cabinet) {
        var b2 = document.createElement('span');
        b2.className = 'opening-meta-baris';
        b2.textContent = cfg.EVENT.cabinet;
        elMeta.appendChild(b2);
      }
    }

    var inv = cfg.INVITATION;
    if (inv) {
      var elInvJudul = document.getElementById('invitation-judul');
      var elInvSurat = document.getElementById('invitation-surat');
      if (elInvJudul && inv.heading) {
        elInvJudul.textContent = inv.heading;
      }
      if (elInvSurat && Array.isArray(inv.paragraphs) && inv.paragraphs.length) {
        elInvSurat.textContent = '';
        inv.paragraphs.forEach(function (teks, idx) {
          var p = document.createElement('p');
          var isAkhir = idx === inv.paragraphs.length - 1;
          p.className = isAkhir ? 'invitation-penutup t3-stagger' : 't3-stagger';
          p.style.setProperty('--jeda', (340 + idx * 100) + 'ms');
          p.textContent = teks;
          elInvSurat.appendChild(p);
        });
      }
    }
  }

  function setTeks(id, teks) {
    var el = document.getElementById(id);
    if (el) el.textContent = teks || '';
  }

  var HARI_ID  = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  var BULAN_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

  /* ── Format & urai waktu ISO ke zona Asia/Jakarta (WIB) ─── */
  function keWIB(isoString) {
    var ms = Date.parse(isoString);
    return isNaN(ms) ? null : new Date(ms + 7 * 3600000);
  }

  function formatWIBBasic(isoString) {
    var wib = keWIB(isoString);
    if (!wib) return '';
    var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    return (
      String(wib.getUTCFullYear()) +
      p2(wib.getUTCMonth() + 1) +
      p2(wib.getUTCDate()) +
      'T' +
      p2(wib.getUTCHours()) +
      p2(wib.getUTCMinutes()) +
      p2(wib.getUTCSeconds())
    );
  }

  /* ── Isi teks section Event & Maps dari CONFIG (T4) ─────── */
  function muatKontenAcaraPeta() {
    if (sudahMuatAcaraPeta) return;
    var cfg = window.CONFIG;
    if (!cfg || !cfg.EVENT) return;
    sudahMuatAcaraPeta = true;

    var ev = cfg.EVENT;
    var siteName = cfg.SITE_NAME || '';

    // Section Event — tata letak ringkas sesuai referensi
    setTeks('event-nama', ev.name);

    var wibMulai = keWIB(ev.startISO);
    if (wibMulai) {
      setTeks('event-hari', HARI_ID[wibMulai.getUTCDay()]);
      setTeks('event-tanggal-angka', String(wibMulai.getUTCDate()));
      setTeks('event-bulan', BULAN_ID[wibMulai.getUTCMonth()]);
      setTeks('event-tahun', String(wibMulai.getUTCFullYear()));
    }

    setTeks('event-waktu', ev.gateOpenText ? 'Open Gate ' + ev.gateOpenText + ' s.d. Selesai' : '');
    setTeks('event-tempat', ev.venue);
    setTeks('event-alamat', ev.address);
    setTeks('event-tema', ev.theme);

    // Tautan Google Calendar
    var btnCalGoogle = document.getElementById('btn-cal-google');
    if (btnCalGoogle) {
      var startBasic = formatWIBBasic(ev.startISO) || '20261219T173000';
      var endBasic   = formatWIBBasic(ev.endISO)   || '20261219T220000';
      var calTitle   = (ev.name || 'Farewell Party HIMARIA 2026') + (siteName ? ' - ' + siteName : '');
      var calLoc     = [ev.venue, ev.address].filter(Boolean).join(', ');
      var calDetails = 'Tema: ' + (ev.theme || 'Masquerade') + '\nOpen gate: ' + (ev.gateOpenText || '17.30 WIB');

      btnCalGoogle.href =
        'https://calendar.google.com/calendar/render?action=TEMPLATE' +
        '&text=' + encodeURIComponent(calTitle) +
        '&dates=' + startBasic + '/' + endBasic +
        '&ctz=Asia/Jakarta' +
        '&location=' + encodeURIComponent(calLoc) +
        '&details=' + encodeURIComponent(calDetails);
    }

    // Section Maps — venue, embed lazy-load, & tombol arah
    setTeks('maps-venue', ev.venue);
    setTeks('maps-address', ev.address);

    var lat = isFinite(Number(ev.lat)) ? Number(ev.lat) : -7.780007;
    var lng = isFinite(Number(ev.lng)) ? Number(ev.lng) : 110.37645;
    var koor = lat + ',' + lng;

    var elIframe = document.getElementById('maps-iframe');
    if (elIframe) {
      elIframe.title = 'Peta lokasi ' + (ev.venue || 'acara');
      elIframe.src = 'https://www.google.com/maps?q=' + koor + '&z=16&output=embed';
    }

    var btnGoogleMaps = document.getElementById('btn-maps-google');
    if (btnGoogleMaps) {
      btnGoogleMaps.href = 'https://www.google.com/maps/dir/?api=1&destination=' + koor;
    }

    var btnAppleMaps = document.getElementById('btn-maps-apple');
    if (btnAppleMaps) {
      btnAppleMaps.href = 'https://maps.apple.com/?daddr=' + koor;
    }
  }

  /* ── Tampilkan shell undangan ────────────────────────────── */
  function tampilkanShell(pakaiHash) {
    muatKontenPembuka();
    muatKontenAcaraPeta();
    if (window.Countdown) Countdown.mulai();
    if (preloader) preloader.hidden = true;
    if (kolaseWrapper) kolaseWrapper.hidden = true;
    if (kolaseReduced) kolaseReduced.hidden = true;
    if (btnLewati) btnLewati.hidden = true;

    if (shellUndangan) shellUndangan.hidden = false;
    if (menuBawah) menuBawah.classList.add('aktif');

    document.documentElement.classList.add('mode-undangan');
    document.body.classList.add('halaman-undangan');

    inisialisasiMenu();

    // Tentukan posisi awal (#hash jika ?buka=1, atau paling atas #opening)
    var hashId = pakaiHash && window.location.hash ? window.location.hash.slice(1) : '';
    var targetSec = hashId && SECTION_IDS.indexOf(hashId) !== -1
      ? document.getElementById(hashId)
      : null;

    if (targetSec) {
      gulirInstan(targetSec.offsetTop);
      setTabAktif(hashId);
    } else {
      gulirInstan(0);
      setTabAktif('opening');
    }

    mulaiObserver();
    mulaiRevealObserver();

    if (window.Musik && !Musik.isGagal()) {
      Musik.tampilkanKontrol();
      Musik.updateIkon();
    }
  }

  /* ── Animasi segel pecah + amplop + tirai beludru (±1,8 dtk) */
  function animasiBukaUndangan() {
    if (sedangMembuka) return;
    sedangMembuka = true;

    // 1. Mulai audio dalam konteks klik pengguna (wajib di Safari/Chrome)
    if (window.Musik) Musik.mulai();

    // Reduced-motion: lewati animasi, langsung buka
    if (isReducedMotion() || !tirai) {
      tampilkanShell(false);
      return;
    }

    // 2. Segel pecah & lipatan amplop terbuka
    if (btnLewati) btnLewati.hidden = true;
    if (btnBuka) {
      btnBuka.disabled = true;
      btnBuka.classList.add('segel-animasi');
    }
    if (itemBersegel) itemBersegel.classList.add('sedang-buka');

    // 3. Tutup tirai beludru di atas kolase agar transisi bebas kilatan
    setTimeout(function () {
      tirai.hidden = false;
      void tirai.offsetWidth; // pastikan transisi opacity berjalan
      tirai.classList.add('tutup');
    }, JEDA_TIRAI_TUTUP);

    // 4. Tukar ke shell di balik tirai, lalu belah tirai membuka undangan
    setTimeout(function () {
      tampilkanShell(false);
      requestAnimationFrame(function () {
        tirai.classList.add('terbuka');
      });
    }, JEDA_TIRAI_BUKA);

    // 5. Sembunyikan elemen tirai setelah selesai terbuka
    setTimeout(function () {
      tirai.hidden = true;
    }, DURASI_TOTAL);
  }

  /* ── Event: klik Buka Undangan (3D & reduced-motion) ────── */
  if (btnBuka) {
    btnBuka.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      animasiBukaUndangan();
    }, { once: true });
  }

  if (btnBukaReduced) {
    btnBukaReduced.addEventListener('click', function (e) {
      e.preventDefault();
      if (window.Musik) Musik.mulai();
      tampilkanShell(false);
    }, { once: true });
  }

  /* ── Ketuk gelembung petunjuk musik → langsung putar musik ─ */
  if (musikPetunjuk) {
    musikPetunjuk.addEventListener('click', function () {
      if (window.Musik) Musik.togglePlay();
    });
  }

  /* ── Dukungan ?buka=1 (mis. kembali dari RSVP) ──────────── */
  function cekBukaParameter() {
    var params = new URLSearchParams(window.location.search);
    if (params.get('buka') !== '1') return false;

    if (window.Musik) Musik.siapkanTanpaPutar();
    tampilkanShell(true);

    if (window.Musik && !Musik.isGagal()) {
      Musik.tampilkanKontrol();
      Musik.tampilkanPetunjuk();
      Musik.updateIkon();
      // Pudar lembut setelah beberapa detik jika dibiarkan
      setTimeout(function () {
        if (window.Musik) Musik.sembunyikanPetunjuk();
      }, 9000);
    }

    return true;
  }

  /* ── Init ──────────────────────────────────────────────── */
  function init() {
    cekBukaParameter();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
