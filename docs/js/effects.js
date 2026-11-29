/* ==========================================================
   effects.js — Debu emas halus melayang (T7 / 4.3)
   - Canvas 2D ringan tanpa shadowBlur atau alokasi per-frame
   - Jumlah partikel dibatasi + DPR dibatasi maks 1.5
   - Berhenti otomatis pada prefers-reduced-motion atau tab tersembunyi
   - Menurunkan/mematikan efek otomatis bila FPS turun di perangkat lambat
   ========================================================== */
(function () {
  'use strict';

  var canvas = document.getElementById('debu-emas');
  if (!canvas || !canvas.getContext) return;

  var ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  var mqReduced = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

  var WARNA_BUCKET = [
    'rgba(207, 169, 87, 0.22)',
    'rgba(223, 188, 107, 0.36)',
    'rgba(255, 240, 188, 0.48)'
  ];

  var width = 0;
  var height = 0;
  var partikel = [];
  var rafId = null;
  var lastTs = 0;
  var frameLambat = 0;
  var sudahDiturunkan = false;
  var dinonaktifkan = false;

  function isReduced() {
    return !!(mqReduced && mqReduced.matches);
  }

  function buatPartikel(jumlah) {
    partikel = [];
    for (var i = 0; i < jumlah; i++) {
      partikel.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 0.75 + Math.random() * 1.45,
        vy: -(0.16 + Math.random() * 0.32),
        vx: (Math.random() - 0.5) * 0.14,
        phase: Math.random() * Math.PI * 2,
        amp: 0.12 + Math.random() * 0.22,
        freq: 0.0008 + Math.random() * 0.0009,
        bucket: i % WARNA_BUCKET.length
      });
    }
  }

  function targetJumlah() {
    var base = width <= 520 ? 18 : 30;
    return sudahDiturunkan ? Math.max(8, Math.floor(base * 0.5)) : base;
  }

  function aturUkuran() {
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    width = window.innerWidth || 360;
    height = window.innerHeight || 640;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (!partikel.length) {
      buatPartikel(targetJumlah());
    } else {
      for (var i = 0; i < partikel.length; i++) {
        if (partikel[i].x > width) partikel[i].x = Math.random() * width;
        if (partikel[i].y > height) partikel[i].y = Math.random() * height;
      }
    }
  }

  function hentikan() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    lastTs = 0;
  }

  function bersihDanMatikan() {
    hentikan();
    dinonaktifkan = true;
    ctx.clearRect(0, 0, width, height);
    canvas.hidden = true;
  }

  function gambar(ts) {
    rafId = null;
    if (dinonaktifkan || isReduced() || document.hidden) return;

    if (lastTs > 0) {
      var dt = ts - lastTs;
      // Jaga performa HP kelas menengah: jika dt > 42ms (<24fps) beruntun, kurangi lalu hentikan
      if (dt > 42 && dt < 300) {
        frameLambat++;
        if (frameLambat >= 14) {
          frameLambat = 0;
          if (!sudahDiturunkan) {
            sudahDiturunkan = true;
            partikel.length = targetJumlah();
          } else {
            bersihDanMatikan();
            return;
          }
        }
      } else if (dt <= 34 && frameLambat > 0) {
        frameLambat--;
      }
    }

    var skalaDt = lastTs > 0 ? Math.min(2.2, (ts - lastTs) / 16.67) : 1;
    lastTs = ts;

    ctx.clearRect(0, 0, width, height);

    for (var b = 0; b < WARNA_BUCKET.length; b++) {
      ctx.fillStyle = WARNA_BUCKET[b];
      ctx.beginPath();
      for (var i = 0; i < partikel.length; i++) {
        var p = partikel[i];
        if (p.bucket !== b) continue;

        p.y += p.vy * skalaDt;
        p.x += (p.vx + Math.sin(ts * p.freq + p.phase) * p.amp) * skalaDt;

        if (p.y < -6) {
          p.y = height + 6;
          p.x = Math.random() * width;
        }
        if (p.x < -6) p.x = width + 6;
        else if (p.x > width + 6) p.x = -6;

        ctx.moveTo(p.x + p.r, p.y);
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    rafId = requestAnimationFrame(gambar);
  }

  function mulai() {
    if (dinonaktifkan || isReduced() || document.hidden) {
      hentikan();
      return;
    }
    canvas.hidden = false;
    if (!partikel.length) aturUkuran();
    if (rafId === null) {
      lastTs = 0;
      rafId = requestAnimationFrame(gambar);
    }
  }

  var resizeTimer = null;
  window.addEventListener('resize', function () {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(aturUkuran, 160);
  }, { passive: true });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) hentikan();
    else mulai();
  });

  if (mqReduced) {
    var onReducedChange = function () {
      if (isReduced()) {
        hentikan();
        ctx.clearRect(0, 0, width, height);
        canvas.hidden = true;
      } else if (!dinonaktifkan) {
        mulai();
      }
    };
    if (mqReduced.addEventListener) mqReduced.addEventListener('change', onReducedChange);
    else if (mqReduced.addListener) mqReduced.addListener(onReducedChange);
  }

  if (isReduced()) {
    canvas.hidden = true;
  } else {
    aturUkuran();
    mulai();
  }
})();
