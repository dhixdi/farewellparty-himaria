/**
 * config.js — Satu tempat untuk semua teks, detail acara, dan pengaturan.
 * Ganti placeholder (ditandai HURUF BESAR atau "ISI_...") sebelum dipakai.
 */
window.CONFIG = {
  // URL Web App Apps Script (isi setelah deploy, berakhiran /exec)
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbyZFzXOXj7wYs1VmFRf3i5fz0_qh9e6a-RHPE8IafOzSIo1u4d126SxM_hfEmq_8Sha1g/exec",

  SITE_NAME: "Unveiled Memories: One Last Night",

  INVITATION: {
    heading: "Every ending holds a story worth remembering.",
    paragraphs: [
      "Setahun berjalan, banyak tawa, rapat yang tak terhitung, dan malam-malam panjang yang kita lewati bersama.",
      "Kini kabinet Arkapranata sampai di penghujung. Malam ini kita kenakan topeng sekali lagi, lalu melepasnya satu per satu sambil mengenang semua yang pernah terjadi.",
      "Dengan hormat, kami mengundang kamu ke malam terakhir kita."
    ]
  },

  EVENT: {
    name:         "Farewell Party HIMARIA 2026",
    cabinet:      "Kabinet Arkapranata, UGM",
    dateText:     "Sabtu, 19 Desember 2026",
    startISO:     "2026-12-19T17:30:00+07:00",   // target countdown
    endISO:       "2026-12-19T22:00:00+07:00",   // sementara, untuk kalender
    gateOpenText: "17.30 WIB",
    venue:        "Ballroom Sagan Heritage Hotel Yogyakarta",
    address:      "Jalan Kartini 4, Terban, Daerah Istimewa Yogyakarta 55223",
    lat:          -7.780007,
    lng:          110.37645,
    theme:        "Masquerade",
    rundown: [
      { time: "17.30", text: "Open gate dan registrasi (scan QR)" },
      { time: "18.00", text: "Pembukaan dan sambutan" },
      { time: "19.00", text: "Makan malam" },
      { time: "20.00", text: "Penampilan, kenangan, dan penghargaan" },
      { time: "21.30", text: "Unveiling dan foto bersama" }
    ]
  },

  // ISO string, kosongkan jika belum ditentukan
  RSVP_DEADLINE: "",

  // Whitelist departemen / biro
  DEPARTEMEN: ["PI", "KSK", "PSDM", "Sosial", "Akademik", "KOMINFO", "RIAL", "MIKAT", "EKRUS"],

  PAYMENT: {
    bank:   "BANK CONTOH",
    number: "1234567890",
    holder: "NAMA BENDAHARA",
    amount: "Rp 000.000"
  },

  CONTACT: {
    name:      "NAMA PANITIA",
    wa:        "62800000000",
    instagram: "himaria_ugm"
  },

  MUSIC: {
    src:    "audio/bgm.mp3",
    volume: 0.6
  },

  // Foto kolase: x,y = offset dari tengah (vw/vh), z = kedalaman px (negatif = jauh),
  // w = lebar vw, ratio = aspect ratio CSS, rot = derajat rotasi, caption = opsional
  PHOTOS: [
    { file: "kolase-01.jpg", x: -28, y: -20, z: -100, w: 38, ratio: "3/2",  rot: -4,  caption: "" },
    { file: "kolase-02.jpg", x:  22, y: -15, z: -180, w: 32, ratio: "2/3",  rot:  3,  caption: "" },
    { file: "kolase-03.jpg", x: -15, y:  10, z: -260, w: 42, ratio: "4/3",  rot:  2,  caption: "" },
    { file: "kolase-04.jpg", x:  30, y:   5, z: -340, w: 28, ratio: "3/2",  rot: -5,  caption: "" },
    { file: "kolase-05.jpg", x:  -5, y: -25, z: -420, w: 50, ratio: "16/9", rot:  1,  caption: "" },
    { file: "kolase-06.jpg", x:  18, y:  18, z: -480, w: 35, ratio: "3/4",  rot: -3,  caption: "" },
    { file: "kolase-07.jpg", x: -32, y:   0, z: -540, w: 30, ratio: "1/1",  rot:  4,  caption: "" },
    { file: "kolase-08.jpg", x:  10, y: -10, z: -600, w: 45, ratio: "3/2",  rot: -2,  caption: "" },
    { file: "kolase-09.jpg", x: -20, y:  15, z: -660, w: 26, ratio: "2/3",  rot:  5,  caption: "" },
    { file: "kolase-10.jpg", x:   0, y:   0, z: -700, w: 55, ratio: "4/3",  rot:  0,  caption: "" }
  ],

  DRESSCODE: {
    pria:   ["dresscode-pria-01.jpg", "dresscode-pria-02.jpg", "dresscode-pria-03.jpg"],
    wanita: ["dresscode-wanita-01.jpg", "dresscode-wanita-02.jpg", "dresscode-wanita-03.jpg"],
    topeng: ["dresscode-topeng-01.jpg", "dresscode-topeng-02.jpg"]
  }
};
