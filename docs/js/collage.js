/* ==========================================================
   collage.js — Kolase foto 3D zoom-in saat scroll (T1)
   ========================================================== */
(function () {
  'use strict';

  /* ── Konstanta ──────────────────────────────────────────── */
  const TOTAL_KEDALAMAN = 750; // px; harus >= z terdalam foto (700) + margin
  const LERP_FAKTOR     = 0.08;
  const BLUR_MAKS       = 8;   // px
  const PERSPEKTIF      = 900; // px (harus sama dengan CSS)
  const P_KARTU_HILANG  = 0.12;
  const P_BUKA_TAMPIL   = 0.97;
  const P_DEKAT_FOKUS   = 0.08; // effectiveZ / TOTAL_KEDALAMAN threshold caption

  /* ── Hiasan (topeng SVG statis) ─────────────────────────── */
  const HIASAN = [
    { x: -38, y: -30, z: -150, w: 24, rot:  12 },
    { x:  35, y:  20, z: -250, w: 18, rot: -15 },
    { x: -10, y:  35, z: -350, w: 20, rot:   5 },
    { x:  28, y: -32, z: -450, w: 22, rot:  -8 },
    { x: -30, y:  10, z: -600, w: 16, rot:  18 },
    { x:  15, y:  28, z: -680, w: 19, rot:  -6 },
  ];

  /* ── SVG topeng (inline, dipakai ulang) ─────────────────── */
  function buatSvgTopeng(attrs) {
    return `<svg viewBox="0 0 300 160" fill="none" stroke="#cfa957" stroke-width="2.5" aria-hidden="true" ${attrs || ''}>
      <path d="M20 70c30-30 70-35 105-18 8 4 42 4 50 0 35-17 75-12 105 18-6 40-40 70-80 62-18-4-30-16-35-30-5 14-17 26-35 30-40 8-74-22-80-62z" fill="#5a1426"/>
      <ellipse cx="95" cy="82" rx="30" ry="17" fill="#0e0508"/>
      <ellipse cx="205" cy="82" rx="30" ry="17" fill="#0e0508"/>
      <path d="M150 20v22M120 28l8 18M180 28l-8 18M60 56c14-8 30-10 44-6M240 56c-14-8-30-10-44-6" stroke="#bfc3cc"/>
      <circle cx="150" cy="16" r="4" fill="#cfa957"/>
    </svg>`;
  }

  /* ── SVG segel lilin ────────────────────────────────────── */
  function buatSvgSegel() {
    return `<svg class="segel-lilin" viewBox="0 0 80 80" fill="none" aria-hidden="true">
      <circle cx="40" cy="40" r="34" fill="#5a1426" stroke="#cfa957" stroke-width="1.5"/>
      <circle cx="40" cy="40" r="26" fill="#3b0b17" stroke="rgba(207,169,87,0.4)" stroke-width="1"/>
      <!-- topeng mini -->
      <path d="M18 40c10-10 24-11 35-6 2 1 14 1 17 0 11-5 25-4 35 6-2 13-14 23-27 20-6-1-10-5-11-10-2 5-6 9-11 10-13 3-25-7-27-20z"
            fill="#5a1426" stroke="#cfa957" stroke-width="1.5"
            transform="scale(0.46) translate(14,20)"/>
      <!-- percikan -->
      <line x1="40" y1="4" x2="40" y2="10" stroke="#cfa957" stroke-width="1.5" opacity="0.6"/>
      <line x1="60" y1="10" x2="56" y2="14" stroke="#cfa957" stroke-width="1.5" opacity="0.4"/>
      <line x1="20" y1="10" x2="24" y2="14" stroke="#cfa957" stroke-width="1.5" opacity="0.4"/>
    </svg>`;
  }

  /* ── SVG filigree (ornamen garis emas) ──────────────────── */
  function buatSvgFiligree() {
    return `<svg class="kartu-judul-filigree" viewBox="0 0 200 18" fill="none" aria-hidden="true">
      <line x1="0" y1="9" x2="70" y2="9" stroke="#cfa957" stroke-width="0.8" opacity="0.5"/>
      <circle cx="80"  cy="9" r="2.5" fill="none" stroke="#cfa957" stroke-width="0.8" opacity="0.6"/>
      <circle cx="90"  cy="9" r="4"   fill="none" stroke="#cfa957" stroke-width="0.8" opacity="0.7"/>
      <circle cx="100" cy="9" r="5"   fill="#cfa957" opacity="0.5"/>
      <circle cx="110" cy="9" r="4"   fill="none" stroke="#cfa957" stroke-width="0.8" opacity="0.7"/>
      <circle cx="120" cy="9" r="2.5" fill="none" stroke="#cfa957" stroke-width="0.8" opacity="0.6"/>
      <line x1="130" y1="9" x2="200" y2="9" stroke="#cfa957" stroke-width="0.8" opacity="0.5"/>
    </svg>`;
  }

  /* ── Placeholder foto ───────────────────────────────────── */
  function buatPlaceholder(label) {
    return `<div class="foto-placeholder">
      ${buatSvgTopeng('')}
      <span>${label}</span>
    </div>`;
  }

  /* ── Referensi DOM ──────────────────────────────────────── */
  const preloader      = document.getElementById('preloader');
  const stage          = document.getElementById('kolase-stage');
  const scene          = document.getElementById('kolase-scene');
  const wrapper        = document.getElementById('kolase-wrapper');
  const petunjuk       = document.getElementById('petunjuk-scroll');
  const btnLewati      = document.getElementById('btn-lewati');
  const btnBuka        = document.getElementById('btn-buka-undangan');
  const kartuJudul     = document.getElementById('item-kartu-judul');
  const bersegel       = document.getElementById('item-bersegel');

  /* ── State animasi ──────────────────────────────────────── */
  let targetCamZ  = 0;
  let currentCamZ = 0;
  let rafId       = null;
  let sudahScroll = false;
  let items       = []; // { el, zScene, isFoto, isBersegel, isKartu }

  /* ============================================================
     Reduced-motion: galeri vertikal sederhana
     ============================================================ */
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    buatGaleriReduced();
    sembunyikanPreloader();
    return; // hentikan sisa JS
  }

  /* ============================================================
     Bangun scene 3D
     ============================================================ */
  function buatScene() {
    // Kartu judul (z=0, sudah ada di HTML)
    if (kartuJudul) {
      items.push({ el: kartuJudul, zScene: 0, isKartu: true });
    }

    // Foto dari CONFIG.PHOTOS
    const photos = (window.CONFIG && CONFIG.PHOTOS) ? CONFIG.PHOTOS : [];
    photos.forEach(function (p, i) {
      const el = document.createElement('div');
      el.className = 'kolase-item item-foto';

      // Ukuran
      const lebarVw = p.w;
      el.style.width  = lebarVw + 'vw';

      // Aspect ratio via padding-bottom trick (lebih kompatibel)
      const inner = document.createElement('div');
      inner.style.position = 'relative';
      inner.style.width    = '100%';
      inner.style.aspectRatio = p.ratio;

      const img = document.createElement('img');
      img.src   = 'img/kolase/' + p.file;
      img.alt   = p.caption || ('Foto ' + String(i + 1).padStart(2, '0'));
      img.loading = 'lazy';
      img.decoding = 'async';

      const nomor = String(i + 1).padStart(2, '0');
      img.onerror = function () {
        inner.innerHTML = buatPlaceholder('Foto ' + nomor);
      };

      inner.appendChild(img);

      // Caption (opsional)
      if (p.caption) {
        const cap = document.createElement('div');
        cap.className = 'foto-caption';
        cap.textContent = p.caption;
        inner.appendChild(cap);
      }

      el.appendChild(inner);
      scene.appendChild(el);

      items.push({
        el,
        zScene: p.z,
        xVw: p.x,
        yVh: p.y,
        rot: p.rot || 0,
        isFoto: true,
        hasCaption: !!p.caption,
      });
    });

    // Hiasan
    HIASAN.forEach(function (h) {
      const el = document.createElement('div');
      el.className = 'kolase-item item-hiasan';
      el.style.width = h.w + 'vw';
      el.innerHTML   = buatSvgTopeng('');
      scene.appendChild(el);
      items.push({ el, zScene: h.z, xVw: h.x, yVh: h.y, rot: h.rot || 0, isHiasan: true });
    });

    // Undangan bersegel (sudah ada di HTML)
    if (bersegel) {
      items.push({ el: bersegel, zScene: -750, xVw: 0, yVh: 0, rot: 0, isBersegel: true });
    }
  }

  /* ============================================================
     Loop animasi (rAF + lerp)
     ============================================================ */
  function gerak() {
    const diff = targetCamZ - currentCamZ;
    currentCamZ += diff * LERP_FAKTOR;

    // Hitung progres (0–1)
    const wrapperH = wrapper ? wrapper.offsetHeight : window.innerHeight * 6;
    const viewH    = window.innerHeight;
    const maxScroll = wrapperH - viewH;
    const p = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;

    // Update setiap item
    items.forEach(function (item) {
      const effectiveZ = item.zScene - currentCamZ;

      // Sembunyikan jika sudah melewati kamera (muncul dari belakang)
      if (effectiveZ > 80) {
        item.el.style.visibility = 'hidden';
        return;
      }
      item.el.style.visibility = '';

      // Posisi
      const xVw = item.xVw || 0;
      const yVh = item.yVh || 0;
      const rot  = item.rot  || 0;
      item.el.style.transform =
        'translate(-50%, -50%) ' +
        'translate3d(' + xVw + 'vw, ' + yVh + 'vh, ' + effectiveZ + 'px) ' +
        'rotateZ(' + rot + 'deg)';

      // Blur berdasarkan jarak
      const jarak   = Math.abs(effectiveZ);
      const blurPx  = Math.min(BLUR_MAKS, (jarak / TOTAL_KEDALAMAN) * BLUR_MAKS * 1.6);
      item.el.style.filter = blurPx > 0.3 ? 'blur(' + blurPx.toFixed(2) + 'px)' : '';

      // Opacity: item jauh lebih transparan; item melewati kamera (effectiveZ > 0) makin menghilang
      let opac = 1;
      if (effectiveZ > 0) {
        opac = Math.max(0, 1 - effectiveZ / 80);
      } else {
        opac = Math.min(1, Math.max(0.15, 1 - jarak / TOTAL_KEDALAMAN));
      }
      item.el.style.opacity = opac.toFixed(3);

      // Kartu judul: fade-out saat p > P_KARTU_HILANG
      if (item.isKartu) {
        const fade = Math.max(0, 1 - (p - P_KARTU_HILANG) / 0.08);
        item.el.style.opacity = Math.min(opac, fade).toFixed(3);
      }

      // Caption dekat fokus
      if (item.isFoto && item.hasCaption) {
        const rasioDekat = jarak / TOTAL_KEDALAMAN;
        if (rasioDekat < P_DEKAT_FOKUS) {
          item.el.classList.add('dekat');
        } else {
          item.el.classList.remove('dekat');
        }
      }

      // Bersegel: periksa di luar loop dengan p
    });

    // Tombol Buka Undangan
    if (btnBuka) {
      if (p >= P_BUKA_TAMPIL) {
        btnBuka.classList.add('tampil');
      } else {
        btnBuka.classList.remove('tampil');
      }
    }

    // Hentikan jika hampir diam (hemat baterai)
    if (Math.abs(diff) > 0.5) {
      rafId = requestAnimationFrame(gerak);
    } else {
      rafId = null;
    }
  }

  function mulaiRaf() {
    if (!rafId) {
      rafId = requestAnimationFrame(gerak);
    }
  }

  /* ============================================================
     Event listeners
     ============================================================ */
  window.addEventListener('scroll', function () {
    const wrapperH  = wrapper ? wrapper.offsetHeight : window.innerHeight * 6;
    const viewH     = window.innerHeight;
    const maxScroll = wrapperH - viewH;
    const p         = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;

    targetCamZ = -(p * TOTAL_KEDALAMAN);
    mulaiRaf();

    // Sembunyikan petunjuk scroll setelah scroll pertama
    if (!sudahScroll && window.scrollY > 10) {
      sudahScroll = true;
      if (petunjuk) petunjuk.classList.add('sembunyi');
    }
  }, { passive: true });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    } else {
      mulaiRaf();
    }
  });

  // Tombol Lewati → scroll ke undangan bersegel
  if (btnLewati) {
    btnLewati.addEventListener('click', function () {
      const target = document.getElementById('undangan-bersegel');
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
      } else {
        // Fallback: scroll ke 97% dari halaman
        const wrapperH  = wrapper ? wrapper.offsetHeight : window.innerHeight * 6;
        const viewH     = window.innerHeight;
        window.scrollTo({ top: (wrapperH - viewH) * 0.97, behavior: 'smooth' });
      }
    });
  }

  // Tombol Buka Undangan (stub — T2 yang isi)
  if (btnBuka) {
    btnBuka.addEventListener('click', function () {
      // T2 akan mengganti ini dengan membuka shell undangan
      const url = new URL(window.location.href);
      url.searchParams.set('buka', '1');
      window.location.href = url.href;
    });
  }

  /* ============================================================
     Dukungan ?buka=1 (untuk kompatibilitas T2 mendatang)
     ============================================================ */
  if (new URLSearchParams(window.location.search).get('buka') === '1') {
    // T2 akan mengambil alih di sini; sementara abaikan
  }

  /* ============================================================
     Preloader
     ============================================================ */
  function sembunyikanPreloader() {
    if (preloader) {
      preloader.classList.add('selesai');
      setTimeout(function () { preloader.hidden = true; }, 650);
    }
  }

  function tungguSiap() {
    // Batas waktu 2.5 detik
    const batas = setTimeout(sembunyikanPreloader, 2500);

    // Tunggu font + 3 foto pertama
    const photos   = (window.CONFIG && CONFIG.PHOTOS) ? CONFIG.PHOTOS.slice(0, 3) : [];
    const promises = [document.fonts.ready];

    photos.forEach(function (p) {
      promises.push(new Promise(function (resolve) {
        const img = new Image();
        img.onload  = resolve;
        img.onerror = resolve; // placeholder sudah siap
        img.src = 'img/kolase/' + p.file;
      }));
    });

    Promise.all(promises).then(function () {
      clearTimeout(batas);
      sembunyikanPreloader();
    });
  }

  /* ============================================================
     Galeri fallback untuk prefers-reduced-motion
     ============================================================ */
  function buatGaleriReduced() {
    const reduced = document.getElementById('kolase-reduced');
    if (!reduced) return;

    const photos = (window.CONFIG && CONFIG.PHOTOS) ? CONFIG.PHOTOS : [];
    photos.forEach(function (p, i) {
      const wrap = document.createElement('div');
      wrap.className = 'reduced-foto';

      const img = document.createElement('img');
      img.src     = 'img/kolase/' + p.file;
      img.alt     = p.caption || ('Foto ' + String(i + 1).padStart(2, '0'));
      img.loading = 'lazy';
      const nomor = String(i + 1).padStart(2, '0');
      img.onerror = function () {
        wrap.innerHTML = buatPlaceholder('Foto ' + nomor);
      };
      wrap.appendChild(img);
      reduced.appendChild(wrap);
    });
  }

  /* ============================================================
     Init
     ============================================================ */
  function init() {
    buatScene();
    mulaiRaf();
    tungguSiap();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
