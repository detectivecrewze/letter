/**
 * publisher.js — Publish & VIP flow for Letter Edition Studio
 * Mirrors the Loves Project publisher pattern exactly.
 */
const Publisher = (() => {
  let _isPublishing = false;
  const FULL_DELIVERY_DATES = new Set(['2026-12-31', '2027-01-01']);
  const FULL_DELIVERY_MESSAGE = 'Slot 31 Desember 2026 dan 1 Januari 2027 sudah penuh. Silakan pilih tanggal lain.';

  function init() {
    document.getElementById('submit-btn')?.addEventListener('click', _handlePublishClick);
    document.getElementById('btn-publish-vip')?.addEventListener('click', _handleVipClick);
    document.getElementById('btn-request-anonymous')?.addEventListener('click', _handleAnonymousRequest);
    document.getElementById('form-delivery-request')?.addEventListener('submit', _submitDeliveryRequest);
    document.getElementById('btn-close-delivery-request')?.addEventListener('click', _closeDeliveryRequest);
    document.getElementById('btn-cancel-delivery-request')?.addEventListener('click', _closeDeliveryRequest);
    document.getElementById('delivery-request-backdrop')?.addEventListener('click', _closeDeliveryRequest);
    document.querySelectorAll('input[name="delivery-mode"]').forEach((input) => input.addEventListener('change', _syncDeliveryMode));
    document.querySelectorAll('input[name="delivery-channel"]').forEach((input) => input.addEventListener('change', _syncDeliveryChannel));
    ['delivery-date', 'delivery-time'].forEach((id) => {
      const input = document.getElementById(id);
      input?.addEventListener('input', _syncDeliveryDisplays);
      input?.addEventListener('change', _syncDeliveryDisplays);
      input?.addEventListener('click', (event) => {
        try { event.currentTarget.showPicker?.(); } catch { /* Native tap still works when showPicker is unavailable. */ }
      });
    });
    document.getElementById('delivery-timezone')?.addEventListener('change', _syncDeliveryMinDate);
    document.addEventListener('change', (event) => {
      if (event.target.matches('#letter-studio-language select')) _syncDeliveryDisplays();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !document.getElementById('modal-delivery-request')?.classList.contains('hidden')) _closeDeliveryRequest();
    });

    // Publish modal
    document.getElementById('btn-confirm-name')?.addEventListener('click', _doPublish);
    document.getElementById('btn-cancel-name')?.addEventListener('click', () => _toggleModal('modal-name', false));

    // VIP & Premium Modals
    document.getElementById('btn-confirm-name-vip')?.addEventListener('click', _doVipSubmit);
    document.getElementById('btn-cancel-name-vip')?.addEventListener('click', () => _toggleModal('modal-name-vip', false));
    
    // Premium Upgrade Direct WhatsApp
    document.getElementById('btn-upgrade-premium')?.addEventListener('click', () => {
      const token = Auth.getToken();
      const waMsg = encodeURIComponent(
        `REQUEST UPGRADE PREMIUM — LETTER EDITION (+10K)\n\n` +
        `Letter ID: ${token}\n\n` +
        `Halo admin, saya ingin request upgrade akun Premium untuk membuka fitur Upload Musik dan Password Lock.`
      );
      window.open(`https://wa.me/6281936109076?text=${waMsg}`, '_blank');
    });

    // Success modal
    document.getElementById('btn-copy-link')?.addEventListener('click', _handleCopyLink);
    document.getElementById('btn-close-success')?.addEventListener('click', () => _toggleModal('modal-success', false));
    document.getElementById('btn-close-success-x')?.addEventListener('click', () => _toggleModal('modal-success', false));

    // Bonus claim modal
    const showClaimModal = () => {
      document.getElementById('input-bonus-id').value = '';
      _toggleModal('modal-bonus-claim', true);
    };
    document.getElementById('btn-sidebar-claim-bonus')?.addEventListener('click', showClaimModal);
    document.getElementById('btn-confirm-bonus-claim')?.addEventListener('click', _doClaimBonus);
    document.getElementById('btn-cancel-bonus-claim')?.addEventListener('click', () => _toggleModal('modal-bonus-claim', false));
  }

  function _toggleModal(id, show) {
    document.getElementById(id)?.classList.toggle('hidden', !show);
  }

  // ── Step 1: Validate & show confirm modal ──────────────────
  function _handlePublishClick() {
    if (_isPublishing) return;
    Studio.clearErrors();

    const letterMsg = document.getElementById('input-letter-msg')?.value.trim();
    if (!letterMsg) {
      Studio.showToast('Isi surat tidak boleh kosong');
      return;
    }
    if (Music.isUploading()) {
      Studio.showToast('Tunggu upload musik selesai dulu');
      return;
    }

    _toggleModal('modal-name', true);
  }

  // ── Step 2: Do actual publish ──────────────────────────────
  async function _doPublish() {
    _isPublishing = true;
    _toggleModal('modal-name', false);

    const submitBtn  = document.getElementById('submit-btn');
    const submitText = submitBtn?.querySelector('.submit-text');
    if (submitText) submitText.textContent = 'Mempublish...';
    if (submitBtn)  submitBtn.disabled = true;

    try {
      const token = Auth.getToken();
      const state = Autosave.buildState();
      state.status      = 'published';
      state.publishedAt = new Date().toISOString();

      const res  = await fetch(`${Auth.getWorkerUrl()}/save-config?id=${encodeURIComponent(token)}`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(state),
      });
      const data = await res.json();

      if (data.success) {
        Autosave.cancel();
        // Update local initial config status so that checks work properly
        const config = Auth.getInitialConfig();
        if (config) {
          config.status = 'published';
          config.publishedAt = state.publishedAt;
        }
        // Build URL based on template type
        const templateType = state.templateType || 'classic';
        const pathMap = { airmail: `/airmail/${token}`, ribbon: `/ribbon/${token}`, vintage: `/vintage/${token}` };
        const basePath = pathMap[templateType] || `/${token}`;
        const url = `${location.protocol}//${location.host}${basePath}`;
        _showSuccessModal(url, templateType);
      } else {
        throw new Error(data.error || 'Server error');
      }
    } catch (e) {
      Studio.showToast('Gagal publish: ' + e.message);
    } finally {
      _isPublishing = false;
      if (submitText) submitText.textContent = 'Publikasikan Surat';
      if (submitBtn)  submitBtn.disabled = false;
    }
  }

  function _showSuccessModal(url, templateType) {
    const urlEl   = document.getElementById('modal-gift-url');
    const viewBtn = document.getElementById('btn-view-gift');
    const waBtn   = document.getElementById('btn-share-whatsapp');
    const qrBox   = document.getElementById('qr-code-box');
    const exportContainer = document.getElementById('qr-export-container');

    if (urlEl)   urlEl.textContent = url;
    if (viewBtn) viewBtn.href = url;
    if (waBtn) {
      const msg = encodeURIComponent(`Ada surat untukmu...\n\n${url}`);
      waBtn.href = `https://wa.me/?text=${msg}`;
    }

    const unboxWaBtn = document.getElementById('btn-unbox-whatsapp');
    if (unboxWaBtn) {
      const token = (typeof Auth !== 'undefined' && Auth.getToken) ? Auth.getToken() : '';
      const msg = encodeURIComponent(
        `Halo admin For You, Always! ✨\n\n` +
        `Saya sudah selesai mengedit kado Letter Edition saya (ID: ${token}).\n` +
        `Link Kado: ${url}\n\n` +
        `Mohon kado fisik / hampers Gift Box saya segera dirakit dan dikirimkan yaa. Terima kasih! 🙏`
      );
      unboxWaBtn.href = `https://wa.me/6281381543981?text=${msg}`;
    }

    // ── QR export card design styling based on template ──
    const topAccent = document.getElementById('qr-top-accent');
    const title = document.getElementById('qr-title');
    const subtitle = document.getElementById('qr-subtitle');
    const branding = document.getElementById('qr-branding');

    // Reset qrBox styles to default
    if (qrBox) {
      qrBox.style.borderRadius = '10px';
      qrBox.style.border = '1px solid rgba(0,0,0,0.04)';
      qrBox.style.boxShadow = 'inset 0 1px 3px rgba(0,0,0,0.04)';
      qrBox.style.background = 'white';
      qrBox.style.padding = '10px';
    }

    if (templateType === 'airmail') {
      // Vintage Airmail Design
      if (exportContainer) {
        exportContainer.style.background = 'linear-gradient(160deg, #fdf6e3 0%, #f4ebd8 100%)';
        exportContainer.style.border = 'none';
        exportContainer.style.borderRadius = '8px';
        exportContainer.style.boxShadow = '0 20px 50px -15px rgba(0,0,0,0.15), 0 4px 12px rgba(181,135,86,0.15)';
      }
      if (topAccent) {
        topAccent.style.width = '100%';
        topAccent.style.height = '8px';
        topAccent.style.borderRadius = '0';
        topAccent.style.left = '0';
        topAccent.style.transform = 'none';
        topAccent.style.background = 'transparent';
        topAccent.style.display = 'flex';
        topAccent.style.overflow = 'hidden';
        topAccent.innerHTML = '';
        for (let i = 0; i < 15; i++) {
          const b1 = document.createElement('div');
          b1.style.minWidth = '16px'; b1.style.height = '100%'; b1.style.backgroundColor = '#c0392b'; b1.style.transform = 'skewX(-45deg)'; b1.style.marginLeft = i === 0 ? '-8px' : '0';
          const b2 = document.createElement('div');
          b2.style.minWidth = '16px'; b2.style.height = '100%'; b2.style.backgroundColor = 'transparent'; b2.style.transform = 'skewX(-45deg)';
          const b3 = document.createElement('div');
          b3.style.minWidth = '16px'; b3.style.height = '100%'; b3.style.backgroundColor = '#2c3e80'; b3.style.transform = 'skewX(-45deg)';
          const b4 = document.createElement('div');
          b4.style.minWidth = '16px'; b4.style.height = '100%'; b4.style.backgroundColor = 'transparent'; b4.style.transform = 'skewX(-45deg)';
          topAccent.appendChild(b1); topAccent.appendChild(b2); topAccent.appendChild(b3); topAccent.appendChild(b4);
        }
      }
      if (title) {
        title.textContent = 'AIRMAIL';
        title.style.fontFamily = '"Courier New", Courier, monospace';
        title.style.fontStyle = 'normal';
        title.style.fontWeight = '900';
        title.style.fontSize = '24px';
        title.style.color = '#c0392b';
        title.style.letterSpacing = '0.15em';
      }
      if (subtitle) {
        subtitle.textContent = 'PAR AVION ✦ PRIORITY';
        subtitle.style.color = '#2c3e80';
      }
      if (branding) {
        branding.textContent = 'POSTAGE PAID';
        branding.style.color = '#5a3e28';
        branding.style.fontWeight = 'bold';
      }
    } else if (templateType === 'ribbon') {
      // Ribbon & Seal Design — warm parchment with wax seal accent
      if (exportContainer) {
        exportContainer.style.background = 'linear-gradient(160deg, #eeeadd 0%, #e4ddd0 50%, #ded9cb 100%)';
        exportContainer.style.border = '1px solid rgba(139, 107, 74, 0.15)';
        exportContainer.style.borderRadius = '12px';
        exportContainer.style.boxShadow = '0 20px 50px -15px rgba(80,60,30,0.15), 0 4px 12px rgba(139,107,74,0.1)';
      }
      if (topAccent) {
        topAccent.style.width = '60px';
        topAccent.style.height = '4px';
        topAccent.style.borderRadius = '0 0 4px 4px';
        topAccent.style.left = '50%';
        topAccent.style.transform = 'translateX(-50%)';
        topAccent.style.background = 'linear-gradient(90deg, transparent, #9e3b3b, transparent)';
        topAccent.style.display = 'block';
        topAccent.style.overflow = '';
        topAccent.innerHTML = '';
      }
      if (title) {
        title.textContent = 'Ribbon & Seal';
        title.style.fontFamily = "'Sacramento', cursive";
        title.style.fontStyle = 'normal';
        title.style.fontWeight = 'normal';
        title.style.fontSize = '28px';
        title.style.color = '#5a3e28';
        title.style.letterSpacing = '0';
      }
      if (subtitle) {
        subtitle.textContent = '✦ scan to unseal your letter ✦';
        subtitle.style.color = '#9e3b3b';
      }
      if (branding) {
        branding.textContent = 'sealed with love';
        branding.style.color = '#b0967a';
        branding.style.fontWeight = 'normal';
      }
    } else if (templateType === 'vintage') {
      // Vintage Flowers Design - Cute & Aesthetic
      if (exportContainer) {
        exportContainer.style.background = '#fbf7f4';
        exportContainer.style.border = 'none';
        exportContainer.style.borderRadius = '24px';
        exportContainer.style.boxShadow = '0 15px 35px -5px rgba(160, 130, 120, 0.15), inset 0 0 0 6px #fbf7f4, inset 0 0 0 8px rgba(220, 190, 180, 0.5)';
      }
      if (topAccent) {
        topAccent.style.width = '64px';
        topAccent.style.height = '18px';
        topAccent.style.borderRadius = '4px';
        topAccent.style.left = '50%';
        topAccent.style.top = '-10px';
        topAccent.style.transform = 'translateX(-50%) rotate(-2deg)';
        topAccent.style.background = 'rgba(235, 205, 195, 0.9)'; // pastel pink washi tape
        topAccent.style.boxShadow = '1px 2px 4px rgba(0,0,0,0.06)';
        topAccent.style.display = 'block';
        topAccent.style.overflow = '';
        topAccent.innerHTML = '';
      }
      if (title) {
        title.innerHTML = '✿ <span style="margin: 0 4px;">Letter</span> ✿';
        title.style.fontFamily = "'Playfair Display', serif";
        title.style.fontStyle = 'italic';
        title.style.fontWeight = 'bold';
        title.style.fontSize = '24px';
        title.style.color = '#7d685e';
        title.style.letterSpacing = '1px';
        title.style.marginBottom = '6px';
        title.style.display = 'flex';
        title.style.alignItems = 'center';
        title.style.justifyContent = 'center';
      }
      if (subtitle) {
        subtitle.textContent = 'scan for a lovely letter';
        subtitle.style.color = '#a08f88';
        subtitle.style.fontFamily = "'Quicksand', sans-serif";
        subtitle.style.fontWeight = '600';
        subtitle.style.letterSpacing = '0.15em';
        subtitle.style.textTransform = 'lowercase';
      }
      if (branding) {
        branding.textContent = 'crafted with memories';
        branding.style.color = '#cbb8ae';
        branding.style.fontWeight = 'bold';
        branding.style.letterSpacing = '0.25em';
        branding.style.textTransform = 'lowercase';
      }
      if (qrBox) {
        qrBox.style.borderRadius = '16px';
        qrBox.style.border = '2px dashed rgba(220, 190, 180, 0.8)';
        qrBox.style.boxShadow = '0 8px 20px -8px rgba(180, 150, 140, 0.2)';
        qrBox.style.background = '#ffffff';
        qrBox.style.padding = '12px';
      }
    } else {
      // Classic Letter Design (Restore defaults)
      if (exportContainer) {
        exportContainer.style.background = 'linear-gradient(160deg, #fffaf5 0%, #fff8f0 50%, #f5efe6 100%)';
        exportContainer.style.border = '1px solid rgba(212,174,106,0.2)';
        exportContainer.style.borderRadius = '16px';
        exportContainer.style.boxShadow = '0 20px 50px -15px rgba(0,0,0,0.12), 0 4px 12px rgba(212,174,106,0.08)';
      }
      if (topAccent) {
        topAccent.style.width = '40px';
        topAccent.style.height = '3px';
        topAccent.style.borderRadius = '0 0 4px 4px';
        topAccent.style.left = '50%';
        topAccent.style.transform = 'translateX(-50%)';
        topAccent.style.background = 'linear-gradient(90deg, transparent, #d4a373, transparent)';
        topAccent.style.display = 'block';
        topAccent.innerHTML = '';
      }
      if (title) {
        title.textContent = 'A Letter';
        title.style.fontFamily = 'serif';
        title.style.fontStyle = 'italic';
        title.style.fontWeight = 'normal';
        title.style.fontSize = '22px';
        title.style.color = '#1a1a1a';
        title.style.letterSpacing = '-0.02em';
      }
      if (subtitle) {
        subtitle.textContent = '✦ scan to open your letter ✦';
        subtitle.style.color = '#d4a373';
      }
      if (branding) {
        branding.textContent = 'letter edition';
        branding.style.color = '#c4b49a';
        branding.style.fontWeight = 'normal';
      }
    }
    // Generate QR Code
    if (qrBox && typeof QRCode !== 'undefined') {
      qrBox.innerHTML = '';
      new QRCode(qrBox, {
        text: url,
        width: 148,
        height: 148,
        colorDark: '#1a1a1a',
        colorLight: '#ffffff',
        correctLevel: QRCode.CorrectLevel.M
      });
      
      // Fix for mobile: qrcode.js might use canvas instead of img on some devices.
      const styleTag = document.createElement('style');
      styleTag.textContent = '#qr-code-box img, #qr-code-box canvas { margin: 0 auto !important; display: block; border-radius: 8px; }';
      qrBox.appendChild(styleTag);
    }

    // Bind Download QR Button
    const downloadBtn = document.getElementById('btn-download-qr');
    if (downloadBtn) {
      const newBtn = downloadBtn.cloneNode(true);
      downloadBtn.parentNode.replaceChild(newBtn, downloadBtn);
      newBtn.addEventListener('click', _handleDownloadQR);
    }

    // Toggle sidebar bonus section/history visibility in real-time
    if (typeof Studio !== 'undefined' && Studio.updateSidebarBonusStatus) {
      Studio.updateSidebarBonusStatus();
    }

    _toggleModal('modal-success', true);
  }


  async function _handleDownloadQR() {
    const exportNode = document.getElementById('qr-export-container');
    const btn = document.getElementById('btn-download-qr');

    if (!exportNode || typeof html2canvas === 'undefined') {
      Studio.showToast('Fitur download belum siap. Silakan screenshot manual.');
      return;
    }

    const originalText = btn.innerHTML;
    btn.innerHTML = 'Menyiapkan...';
    btn.style.opacity = '0.7';

    try {
      const canvas = await html2canvas(exportNode, {
        scale: 3,
        useCORS: true,
        backgroundColor: '#fff',
        logging: false
      });

      const imgData = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `Letter_QR_${Math.floor(Date.now() / 1000)}.png`;
      link.href = imgData;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('Error generating QR PNG:', err);
      Studio.showToast('Gagal mendownload barcode.');
    } finally {
      requestAnimationFrame(() => {
        btn.innerHTML = originalText;
        btn.style.opacity = '1';
      });
    }
  }

  function _handleCopyLink() {
    const url = document.getElementById('modal-gift-url')?.textContent;
    if (!url) return;
    navigator.clipboard.writeText(url).then(() => {
      const btn = document.getElementById('btn-copy-link');
      if (btn) {
        const isEn = typeof LetterI18n !== 'undefined' && LetterI18n.get() === 'en';
        const orig = isEn ? 'Copy' : 'Salin';
        btn.textContent = isEn ? 'COPIED ✓' : 'TERSALIN ✓';
        setTimeout(() => btn.textContent = orig, 2000);
      }
    }).catch(() => Studio.showToast((typeof LetterI18n !== 'undefined' && LetterI18n.get() === 'en') ? 'Failed to copy. Try manually.' : 'Gagal salin. Coba manual.'));
  }

  // ── VIP Flow ───────────────────────────────────────────────
  function _handleVipClick() {
    if (Music.isUploading()) {
      Studio.showToast('Tunggu upload musik selesai dulu');
      return;
    }
    document.getElementById('input-request-domain').value = '';
    _toggleModal('modal-name-vip', true);
  }

  async function _doVipSubmit() {
    const domainRaw = document.getElementById('input-request-domain')?.value.trim().toLowerCase();
    if (!domainRaw) { Studio.showToast('Nama domain tidak boleh kosong!'); return; }

    const domain = domainRaw.replace(/[^a-z0-9-]/g, '-').replace(/^-+|-+$/g, '');
    if (domain.length < 3) { Studio.showToast('Nama domain minimal 3 karakter.'); return; }

    const btn = document.getElementById('btn-confirm-name-vip');
    if (btn) { btn.textContent = 'Mengirim...'; btn.disabled = true; }

    try {
      const token   = Auth.getToken();
      const payload = { id: token, ...Autosave.buildState(), requestDomain: domain, requestedAt: new Date().toISOString() };

      const res  = await fetch(`${Auth.getWorkerUrl()}/submit-premium`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(payload),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Gagal mengirim.');

      _toggleModal('modal-name-vip', false);
      _showVipSuccess(token, domain);

    } catch (err) {
      Studio.showToast(err.message || 'Gagal mengirim. Coba lagi.');
    } finally {
      if (btn) { btn.textContent = 'Lanjutkan & Request'; btn.disabled = false; }
    }
  }

  function _showVipSuccess(token, domain) {
    const state = Autosave.buildState();
    const waMsg = encodeURIComponent(
      `REQUEST LINK PERSONAL — LETTER EDITION (+5K)\n\n` +
      `Letter ID: ${token}\n` +
      `Request Domain: ${domain}.vercel.app\n` +
      `Font: ${state.fontFamily}\n` +
      `Size: ${state.fontSize}\n\n` +
      `Halo admin, saya ingin request link personal untuk surat digital saya.`
    );
    const waBtn = document.getElementById('btn-contact-admin-vip');
    if (waBtn) waBtn.href = `https://wa.me/6281936109076?text=${waMsg}`;
    _toggleModal('modal-success-vip', true);
  }

  function _handleAnonymousRequest() {
    if (!Auth.getToken()) {
      Studio.showToast(LetterI18n.t('Letter ID tidak ditemukan. Buka kembali link Studio kamu.'));
      return;
    }
    const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const zoneInput = document.getElementById('delivery-timezone');
    if ([...zoneInput.options].some((option) => option.value === browserZone)) zoneInput.value = browserZone;
    _syncDeliveryMode();
    _syncDeliveryChannel();
    _syncDeliveryMinDate();
    _syncDeliveryDisplays();
    document.body.classList.add('overflow-hidden');
    _toggleModal('modal-delivery-request', true);
  }

  function _closeDeliveryRequest() {
    _toggleModal('modal-delivery-request', false);
    document.body.classList.remove('overflow-hidden');
  }

  function _syncDeliveryMode() {
    const courier = document.querySelector('input[name="delivery-mode"]:checked')?.value === 'courier';
    document.getElementById('delivery-sender-wrap')?.classList.toggle('hidden', !courier);
  }

  function _syncDeliveryChannel() {
    const social = document.querySelector('input[name="delivery-channel"]:checked')?.value !== 'whatsapp';
    document.getElementById('delivery-whatsapp-wrap')?.classList.toggle('hidden', social);
    document.getElementById('delivery-social-wrap')?.classList.toggle('hidden', !social);
  }

  function _syncDeliveryMinDate() {
    const zone = document.getElementById('delivery-timezone')?.value || 'Asia/Jakarta';
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
      timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date()).map(({ type, value }) => [type, value]));
    const input = document.getElementById('delivery-date');
    if (input) input.min = `${parts.year}-${parts.month}-${parts.day}`;
  }

  function _syncDeliveryDisplays() {
    const date = document.getElementById('delivery-date')?.value || '';
    const time = document.getElementById('delivery-time')?.value || '';
    const dateDisplay = document.getElementById('delivery-date-display');
    const timeDisplay = document.getElementById('delivery-time-display');
    const locale = LetterI18n.get() === 'en' ? 'en-US' : 'id-ID';
    if (dateDisplay) {
      const parsed = date ? new Date(`${date}T00:00:00Z`) : null;
      dateDisplay.textContent = parsed && !Number.isNaN(parsed.getTime())
        ? new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(parsed)
        : LetterI18n.t('Pilih tanggal');
      dateDisplay.classList.toggle('is-filled', Boolean(date));
    }
    if (timeDisplay) {
      timeDisplay.textContent = time || LetterI18n.t('Pilih jam');
      timeDisplay.classList.toggle('is-filled', Boolean(time));
    }
    _syncDeliveryAvailability();
  }

  function _syncDeliveryAvailability() {
    const input = document.getElementById('delivery-date');
    const full = FULL_DELIVERY_DATES.has(input?.value);
    input?.setCustomValidity(full ? LetterI18n.t(FULL_DELIVERY_MESSAGE) : '');
    if (full) input?.setAttribute('aria-invalid', 'true');
    else input?.removeAttribute('aria-invalid');
    document.getElementById('delivery-date-availability')?.classList.toggle('text-red-700', full);
    const submit = document.getElementById('btn-submit-delivery-request');
    if (submit) submit.disabled = full;
    return !full;
  }

  function _validSocialProfile(value, channel) {
    if (/^@?[a-zA-Z0-9._]{1,40}$/.test(value)) return true;
    try {
      const url = new URL(value);
      const hosts = channel === 'instagram'
        ? ['instagram.com', 'www.instagram.com']
        : ['tiktok.com', 'www.tiktok.com', 'm.tiktok.com', 'vm.tiktok.com'];
      return url.protocol === 'https:' && hosts.includes(url.hostname.toLowerCase()) && url.pathname !== '/';
    } catch {
      return false;
    }
  }

  function _submitDeliveryRequest(event) {
    event.preventDefault();
    const token = Auth.getToken();
    if (!token) {
      Studio.showToast(LetterI18n.t('Letter ID tidak ditemukan. Buka kembali link Studio kamu.'));
      return;
    }

    const mode = document.querySelector('input[name="delivery-mode"]:checked')?.value;
    const channel = document.querySelector('input[name="delivery-channel"]:checked')?.value;
    const recipientNumber = document.getElementById('delivery-recipient-number')?.value.trim() || '';
    const socialProfile = document.getElementById('delivery-social-profile')?.value.trim() || '';
    const senderName = document.getElementById('delivery-sender-name')?.value.trim() || '';
    const date = document.getElementById('delivery-date')?.value || '';
    const time = document.getElementById('delivery-time')?.value || '';
    const zone = document.getElementById('delivery-timezone')?.value || 'Asia/Jakarta';
    const offsets = { 'Asia/Jakarta': '+07:00', 'Asia/Makassar': '+08:00', 'Asia/Jayapura': '+09:00', 'Asia/Kuala_Lumpur': '+08:00' };
    if (!_syncDeliveryAvailability()) {
      Studio.showToast(LetterI18n.t(FULL_DELIVERY_MESSAGE));
      document.getElementById('delivery-date')?.focus();
      return;
    }
    if (!['anonymous', 'courier'].includes(mode) || !['whatsapp', 'instagram', 'tiktok'].includes(channel) || !offsets[zone]) return;
    if (channel === 'whatsapp' && (!/^\+?[\d\s().-]+$/.test(recipientNumber) || !/^\+?\d{8,15}$/.test(recipientNumber.replace(/[\s().-]/g, '')))) {
      Studio.showToast(LetterI18n.t('Isi nomor WhatsApp penerima dengan kode negara, misalnya +62 atau +60.'));
      document.getElementById('delivery-recipient-number')?.focus();
      return;
    }
    if (channel !== 'whatsapp' && !_validSocialProfile(socialProfile, channel)) {
      Studio.showToast(LetterI18n.t('Isi @username atau link profil Instagram/TikTok yang valid.'));
      document.getElementById('delivery-social-profile')?.focus();
      return;
    }
    if (channel !== 'whatsapp' && !document.getElementById('delivery-social-public')?.checked) {
      Studio.showToast(LetterI18n.t('Pastikan akun penerima tidak private.'));
      document.getElementById('delivery-social-public')?.focus();
      return;
    }
    if (mode === 'courier' && !senderName) {
      Studio.showToast(LetterI18n.t('Isi nama pengirim yang boleh disebut.'));
      document.getElementById('delivery-sender-name')?.focus();
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) {
      Studio.showToast(LetterI18n.t('Pilih tanggal dan jam pengiriman.'));
      return;
    }
    const calendarDate = new Date(`${date}T00:00:00Z`);
    if (Number.isNaN(calendarDate.getTime()) || calendarDate.toISOString().slice(0, 10) !== date) {
      Studio.showToast(LetterI18n.t('Tanggal pengiriman tidak valid.'));
      return;
    }
    const scheduledAt = Date.parse(`${date}T${time}:00${offsets[zone]}`);
    if (!Number.isFinite(scheduledAt) || scheduledAt <= Date.now()) {
      Studio.showToast(LetterI18n.t('Pilih waktu pengiriman yang akan datang.'));
      return;
    }

    const scheduleDate = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
    const zoneLabel = document.getElementById('delivery-timezone').selectedOptions[0].textContent.trim();
    const state = Autosave.buildState();
    const templateType = state.templateType || 'classic';
    const pathMap = { airmail: '/airmail/', ribbon: '/ribbon/', vintage: '/vintage/' };
    const letterPath = `${pathMap[templateType] || '/'}${encodeURIComponent(token)}`;
    const letterUrl = `${location.origin}${letterPath}`;
    const published = Auth.getInitialConfig()?.status === 'published';
    const channelLabel = { whatsapp: 'WhatsApp', instagram: 'Instagram DM', tiktok: 'TikTok DM' }[channel];
    const contact = channel === 'whatsapp' ? recipientNumber : socialProfile;
    const waMsg = encodeURIComponent(
      `REQUEST KIRIM ${mode === 'anonymous' ? 'ANONYMOUS' : 'PERANTARA / KURIR PESAN'} — LETTER EDITION (+10K)\n\n` +
      `Letter ID: ${token}\n` +
      `Link surat: ${letterUrl}\n` +
      `Status surat: ${published ? 'Sudah dipublish' : 'Belum dipublish'}\n` +
      `Kanal pengiriman: ${channelLabel}\n` +
      `Kontak penerima: ${contact}\n` +
      (channel === 'whatsapp' ? '' : `Akun penerima tidak private: Sudah dikonfirmasi customer\n`) +
      `Cara kirim: ${mode === 'anonymous' ? 'Anonymous, jangan sebut nama pengirim' : `Perantara, sebut nama pengirim: ${senderName}`}\n` +
      `Jadwal kirim: ${scheduleDate}, ${time} (${zoneLabel})\n\n` +
      `Halo admin, mohon bantu kirim surat ini sesuai pilihan dan jadwal di atas. Mohon konfirmasi ketersediaan jadwal dan pembayaran tambahan Rp10.000 sebelum dikirim.${mode === 'anonymous' ? '\nSaya akan memastikan isi surat tidak mengungkap identitas saya.' : ''}`
    );
    window.open(`https://wa.me/6281936109076?text=${waMsg}`, '_blank', 'noopener,noreferrer');
    _closeDeliveryRequest();
  }

  async function _doClaimBonus() {
    const bonusIdRaw = document.getElementById('input-bonus-id')?.value.trim().toLowerCase();
    if (!bonusIdRaw) { Studio.showToast('ID surat tidak boleh kosong!'); return; }

    const newId = bonusIdRaw.replace(/[^a-z0-9-]/g, '-').replace(/^-+|-+$/g, '');
    if (newId.length < 3) { Studio.showToast('ID surat minimal 3 karakter.'); return; }

    const btn = document.getElementById('btn-confirm-bonus-claim');
    if (btn) { btn.textContent = 'Membuat...'; btn.disabled = true; }

    try {
      const parentId = Auth.getToken();
      const res = await fetch(`${Auth.getWorkerUrl()}/create-bonus-letter`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ parentId, newId })
      });

      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Gagal membuat surat bonus.');

      Studio.showToast('Surat bonus berhasil dibuat! Mengalihkan...');

      // Update local configuration state
      const initConfig = Auth.getInitialConfig();
      if (initConfig) initConfig.bonusCreatedId = newId;

      _toggleModal('modal-bonus-claim', false);
      _toggleModal('modal-success', false);

      if (typeof Studio !== 'undefined' && Studio.updateSidebarBonusStatus) {
        Studio.updateSidebarBonusStatus();
      }

      // Redirect to the new studio URL
      setTimeout(() => {
        window.location.href = `${window.location.protocol}//${window.location.host}/studio/${newId}`;
      }, 1500);

    } catch (err) {
      Studio.showToast(err.message || 'Gagal membuat surat bonus. Coba lagi.');
    } finally {
      if (btn) { btn.textContent = 'Buat Surat Bonus'; btn.disabled = false; }
    }
  }

  return { init };
})();

document.addEventListener('DOMContentLoaded', Publisher.init);
