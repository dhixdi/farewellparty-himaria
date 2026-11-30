/* ==========================================================
   collage.js — Kolase foto 3D zoom-in saat scroll (T1)
   ========================================================== */
(function () {
  'use strict';

  /* ── Konstanta ──────────────────────────────────────────── */
  const DEPTH_MULT       = 1.8;  // rentang kedalaman foto -100..-700 => -180..-1260 px
  const BERSEGEL_Z       = -1680;
  const TOTAL_KEDALAMAN  = Math.abs(BERSEGEL_Z); // 1680 px (selaras CSS perspective 800px)
  const PERSPECTIVE_PX   = 800;  // selaras .kolase-stage { perspective: 800px }
  const HIDE_BEYOND_Z    = 520;  // sembunyikan saat sudah melewati bidang fokus jauh ke depan
  const FADE_OUT_START   = 140;  // mulai memudar setelah melewati bidang fokus
  const P_CLEAR_AKHIR    = 0.76; // mulai bersihkan foto tepat setelah kolase-10 di pusat (0.75)
  const P_CLEAR_SELESAI  = 0.83; // pada 83% progres, semua foto bersih total
  const P_BERSEGEL_PENUH = 0.85; // amplop bersegel mencapai skala 100% di 85%, lalu terkunci penuh
  const LERP_FAKTOR      = 0.12;
  const BLUR_MAKS        = 7;    // px
  const P_KARTU_HILANG   = 0.12;
  const P_BUKA_TAMPIL    = 0.76; // tombol langsung aktif begitu kolase-10 melewati pusat
  const JARAK_CAP_FOKUS  = 120;  // px dari bidang fokus untuk menampilkan caption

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
    return `<svg viewBox="0 0 300 160" fill="none" stroke="#cfa957" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true" ${attrs || ''}>
      <path d="M20 70c30-30 70-35 105-18 8 4 42 4 50 0 35-17 75-12 105 18-6 40-40 70-90 62-18-4-34-14-40-28-6 14-22 24-40 28-50 8-84-22-90-62z" fill="#5a1426"/>
      <ellipse cx="98" cy="82" rx="30" ry="17" fill="#0e0508"/>
      <ellipse cx="202" cy="82" rx="30" ry="17" fill="#0e0508"/>
      <path d="M150 20v22M120 28l8 18M180 28l-8 18M60 56c14-8 30-10 44-6M240 56c-14-8-30-10-44-6" stroke="#bfc3cc"/>
      <circle cx="150" cy="16" r="4" fill="#cfa957"/>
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
  const scene          = document.getElementById('kolase-scene');
  const wrapper        = document.getElementById('kolase-wrapper');
  const petunjuk       = document.getElementById('petunjuk-scroll');
  const btnLewati      = document.getElementById('btn-lewati');
  const btnBuka        = document.getElementById('btn-buka-undangan');
  const btnBukaReduced = document.getElementById('btn-buka-undangan-reduced');
  const kartuJudul     = document.getElementById('item-kartu-judul');
  const bersegel       = document.getElementById('item-bersegel');

  /* ── State animasi ──────────────────────────────────────── */
  let targetCamZ  = 0;
  let currentCamZ = 0;
  let rafId       = null;
  let sudahScroll = false;
  let items       = []; // { el, zScene, isFoto, isBersegel, isKartu }

  /* ============================================================
     Lewati kolase jika parameter ?buka=1 aktif (dikontrol T2)
     ============================================================ */
  if (new URLSearchParams(window.location.search).get('buka') === '1') {
    return;
  }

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
      img.loading = i < 3 ? 'eager' : 'lazy';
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
        zScene: p.z * DEPTH_MULT,
        xVw: p.x,
        yVh: p.y,
        rot: p.rot || 0,
        isFoto: true,
        isLastCenter: (i === photos.length - 1 && p.x === 0 && p.y === 0),
        hasCaption: !!p.caption,
      });
    });

    // Hiasan (topeng PNG custom melayang di kedalaman jauh)
    HIASAN.forEach(function (h, idx) {
      const el = document.createElement('div');
      el.className = 'kolase-item item-hiasan';
      el.style.width = h.w + 'vw';
      el.style.setProperty('--t-jeda', (-idx * 1.15).toFixed(2) + 's');
      const imgHiasan = document.createElement('img');
      imgHiasan.src = 'img/ornamen/topeng-ornamen.png';
      imgHiasan.alt = '';
      imgHiasan.setAttribute('aria-hidden', 'true');
      imgHiasan.style.cssText = 'width:100%;height:auto;display:block;opacity:0.72;filter:drop-shadow(0 0 6px rgba(207,169,87,0.4))';
      el.appendChild(imgHiasan);
      scene.appendChild(el);
      items.push({ el, zScene: h.z * DEPTH_MULT, xVw: h.x, yVh: h.y, rot: h.rot || 0, isHiasan: true });
    });

    // Undangan bersegel dirender 2D di luar #kolase-scene oleh gerak() agar 100% responsif di HP
  }

  /* ============================================================
     Hitung progres scroll (0..1) & maxScroll
     ============================================================ */
  function hitungScroll() {
    const wrapperH  = wrapper ? wrapper.offsetHeight : window.innerHeight * 6;
    const viewH     = window.innerHeight;
    const maxScroll = Math.max(0, wrapperH - viewH);
    const p         = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
    return { p, maxScroll };
  }

  /* ============================================================
     Loop animasi (rAF + lerp)
     ============================================================ */
  function gerak() {
    let diff = targetCamZ - currentCamZ;
    if (Math.abs(diff) <= 0.3) {
      currentCamZ = targetCamZ;
      diff = 0;
    } else {
      currentCamZ += diff * LERP_FAKTOR;
    }

    // Progres kamera yang sudah ter-lerp (0..1)
    const p = Math.min(1, Math.max(0, -currentCamZ / TOTAL_KEDALAMAN));
    const endClear = p <= P_CLEAR_AKHIR
      ? 1
      : Math.max(0, 1 - (p - P_CLEAR_AKHIR) / (P_CLEAR_SELESAI - P_CLEAR_AKHIR));

    // Update setiap item 3D (kartu judul, foto, hiasan)
    items.forEach(function (item) {
      // Kamera maju ke arah -Z (currentCamZ negatif => effectiveZ naik positif => ZOOM IN)
      const effectiveZ = item.zScene - currentCamZ;
      const maxZ = item.isLastCenter ? 380 : HIDE_BEYOND_Z;

      // Sembunyikan jika sudah melewati kamera atau kolase sudah selesai dibersihkan di akhir
      if (effectiveZ > maxZ || p >= P_CLEAR_SELESAI) {
        item.el.style.opacity = '0';
        item.el.style.visibility = 'hidden';
        return;
      }

      // Posisi 3D
      const xVw = item.xVw || 0;
      const yVh = item.yVh || 0;
      const rot = item.rot || 0;
      item.el.style.transform =
        'translate(-50%, -50%) ' +
        'translate3d(' + xVw + 'vw, ' + yVh + 'vh, ' + effectiveZ.toFixed(2) + 'px) ' +
        'rotateZ(' + rot + 'deg)';

      // Blur hanya untuk item di kejauhan (effectiveZ < 0); item dekat/melewati tetap tajam
      const jarak = Math.abs(effectiveZ);
      const blurPx = (item.isHiasan || effectiveZ >= 0)
        ? 0
        : Math.min(BLUR_MAKS, (jarak / TOTAL_KEDALAMAN) * BLUR_MAKS * 1.9);
      item.el.style.filter = blurPx > 0.3 ? 'blur(' + blurPx.toFixed(2) + 'px)' : '';

      // Opacity: jauh redup, di fokus = 1, lewat fokus memudar halus
      let opac = 1;
      const fadeStart = item.isLastCenter ? 100 : FADE_OUT_START;
      if (effectiveZ > fadeStart) {
        opac = Math.max(0, 1 - (effectiveZ - fadeStart) / (maxZ - fadeStart));
      } else if (effectiveZ < 0) {
        opac = Math.min(1, Math.max(0.15, 1 - jarak / TOTAL_KEDALAMAN));
      }

      // Bersihkan seluruh foto & hiasan sebelum undangan bersegel tampil penuh
      opac *= endClear;

      // Kartu judul: membesar dan memudar setelah P_KARTU_HILANG (12%)
      if (item.isKartu) {
        const fadeKartu = p <= P_KARTU_HILANG
          ? 1
          : Math.max(0, 1 - (p - P_KARTU_HILANG) / 0.12);
        opac = Math.min(opac, fadeKartu);
      }

      if (opac <= 0.005) {
        item.el.style.opacity = '0';
        item.el.style.visibility = 'hidden';
        return;
      }

      item.el.style.visibility = '';
      item.el.style.opacity = opac.toFixed(3);

      // Caption dekat fokus
      if (item.isFoto && item.hasCaption) {
        if (jarak < JARAK_CAP_FOKUS) {
          item.el.classList.add('dekat');
        } else {
          item.el.classList.remove('dekat');
        }
      }
    });

    // Update Undangan Bersegel (2D flat scale agar 100% mudah diketuk di HP)
    const siapBuka = p >= P_BUKA_TAMPIL;
    if (bersegel) {
      const tBersegel = Math.min(1, p / P_BERSEGEL_PENUH);
      const zVirtual  = BERSEGEL_Z * (1 - tBersegel);
      const scale     = PERSPECTIVE_PX / (PERSPECTIVE_PX - zVirtual);
      const blurBsg   = p >= 0.72
        ? 0
        : Math.min(BLUR_MAKS, (Math.abs(zVirtual) / TOTAL_KEDALAMAN) * BLUR_MAKS * 1.5);
      const beamT     = Math.max(0, Math.min(1, 1 + zVirtual / 560));
      const opacBsg   = p >= P_BERSEGEL_PENUH ? 1 : (0.10 + 0.90 * Math.sqrt(beamT));

      bersegel.style.visibility = '';
      bersegel.style.transform  = 'translate(-50%, -50%) scale(' + scale.toFixed(4) + ')';
      bersegel.style.filter     = blurBsg > 0.3 ? 'blur(' + blurBsg.toFixed(2) + 'px)' : '';
      bersegel.style.opacity    = opacBsg.toFixed(3);
      bersegel.classList.toggle('siap-diklik', siapBuka);
      bersegel.classList.toggle('tampil-depan', p >= 0.80);
    }

    // Tombol Buka Undangan & Lewati
    if (btnBuka) {
      btnBuka.classList.toggle('tampil', siapBuka);
      btnBuka.tabIndex = siapBuka ? 0 : -1;
    }
    if (btnLewati) {
      btnLewati.classList.toggle('sembunyi', siapBuka);
    }

    // Hentikan loop saat sudah tepat di target
    if (diff !== 0) {
      rafId = requestAnimationFrame(gerak);
    } else {
      rafId = null;
    }
  }

  function mulaiRaf() {
    if (wrapper && wrapper.hidden) return;
    if (!rafId) {
      rafId = requestAnimationFrame(gerak);
    }
  }

  /* ============================================================
     Event listeners
     ============================================================ */
  window.addEventListener('scroll', function () {
    if (wrapper && wrapper.hidden) return;
    const { p } = hitungScroll();
    targetCamZ = -(p * TOTAL_KEDALAMAN);
    mulaiRaf();

    // Sembunyikan petunjuk scroll setelah scroll pertama
    if (!sudahScroll && window.scrollY > 10) {
      sudahScroll = true;
      if (petunjuk) petunjuk.classList.add('sembunyi');
    }
  }, { passive: true });

  window.addEventListener('resize', function () {
    if (wrapper && wrapper.hidden) return;
    const { p } = hitungScroll();
    targetCamZ = -(p * TOTAL_KEDALAMAN);
    mulaiRaf();
  }, { passive: true });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden || (wrapper && wrapper.hidden)) {
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    } else {
      mulaiRaf();
    }
  });

  // Tombol Lewati → langsung ke ujung bawah wrapper (undangan bersegel fokus)
  if (btnLewati) {
    btnLewati.addEventListener('click', function () {
      const { maxScroll } = hitungScroll();
      const targetTop = Math.max(maxScroll, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo({ top: targetTop, behavior: 'smooth' });
    });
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

    const bersegelReduced = reduced.querySelector('.reduced-bersegel');
    const photos = (window.CONFIG && CONFIG.PHOTOS) ? CONFIG.PHOTOS : [];
    photos.forEach(function (p, i) {
      const wrap = document.createElement('div');
      wrap.className = 'reduced-foto';
      wrap.style.aspectRatio = p.ratio;

      const img = document.createElement('img');
      img.src     = 'img/kolase/' + p.file;
      img.alt     = p.caption || ('Foto ' + String(i + 1).padStart(2, '0'));
      img.loading = 'lazy';
      const nomor = String(i + 1).padStart(2, '0');
      img.onerror = function () {
        wrap.innerHTML = buatPlaceholder('Foto ' + nomor);
      };
      wrap.appendChild(img);
      if (bersegelReduced) {
        reduced.insertBefore(wrap, bersegelReduced);
      } else {
        reduced.appendChild(wrap);
      }
    });
  }

  /* ============================================================
     Init
     ============================================================ */
  function init() {
    buatScene();
    const { p } = hitungScroll();
    targetCamZ = -(p * TOTAL_KEDALAMAN);
    currentCamZ = targetCamZ;
    if (window.scrollY > 10 && petunjuk) {
      sudahScroll = true;
      petunjuk.classList.add('sembunyi');
    }
    gerak();
    tungguSiap();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
