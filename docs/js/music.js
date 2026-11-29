/* ==========================================================
   music.js — Kontrol audio BGM (T2)
   - Fade-in saat pertama kali dimulai (0 → CONFIG.MUSIC.volume)
   - Mute / unmute, play / pause
   - Simpan status di sessionStorage
   - Jeda saat tab tersembunyi, lanjut bila sebelumnya menyala
   - Gagal tenang jika file audio belum ada (sembunyikan kontrol)
   ========================================================== */
(function () {
  'use strict';

  /* ── Konstanta ──────────────────────────────────────────── */
  var FADE_DURASI = 2000; // ms
  var FADE_STEP   = 50;   // ms per langkah
  var SS_MENYALA  = 'musik-menyala';
  var SS_MUTED    = 'musik-muted';

  /* ── State ──────────────────────────────────────────────── */
  var audio         = null;
  var targetVolume  = 0.6;
  var fadeTimer     = null;
  var gagalMuat     = false;
  var sedangMenyala = false;
  var jedaOtomatis  = false;

  /* ── DOM ──────────────────────────────────────────────── */
  var btnMute  = document.getElementById('btn-musik-mute');
  var btnPlay  = document.getElementById('btn-musik-play');
  var kontrol  = document.getElementById('musik-kontrol');
  var petunjuk = document.getElementById('musik-petunjuk');
  var ikonMuteOn, ikonMuteOff, ikonPlay, ikonPause;

  function cariIkon() {
    if (btnMute && !ikonMuteOn) {
      ikonMuteOn  = btnMute.querySelector('.ikon-mute-on');
      ikonMuteOff = btnMute.querySelector('.ikon-mute-off');
    }
    if (btnPlay && !ikonPlay) {
      ikonPlay  = btnPlay.querySelector('.ikon-play');
      ikonPause = btnPlay.querySelector('.ikon-pause');
    }
  }

  /* ── SessionStorage helper ──────────────────────────────── */
  function ssGet(key) {
    try { return sessionStorage.getItem(key); } catch (e) { return null; }
  }
  function ssSet(key, val) {
    try { sessionStorage.setItem(key, val); } catch (e) { /* abai */ }
  }

  /* ── Hentikan timer fade ────────────────────────────────── */
  function hentikanFade() {
    if (fadeTimer) {
      clearInterval(fadeTimer);
      fadeTimer = null;
    }
  }

  /* ── Tandai gagal muat dan sembunyikan kontrol ───────────── */
  function tanganiGagal() {
    gagalMuat = true;
    sedangMenyala = false;
    if (btnPlay) btnPlay.classList.remove('sedang-putar');
    hentikanFade();
    sembunyikanKontrol();
  }

  /* ── Buat elemen audio (tanpa memutar otomatis) ─────────── */
  function buatAudio(preloadMode) {
    if (audio) return audio;
    var cfg = (window.CONFIG && CONFIG.MUSIC) || {};
    var src = cfg.src || '';
    targetVolume = typeof cfg.volume === 'number' ? cfg.volume : 0.6;

    if (!src) {
      tanganiGagal();
      return null;
    }

    audio = document.createElement('audio');
    audio.src     = src;
    audio.loop    = true;
    audio.volume  = 0;
    audio.preload = preloadMode || 'auto';
    audio.muted   = ssGet(SS_MUTED) === '1';

    audio.addEventListener('error', tanganiGagal);
    return audio;
  }

  /* ── Siapkan metadata tanpa memutar (untuk ?buka=1) ─────── */
  function siapkanTanpaPutar() {
    if (gagalMuat) return;
    buatAudio('metadata');
    updateIkon();
  }

  /* ── Fade-in volume 0 → targetVolume ────────────────────── */
  function fadeIn() {
    if (!audio || gagalMuat) return;
    hentikanFade();

    var vol = audio.volume;
    var langkah = (targetVolume - vol) / (FADE_DURASI / FADE_STEP);
    if (langkah <= 0) {
      audio.volume = targetVolume;
      return;
    }

    fadeTimer = setInterval(function () {
      if (!audio || gagalMuat) {
        hentikanFade();
        return;
      }
      vol += langkah;
      if (vol >= targetVolume) {
        audio.volume = targetVolume;
        hentikanFade();
      } else {
        audio.volume = vol;
      }
    }, FADE_STEP);
  }

  /* ── Tangani hasil promise play() ───────────────────────── */
  function tanganiPlayPromise(promise, pakaiFade) {
    if (!promise || !promise.then) {
      if (pakaiFade) fadeIn();
      return;
    }
    promise.then(function () {
      sedangMenyala = true;
      ssSet(SS_MENYALA, '1');
      if (pakaiFade) fadeIn();
      else if (audio) audio.volume = targetVolume;
      updateIkon();
      sembunyikanPetunjuk();
    }).catch(function (err) {
      // File tidak ada / format tidak didukung → sembunyikan kontrol tenang
      if (err && err.name === 'NotSupportedError') {
        tanganiGagal();
        return;
      }
      // Autoplay diblokir browser (NotAllowedError) → tetap tampilkan kontrol terjeda
      sedangMenyala = false;
      ssSet(SS_MENYALA, '0');
      updateIkon();
      tampilkanPetunjuk();
    });
  }

  /* ── Mulai musik (dipanggil saat interaksi pengguna) ──────── */
  function mulai() {
    if (gagalMuat) return false;
    var el = buatAudio('auto');
    if (!el) return false;

    el.muted = ssGet(SS_MUTED) === '1';
    el.volume = 0;

    tampilkanKontrol();
    updateIkon();
    sembunyikanPetunjuk();

    tanganiPlayPromise(el.play(), true);
    return true;
  }

  /* ── Kontrol: mute / unmute ──────────────────────────────── */
  function toggleMute() {
    if (gagalMuat) return;
    if (!audio) {
      var el = buatAudio('metadata');
      if (!el) return;
    }
    audio.muted = !audio.muted;
    if (!audio.muted && !fadeTimer && audio.volume === 0) {
      audio.volume = targetVolume;
    }
    ssSet(SS_MUTED, audio.muted ? '1' : '0');
    updateIkon();
  }

  /* ── Kontrol: play / pause ──────────────────────────────── */
  function togglePlay() {
    if (gagalMuat) return;
    if (!audio) {
      mulai();
      return;
    }
    if (audio.paused) {
      sembunyikanPetunjuk();
      tanganiPlayPromise(audio.play(), audio.volume === 0);
    } else {
      hentikanFade();
      audio.pause();
      sedangMenyala = false;
      jedaOtomatis = false;
      ssSet(SS_MENYALA, '0');
      updateIkon();
    }
  }

  /* ── Update ikon SVG & atribut aksesibilitas ────────────── */
  function updateIkon() {
    cariIkon();
    var isMuted   = audio ? audio.muted : (ssGet(SS_MUTED) === '1');
    var isPlaying = !!(audio && !audio.paused);

    if (btnMute && ikonMuteOn && ikonMuteOff) {
      ikonMuteOn.style.display  = isMuted ? 'none' : '';
      ikonMuteOff.style.display = isMuted ? '' : 'none';
      btnMute.setAttribute('aria-pressed', String(isMuted));
      btnMute.setAttribute('aria-label', isMuted ? 'Nyalakan suara musik' : 'Bisukan musik');
    }
    if (btnPlay) {
      btnPlay.classList.toggle('sedang-putar', isPlaying);
      btnPlay.setAttribute('aria-pressed', String(isPlaying));
      btnPlay.setAttribute('aria-label', isPlaying ? 'Jeda musik' : 'Putar musik');
    }
    if (btnPlay && ikonPlay && ikonPause) {
      ikonPlay.style.display  = isPlaying ? 'none' : '';
      ikonPause.style.display = isPlaying ? '' : 'none';
    }
  }

  /* ── Tampil / sembunyikan kontrol ───────────────────────── */
  function tampilkanKontrol() {
    if (kontrol && !gagalMuat) kontrol.classList.add('aktif');
  }

  function sembunyikanKontrol() {
    if (kontrol) kontrol.classList.remove('aktif');
    sembunyikanPetunjuk();
  }

  /* ── Petunjuk musik (untuk ?buka=1) ─────────────────────── */
  function tampilkanPetunjuk() {
    if (petunjuk && !gagalMuat) petunjuk.classList.add('tampil');
  }

  function sembunyikanPetunjuk() {
    if (petunjuk) petunjuk.classList.remove('tampil');
  }

  /* ── Visibilitychange — jeda saat tab tersembunyi ──────── */
  document.addEventListener('visibilitychange', function () {
    if (!audio || gagalMuat) return;
    if (document.hidden) {
      if (!audio.paused) {
        hentikanFade();
        audio.pause();
        jedaOtomatis = true;
        updateIkon();
      }
    } else if (jedaOtomatis && sedangMenyala) {
      jedaOtomatis = false;
      tanganiPlayPromise(audio.play(), audio.volume < targetVolume);
    }
  });

  /* ── Event listeners tombol ─────────────────────────────── */
  if (btnMute) btnMute.addEventListener('click', toggleMute);
  if (btnPlay) btnPlay.addEventListener('click', togglePlay);

  /* ── Ekspos ke window untuk invitation.js ───────────────── */
  window.Musik = {
    mulai: mulai,
    siapkanTanpaPutar: siapkanTanpaPutar,
    toggleMute: toggleMute,
    togglePlay: togglePlay,
    tampilkanKontrol: tampilkanKontrol,
    tampilkanPetunjuk: tampilkanPetunjuk,
    sembunyikanPetunjuk: sembunyikanPetunjuk,
    updateIkon: updateIkon,
    isGagal: function () { return gagalMuat; }
  };

})();
