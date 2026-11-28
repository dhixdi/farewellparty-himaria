/**
 * api.js — Helper komunikasi dengan Apps Script Web App
 *
 * Semua request memakai POST dengan body JSON.
 * Content-Type otomatis text/plain (fetch tanpa header kustom)
 * agar tidak memicu preflight CORS.
 *
 * Cara pakai:
 *   const result = await api('ping');
 *   // result = { ok: true, msg: "pong", ts: "..." }
 *
 *   const result = await api('rsvp', { nama: '...', email: '...' });
 *   if (!result.ok) alert(result.error);
 */

// eslint-disable-next-line no-unused-vars
async function api(action, payload) {
  var url = (window.CONFIG && window.CONFIG.APPS_SCRIPT_URL) || '';

  if (!url || url === 'ISI_SETELAH_DEPLOY') {
    return { ok: false, error: 'URL Apps Script belum diisi di config.js' };
  }

  var body = JSON.stringify(
    Object.assign({ action: action }, payload || {})
  );

  try {
    var res = await fetch(url, {
      method: 'POST',
      body: body,
      redirect: 'follow'
      // Jangan set Content-Type — default text/plain menghindari preflight CORS
    });

    var text = await res.text();

    try {
      return JSON.parse(text);
    } catch (_) {
      // Respons bukan JSON (halaman error HTML dari Google)
      return {
        ok: false,
        error: 'Respons server tidak valid. Pastikan Web App sudah di-deploy dengan benar.'
      };
    }
  } catch (err) {
    // Network error, timeout, CORS block, dll.
    return {
      ok: false,
      error: 'Gagal terhubung ke server: ' + err.message
    };
  }
}
