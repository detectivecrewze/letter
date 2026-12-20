// Reserved, read-only showcase projects. Customer IDs continue to load from KV.
(function () {
  'use strict';
  const templates = Object.freeze({
    'fya-demo-classic': 'classic',
    'fya-demo-airmail': 'airmail',
    'fya-demo-ribbon': 'ribbon',
    'fya-demo-vintage': 'vintage'
  });
  const message = 'Untuk kamu,\n\nAda banyak cara untuk menunjukkan rasa sayang. Kadang, sebuah surat kecil bisa menjadi tempat bagi kata-kata yang belum sempat terucap.\n\nSemoga saat membacanya, kamu menemukan sedikit kehangatan dan alasan untuk tersenyum. Kamu layak menerima hal-hal baik, termasuk pesan sederhana yang ditulis dengan sepenuh hati.\n\nTerima kasih sudah hadir. Surat ini hanyalah contoh; ceritamu sendiri yang akan membuatnya berarti.';
  window.LetterDemoProjects = Object.freeze({
    get(id) {
      if (!Object.hasOwn(templates, id)) return null;
      return {
        giftId: id, templateType: templates[id], status: 'published', is_active: true,
        to: 'Untukmu', recipientName: 'Untukmu', from: 'Seseorang yang menyayangimu', senderName: 'Seseorang yang menyayangimu',
        title: 'Sepucuk surat untukmu', date: 'Dibuat dengan sepenuh hati',
        salutation: 'Untuk kamu,', letterTo: 'Untuk kamu,', message, letter_body: message, letterContent: message,
        theme: 'blush-cream', ribbonTheme: 'ribbon-crimson', vintageColor: 'parchment',
        photos: [], playlist: [], show_watermark: true, isPremium: true
      };
    }
  });
})();
