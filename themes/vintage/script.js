/**
 * Vintage PNG — script.js
 * Envelope: real PNG images with shake + crossfade open animation.
 * Transition: Flower burst (1:1 identical to ribbon), NO heart, NO name card.
 * Letter: Same paper, typewriter, music player as ribbon.
 */

'use strict';

/* ════════════════════════════════════════════════════════════
   CONSTANTS
   ════════════════════════════════════════════════════════════ */
const WORKER_URL = 'https://letter-edition.aldoramadhan16.workers.dev';

const _SCRIPT_BASE = (() => {
  try {
    const src = document.currentScript && document.currentScript.src;
    if (src) return src.substring(0, src.lastIndexOf('/') + 1);
  } catch(e) {}
  return '';
})();

// Flower assets map based on selection
const VINTAGE_FLOWER_ASSETS = {
  // ── Parchment (default) flowers ──
  'flower1': [
    _SCRIPT_BASE + 'assets/test1.webp',
    _SCRIPT_BASE + 'assets/test1.webp'
  ],
  'flower2': [
    _SCRIPT_BASE + 'assets/test2.webp',
    _SCRIPT_BASE + 'assets/test2.webp'
  ],
  'flower3': [
    _SCRIPT_BASE + 'assets/test3.png',
    _SCRIPT_BASE + 'assets/test3.png'
  ],
  'flower4': [
    _SCRIPT_BASE + 'assets/test4.png',
    _SCRIPT_BASE + 'assets/test4.png'
  ],
  'flower5': [
    _SCRIPT_BASE + 'assets/test5.png',
    _SCRIPT_BASE + 'assets/test5.png'
  ],
  // ── Blue Midnight flowers ──
  'midnight1': [
    _SCRIPT_BASE + 'assets/test1-midnight.png',
    _SCRIPT_BASE + 'assets/test1-midnight.png'
  ],
  'midnight2': [
    _SCRIPT_BASE + 'assets/test2-midnight.png',
    _SCRIPT_BASE + 'assets/test2-midnight.png'
  ],
  'midnight3': [
    _SCRIPT_BASE + 'assets/test3-midnight.png',
    _SCRIPT_BASE + 'assets/test3-midnight.png'
  ],
  // ── Lily Flowers ──
  'lily-white': [
    _SCRIPT_BASE + 'assets/lily-white.webp',
    _SCRIPT_BASE + 'assets/lily-white.webp'
  ],
  'lily-pink': [
    _SCRIPT_BASE + 'assets/lily-pink.webp',
    _SCRIPT_BASE + 'assets/lily-pink.webp'
  ]
};

// Get all selected flowers
function getFlowerSrcs(config) {
  const vintageColor  = config.vintageColor || 'parchment';
  const defaultFlower = vintageColor === 'midnight'
    ? 'midnight1,midnight2,midnight3'
    : 'flower1,flower2,flower3,flower4,flower5,lily-white,lily-pink';
  const flowerStr   = config.vintageFlower || defaultFlower;
  const flowerTypes = flowerStr.split(',');
  let srcs = [];
  flowerTypes.forEach(t => {
    if (VINTAGE_FLOWER_ASSETS[t]) {
      srcs.push(...VINTAGE_FLOWER_ASSETS[t]);
    }
  });
  if (srcs.length === 0) srcs = VINTAGE_FLOWER_ASSETS['flower1'];
  return srcs;
}

const TW_CHAR_DELAY = 38;
const TW_PARA_PAUSE = 700;

/* ════════════════════════════════════════════════════════════
   STATE MACHINE
   ════════════════════════════════════════════════════════════ */
function showState(stateId, options = {}) {
  const { duration = 500 } = options;
  const ids = ['loading', 'envelope', 'letter', 'maintenance'];

  const incoming = document.getElementById(`state-${stateId}`);
  if (!incoming) return;

  const outgoing = ids
    .filter(id => id !== stateId)
    .map(id => document.getElementById(`state-${id}`))
    .find(el => el && !el.classList.contains('hidden') && !el.classList.contains('is-exiting'));

  incoming.classList.remove('hidden', 'is-exiting');
  incoming.classList.add('is-entering');
  void incoming.offsetWidth;

  if (outgoing) {
    outgoing.classList.add('is-exiting');
    setTimeout(() => {
      outgoing.classList.add('hidden');
      outgoing.classList.remove('is-exiting');
    }, duration);
  }

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      incoming.classList.remove('is-entering');
    });
  });
}

/* ════════════════════════════════════════════════════════════
   INIT — ENTRY POINT
   ════════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', init);

async function init() {
  showState('loading');

  const params = new URLSearchParams(window.location.search);
  const token = _getTokenFromPath() || params.get('to') || params.get('token') || params.get('id');

  let config = window.LetterDemoProjects?.get(token) || null;
  const isMainLetterSite = window.location.hostname === 'letter.for-you-always.my.id';

  // A customer link must never show the bundled sample letter when KV is slow.
  if (token && !config) {
    for (let attempt = 0; attempt < 3 && !config; attempt++) {
      try {
        const res = await fetch(`${WORKER_URL}/get-config?id=${encodeURIComponent(token)}&_cb=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Pragma': 'no-cache', 'Cache-Control': 'no-cache' }
        });
        if (res.status === 404) break;
        if (!res.ok) throw new Error(`Worker returned ${res.status}`);
        const fetched = await res.json();
        if (fetched.giftId && fetched.giftId !== token && fetched.studioToken !== token) {
          throw new Error('Gift ID does not match URL');
        }
        config = _normalizeConfig(fetched);
      } catch (err) {
        console.warn('[Letter] Could not load gift', err);
      }
      if (!config && attempt < 2) await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)));
    }
  }

  if (isMainLetterSite && (!token || !config)) {
    const label = document.querySelector('#state-loading .loading-label');
    if (label) {
      label.textContent = token
        ? 'Surat belum berhasil dimuat. Periksa koneksi lalu coba lagi.'
        : 'Link surat belum lengkap. Minta link lengkap dari pengirim.';
      if (token) {
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.textContent = 'Coba lagi';
        retry.style.cssText = 'display:block;margin:20px auto;padding:12px 24px;border:1px solid currentColor;border-radius:999px;background:transparent;color:inherit;font:inherit;cursor:pointer';
        retry.addEventListener('click', () => window.location.reload());
        label.insertAdjacentElement('afterend', retry);
      }
    }
    return;
  }

  // Standalone customer sites may intentionally use their own local config.
  if (!config && window.STANDALONE_CONFIG && Object.keys(window.STANDALONE_CONFIG).length > 0) {
    config = _normalizeConfig(window.STANDALONE_CONFIG);
  }
  if (!config) config = _demoConfig();

  // An old share link continues to open the customer's current template.
  if (isMainLetterSite && token && config.templateType) {
    const paths = { classic: `/${token}`, airmail: `/airmail/${token}`, ribbon: `/ribbon/${token}`, vintage: `/vintage/${token}` };
    const canonical = paths[config.templateType];
    if (canonical && window.location.pathname !== canonical) {
      window.location.replace(canonical);
      return;
    }
  }

  LetterI18n.initGift(config);

  // ── Maintenance Mode ──
  if (config.is_active === false) {
    showState('maintenance');
    return;
  }

  // ── Apply Vintage Color Scheme ──
  // URL param override for preview mode (set by preview.js)
  const urlVintageColor = params.get('vintageColor');
  if (urlVintageColor) config.vintageColor = urlVintageColor;
  const urlVintageFlower = params.get('vintageFlower');
  if (urlVintageFlower) config.vintageFlower = urlVintageFlower;

  const vintageColor = config.vintageColor || 'parchment';
  document.documentElement.setAttribute('data-vintage-color', vintageColor);
  if (vintageColor === 'midnight') {
    const envClosed = document.querySelector('.env-closed');
    const envOpen   = document.querySelector('.env-open');
    if (envClosed) envClosed.src = _SCRIPT_BASE + 'envelope-closed-midnight.png';
    if (envOpen)   envOpen.src   = _SCRIPT_BASE + 'envelope-open-midnight.png';
  } else if (vintageColor === 'dusty-rose' || vintageColor === 'dusty_rose') {
    const envClosed = document.querySelector('.env-closed');
    const envOpen   = document.querySelector('.env-open');
    if (envClosed) envClosed.src = _SCRIPT_BASE + 'dusty-rose-closed.webp';
    if (envOpen)   envOpen.src   = _SCRIPT_BASE + 'dusty-rose-opened.webp';
  }

  // Render static letter skeleton (clears any previous text)
  _renderLetterSkeleton(config);

  // Init music player
  const isPreviewOnly = params.get('previewOnly') === '1';
  if (!isPreviewOnly) {
    if (config.playlist && config.playlist.length > 0) {
      const audio = _audioEl();
      audio.src = config.playlist[0].src || config.playlist[0].url || '';
      audio.load();
    }
    _initMusicPlayer(config);
  }

  _initDownloadButton(config);

  // Set recipient name on envelope tag
  const tagName = document.getElementById('vintage-to-name');
  if (tagName) {
    let displayName = (config.recipientName || config.to || '')
      .replace(/^(Dearest|Dear|To)[:,\s]+/i, '')
      .replace(/[,;:.]$/, '');
    tagName.textContent = displayName.trim() || 'Kamu';
  }

  // ── Handle skipTW / direct-to-letter preview modes ──
  const isSkipTW    = params.get('skipTW') === '1';
  const isOpenMemory = params.get('openMemory') === '1';
  const previewPage  = params.get('previewPage');

  const shouldDirectToLetter = isOpenMemory || (isSkipTW && previewPage === 'page-surat');

  if (shouldDirectToLetter) {
    config._forceSkipTW = true;
    showState('letter');
    const paper = document.getElementById('letter-paper');
    if (paper) {
      requestAnimationFrame(() => requestAnimationFrame(() => paper.classList.add('is-revealing')));
    }
    await _delay(400);
    await _typewriteLetter(config);
    if (isOpenMemory) {
      setTimeout(() => {
        document.getElementById('letter-end')?.scrollIntoView({ behavior: 'smooth', block: 'end' });
        document.getElementById('btn-secret-memory')?.click();
      }, 300);
    }
    return;
  }

  // ── Show Envelope ──
  await _delay(200);
  showState('envelope');
  _revealEnvelopeGifSticker(config);
  await _waitForEnvelopeOpen(config);

  // ── Get envelope position for flower burst origin ──
  const envEl   = document.getElementById('vintage-envelope-wrap');
  const envRect = envEl ? envEl.getBoundingClientRect() : null;

  // ── Flower Transition (1:1 ribbon, no heart/name card) ──
  await _playFlowerTransition(envRect, config, () => showState('letter'));

  // ── Reveal letter paper ──
  const paper = document.getElementById('letter-paper');
  if (paper) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        paper.classList.add('is-revealing');
      });
    });
  }

  // ── Wait for paper rise, then start typewriter ──
  await _delay(1600);
  await _typewriteLetter(config);
}

/* ════════════════════════════════════════════════════════════
   ENVELOPE OPEN (PNG crossfade version)
   ════════════════════════════════════════════════════════════ */
function _waitForEnvelopeOpen(config) {
  return new Promise(resolve => {
    const wrap = document.getElementById('vintage-envelope-wrap');
    const hint = document.getElementById('vintage-tap-hint');
    if (!wrap) { resolve(); return; }

    let opened = false;

    const open = async () => {
      if (opened) return;

      // Check password
      const params   = new URLSearchParams(window.location.search);
      const skipAuth = params.get('skipAuth') === '1';
      if (!skipAuth && config.login_password && config.login_password.trim() !== '') {
        const unlocked = await _handlePasswordGate(config.login_password, config.login_hint);
        if (!unlocked) return;
      }

      if (window.__playMusic) window.__playMusic();

      opened = true;

      // Hide tap hint
      if (hint) { hint.style.opacity = '0'; hint.style.transition = 'opacity 0.3s'; }

      // Remove listeners immediately
      wrap.removeEventListener('click', open);
      wrap.removeEventListener('keydown', onKey);

      // Stop the floating animation cleanly
      wrap.style.animation = 'none';

      // 1. Shake animation (0 – 500ms)
      wrap.classList.add('is-shaking');

      // 2. After shake, start crossfade closed → open (~500ms after click)
      setTimeout(() => {
        wrap.classList.remove('is-shaking');
        wrap.classList.add('is-opening'); // CSS handles opacity transition (0.55s)
      }, 500);

      // 3. Resolve after crossfade finishes (500 + 600ms = 1100ms total)
      setTimeout(resolve, 1200);
    };

    const onKey = (e) => { if (e.key === 'Enter' || e.key === ' ') open(); };

    wrap.addEventListener('click', open);
    wrap.addEventListener('keydown', onKey);
  });
}

/* ════════════════════════════════════════════════════════════
   FLORAL FOUNTAIN TRANSITION
   Identical to ribbon/script.js — EXCEPT:
   - No heart formation block
   - No "a letter from / for" name card block
   - RESOLVE_MS is shorter (vortex + small buffer)
   ════════════════════════════════════════════════════════════ */
function _playFlowerTransition(envRect, config, onSwitchState) {
  return new Promise(resolve => {

    // Canvas overlay - zero DOM reflow, correct aspect ratio, GPU efficient
    const canvas = document.createElement('canvas');
    canvas.width  = window.innerWidth;
    canvas.height = window.innerHeight;
    canvas.style.cssText = 'position:fixed;inset:0;z-index:9998;pointer-events:none;';
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');

    const W  = canvas.width;
    const H  = canvas.height;
    const cx = envRect ? (envRect.left + envRect.width / 2)    : W / 2;
    const cy = envRect ? (envRect.top  + envRect.height * 0.35) : H / 2;
    const COUNT = 300;

    // Load all images first, then start
    const rawSrcs    = getFlowerSrcs(config);
    const uniqueSrcs = [...new Set(rawSrcs)];
    const imageMap   = {};

    Promise.all(uniqueSrcs.map(src => new Promise(res => {
      const img = new Image();
      img.onload  = () => { imageMap[src] = img; res(); };
      img.onerror = () => res();
      img.src = src;
    }))).then(() => {
      const imgPool = rawSrcs.map(s => imageMap[s]).filter(Boolean);
      if (!imgPool.length) { canvas.remove(); resolve(); return; }
      _runCanvas(imgPool);
    });

    function _runCanvas(imgPool) {
      // Seeded RNG
      let seed = 42;
      const rng = () => { seed = (seed * 16807 + 0) % 2147483647; return (seed - 1) / 2147483646; };

      // Build particles
      const particles = [];
      for (let i = 0; i < COUNT; i++) {
        const frac        = i / COUNT;
        const spread      = 240;
        const baseAngle   = -90 + (frac - 0.5) * spread;
        const jitter      = (rng() - 0.5) * 18;
        const angleRad    = ((baseAngle + jitter) * Math.PI) / 180;
        const sidePull    = 1 + Math.abs(frac - 0.5) * 1.8;
        const dist        = 350 + rng() * 650;
        const xEnd        = Math.cos(angleRad) * dist * sidePull + (rng() - 0.5) * 100;
        const yPeak       = Math.sin(angleRad) * dist - 50 - rng() * 150;
        const yFinal      = yPeak + 400 + rng() * 650;
        const size        = 240 + rng() * 240;
        const finalScale  = 1.0 + rng() * 0.6;
        const rotateDir   = rng() > 0.5 ? 1 : -1;
        const rotateSpeed = 6 + rng() * 10;
        const delay       = frac * 1.6 + rng() * 0.15;
        const duration    = 2.0 + rng() * 1.6;
        const img         = imgPool[i % imgPool.length];
        const vAngle      = Math.atan2(yFinal, xEnd) + Math.PI / 2;
        const vDist       = 2500;
        const vortexX     = xEnd   + Math.cos(vAngle) * vDist + (Math.random() - 0.5) * 500;
        const vortexY     = yFinal + Math.sin(vAngle) * vDist + (Math.random() - 0.5) * 500;
        const vDelay      = Math.random() * 400;
        const vDur        = 1000 + Math.random() * 600;

        particles.push({ img, xEnd, yPeak, yFinal, size, finalScale,
                         rotateDir, rotateSpeed, delay, duration,
                         vortexX, vortexY, vDelay, vDur });
      }

      const SETTLE_MS  = 3600;
      const VORTEX_MS  = SETTLE_MS + 1200;
      const RESOLVE_MS = VORTEX_MS + 2400;

      let switchDone = false;
      const t0 = performance.now();

      function draw(now) {
        const elapsed = now - t0;

        if (!switchDone && elapsed >= SETTLE_MS - 200) {
          switchDone = true;
          if (onSwitchState) onSwitchState();
        }

        ctx.clearRect(0, 0, W, H);

        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          const delayMs = p.delay * 1000;
          if (elapsed < delayMs) continue;

          const t = Math.min((elapsed - delayMs) / (p.duration * 1000), 1);
          let px, py, scale, opacity;

          if (elapsed < VORTEX_MS) {
            if (t < 0.38) {
              const t2 = t / 0.38;
              const e  = 1 - Math.pow(1 - t2, 3);
              px = cx + p.xEnd * 0.4 * e;
              py = cy + p.yPeak * e;
              scale = 0.12 + (0.85 - 0.12) * e;
              opacity = e;
            } else {
              const t2 = (t - 0.38) / 0.62;
              const e  = 1 - Math.pow(1 - t2, 2);
              px = cx + p.xEnd * 0.4 + (p.xEnd - p.xEnd * 0.4) * e;
              py = cy + p.yPeak + (p.yFinal - p.yPeak) * e;
              scale = 0.85 + (p.finalScale - 0.85) * e;
              opacity = 1;
            }
          } else {
            const vElapsed = Math.max(0, elapsed - VORTEX_MS - p.vDelay);
            const vt = Math.min(vElapsed / p.vDur, 1);
            const ve = vt * vt * vt;
            px = cx + p.xEnd   + (p.vortexX - p.xEnd)   * ve;
            py = cy + p.yFinal + (p.vortexY - p.yFinal) * ve;
            scale = p.finalScale;
            opacity = 1;
          }

          if (opacity <= 0) continue;

          const rot      = (elapsed / 1000 / p.rotateSpeed) * Math.PI * 2 * p.rotateDir;
          const isLily   = p.img.src && (p.img.src.includes('lily-white') || p.img.src.includes('lily-pink') || p.img.src.includes('lily'));
          const baseMultiplier = isLily ? 0.48 : 1.0;
          const drawSize = p.size * scale * baseMultiplier;
          const iw       = p.img.naturalWidth  || 1;
          const ih       = p.img.naturalHeight || 1;
          const ar       = iw / ih;
          const dw       = ar >= 1 ? drawSize : drawSize * ar;
          const dh       = ar >= 1 ? drawSize / ar : drawSize;

          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
          ctx.translate(px, py);
          ctx.rotate(rot);
          ctx.drawImage(p.img, -dw / 2, -dh / 2, dw, dh);
          ctx.restore();
        }

        if (elapsed < RESOLVE_MS) {
          requestAnimationFrame(draw);
        } else {
          canvas.remove();
          resolve();
        }
      }

      requestAnimationFrame(draw);
    }
  });
}

/* ════════════════════════════════════════════════════════════
   RENDER LETTER SKELETON
   ════════════════════════════════════════════════════════════ */
function _renderLetterSkeleton(config) {
  _setText('letter-title', '');
  _setText('letter-date', '');
  _setText('letter-to', '');
  _setText('letter-from', '');
  document.getElementById('letter-to')?.classList.remove('has-content');
  document.getElementById('letter-from')?.classList.remove('has-content');
  document.querySelector('.title-underline')?.classList.remove('is-visible');
  const bodyEl = document.getElementById('letter-body');
  if (bodyEl) bodyEl.innerHTML = '';
}

/* ════════════════════════════════════════════════════════════
   TYPEWRITER EFFECT
   ════════════════════════════════════════════════════════════ */
async function _typewriteLetter(config) {
  const body = document.getElementById('letter-body');
  if (!body) return;

  body.innerHTML = '';

  const params = new URLSearchParams(window.location.search);
  const skipTW = params.get('skipTW') === '1' || config._forceSkipTW === true;

  if (skipTW) {
    const titleEl = document.getElementById('letter-title');
    if (titleEl && config.title) {
      titleEl.textContent = config.title;
      document.querySelector('.title-underline')?.classList.add('is-visible');
    }
    const dateEl = document.getElementById('letter-date');
    if (dateEl) dateEl.textContent = config.date || _formatDate(new Date());

    const salutation = (config.salutation || config.letterTo || config.recipientName || config.to || '').trim() || 'Kamu';
    const toEl = document.getElementById('letter-to');
    if (toEl) { toEl.textContent = salutation; toEl.classList.add('has-content'); }
    _revealHeaderGifSticker(config);

    LetterReading.renderParagraphs(body, config.letterContent || config.letter_body || '');

    const fromStr = config.from || config.senderName || '';
    const fromEl  = document.getElementById('letter-from');
    if (fromEl && fromStr) { fromEl.textContent = fromStr; fromEl.classList.add('has-content'); }

    _checkMultilineNames();
    _showSaveContainer(config);
    return;
  }

  const typing = LetterReading.startTyping();
  try {
    // ── 0. Type the title ──
    if (config.title) {
      const titleEl = document.getElementById('letter-title');
      if (titleEl) {
        titleEl.textContent = '';
        await _typewriteSimple('letter-title', config.title, 55);
        document.querySelector('.title-underline')?.classList.add('is-visible');
        await LetterReading.wait(400);
      }
    }

    // ── 1. Type the date ──
    const dateEl = document.getElementById('letter-date');
    if (dateEl) {
      dateEl.textContent = '';
      await _typewriteSimple('letter-date', config.date || _formatDate(new Date()), 45);
      await LetterReading.wait(300);
    }

    // ── 2. Type salutation ──
    const salutation = (config.salutation || config.letterTo || config.recipientName || config.to || '').trim() || 'Dear Kamu';
    const toEl = document.getElementById('letter-to');
    if (toEl) {
      toEl.textContent = '';
      await _typewriteSimple('letter-to', salutation, 60);
      toEl.classList.add('has-content');
      _checkMultilineNames();
      _revealHeaderGifSticker(config);
      await LetterReading.wait(500);
    }

    // ── 3. Type body paragraphs ──
    const raw = (config.letterContent || config.letter_body || '').trim();
    const paragraphs = raw.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);

    const cursor = document.createElement('span');
    cursor.className = 'tw-cursor';
    cursor.setAttribute('aria-hidden', 'true');

    for (let pi = 0; pi < paragraphs.length; pi++) {
      const p = document.createElement('p');
      body.appendChild(p);
      p.appendChild(cursor);

      for (const ch of paragraphs[pi]) {
        if (ch === '\n') {
          const br = document.createElement('br');
          p.insertBefore(br, cursor);
          await LetterReading.wait(TW_CHAR_DELAY * 3.5);
        } else {
          const textNode = document.createTextNode(ch);
          p.insertBefore(textNode, cursor);

          const scrollEl = document.querySelector('.letter-scroll');
          if (scrollEl) scrollEl.scrollTop = scrollEl.scrollHeight;

          const delay = (ch === '.' || ch === ',' || ch === '!' || ch === '?')
            ? TW_CHAR_DELAY * 3.5
            : TW_CHAR_DELAY + (Math.random() * 10 - 5);
          await LetterReading.wait(delay);
        }
      }

      cursor.remove();
      if (pi < paragraphs.length - 1) {
        await LetterReading.wait(TW_PARA_PAUSE);
        body.appendChild(cursor);
      }
    }

    // ── 4. Type signature ──
    const fromStr = config.from || config.senderName || '';
    if (fromStr) {
      await LetterReading.wait(800);
      const fromEl = document.getElementById('letter-from');
      if (fromEl) {
        fromEl.textContent = '';
        await _typewriteSimple('letter-from', fromStr, 80);
        fromEl.classList.add('has-content');
      }
    }

    await LetterReading.wait(600);
    _showSaveContainer(config);
  } catch (error) {
    if (!typing.wasSkipped(error)) throw error;
    await _typewriteLetter({ ...config, _forceSkipTW: true, _readerSkipped: true });
  } finally {
    typing.finish();
  }
}

async function _typewriteSimple(elId, text, speed) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.textContent = '';
  for (const ch of text) {
    el.textContent += ch;
    await LetterReading.wait(speed);
  }
}

function _formatContent(text) {
  return text.split(/\n\n+/)
    .filter(p => p.trim())
    .map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/* ════════════════════════════════════════════════════════════
   SAVE / DOWNLOAD BUTTON
   ════════════════════════════════════════════════════════════ */
function _showSaveContainer(config) {
  const container = document.getElementById('save-letter-container');
  if (!container) return;

  const hasMedia = config.secretMediaList && config.secretMediaList.length > 0;
  const memBtn   = document.getElementById('btn-secret-memory');
  if (memBtn) memBtn.style.display = hasMedia ? 'inline-flex' : 'none';

  container.style.display = 'block';
  setTimeout(() => { container.style.opacity = '1'; }, 50);

  _initSecretMemory(config);
  _revealGifSticker(config);

  const scrollEl = document.querySelector('.letter-scroll');
  if (scrollEl) {
    setTimeout(() => scrollEl.scrollTo({ top: scrollEl.scrollHeight, behavior: 'smooth' }), 600);
  }

  if (hasMedia && memBtn) {
    setTimeout(() => {
      document.getElementById('letter-end')?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      memBtn.click();
    }, 150);
  }
}

/* ════════════════════════════════════════════════════════════
   GIF STICKER REVEALS
   ════════════════════════════════════════════════════════════ */
function _revealHeaderGifSticker(config) {
  if (config.templateType && config.templateType !== 'vintage') return;
  const headerUrl = (config.headerGifStickerUrl || '').trim();
  if (!headerUrl) return;

  const hWrap = document.getElementById('letter-header-gif-sticker-wrap');
  const hImg  = document.getElementById('letter-header-gif-sticker-img');
  if (hWrap && hImg) {
    hImg.src = headerUrl;
    _checkMultilineNames();
    setTimeout(() => hWrap.classList.add('is-visible'), 250);
  }
}

function _revealFooterGifSticker(config) {
  if (config.templateType && config.templateType !== 'vintage') return;
  const url = (config.gifStickerUrl || '').trim();
  if (!url) return;

  const wrap = document.getElementById('letter-gif-sticker-wrap');
  const img  = document.getElementById('letter-gif-sticker-img');
  if (wrap && img) {
    img.src = url;
    _checkMultilineNames();
    setTimeout(() => wrap.classList.add('is-visible'), 400);
  }
}

function _revealEnvelopeGifSticker(config) {
  if (config.templateType && config.templateType !== 'vintage') return;
  const envUrl = (config.envelopeGifStickerUrl || '').trim();
  if (!envUrl) return;

  const envWrap = document.getElementById('vintage-envelope-gif-sticker-wrap');
  const envImg  = document.getElementById('vintage-envelope-gif-sticker-img');
  if (envWrap && envImg) {
    envImg.src = envUrl;
    setTimeout(() => envWrap.classList.add('is-visible'), 300);
  }
}

function _revealGifSticker(config) {
  _revealFooterGifSticker(config);
}

function _checkMultilineNames() {
  const toEl = document.getElementById('letter-to');
  if (toEl) {
    const parent = toEl.closest('.letter-salutation');
    const txt = toEl.textContent.trim();
    const isMulti = toEl.offsetHeight > 42 || txt.length >= 14;
    if (parent) parent.classList.toggle('is-multiline', isMulti);
  }

  const fromEl = document.getElementById('letter-from');
  if (fromEl) {
    const parent = fromEl.closest('.letter-from-wrap');
    const txt = fromEl.textContent.trim();
    const isMulti = fromEl.offsetHeight > 48 || txt.length >= 18;
    if (parent) parent.classList.toggle('is-multiline', isMulti);
  }
}

window.addEventListener('resize', _checkMultilineNames);


async function _imgUrlToDataUrl(src) {
  if (!src || src.startsWith('data:')) return src;
  try {
    const res = await fetch(src, { mode: 'cors' });
    if (!res.ok) throw new Error(`IMAGE_FETCH_${res.status}`);
    const blob = await res.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch (e) {
    return null;
  }
}

function _isIOSBrowser() {
  return /iPad|iPhone|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function _isMobileCaptureContext() {
  return _isIOSBrowser() || /Android/i.test(navigator.userAgent) ||
    Math.max(window.innerWidth, window.innerHeight) <= 900 ||
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
}

function _withTimeout(promise, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('DOM_CAPTURE_TIMEOUT')), timeoutMs);
    promise.then(
      value => { clearTimeout(timer); resolve(value); },
      error => { clearTimeout(timer); reject(error); }
    );
  });
}

function _canvasLines(ctx, text, maxWidth) {
  const paragraphs = String(text || '').split(/\n\n+/);
  const lines = [];
  paragraphs.forEach((paragraph, paragraphIndex) => {
    const words = paragraph.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    let line = '';
    words.forEach((word) => {
      const candidate = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(candidate).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    });
    if (line) lines.push(line);
    if (paragraphIndex < paragraphs.length - 1) lines.push('');
  });
  return lines;
}

function _renderVintageFallback(targetEl) {
  if (window.LetterDownloadFlow?.createSafeLetterCanvas) {
    const computedStyle = getComputedStyle(document.body);
    const bgTop = computedStyle.getPropertyValue('--bg-top').trim() || '#f5f0e8';
    const bgBottom = computedStyle.getPropertyValue('--bg-bottom').trim() || '#e8e0d0';
    const activeColor = document.documentElement.getAttribute('data-vintage-color') ||
      document.body.getAttribute('data-vintage-color') || 'parchment';
    const isDarkTheme = activeColor === 'midnight';
    return window.LetterDownloadFlow.createSafeLetterCanvas(targetEl, {
      backgroundTop: bgTop,
      backgroundBottom: bgBottom,
      paperTop: isDarkTheme ? '#20243a' : '#f8f1e2',
      paperBottom: isDarkTheme ? '#141827' : '#eee0c8',
      borderColor: isDarkTheme ? 'rgba(222,228,244,.35)' : 'rgba(139,107,74,.42)',
      lineColor: isDarkTheme ? 'rgba(255,255,255,.05)' : 'rgba(135,105,65,.075)',
      accentColor: isDarkTheme ? 'rgba(222,228,244,.40)' : 'rgba(139,107,74,.38)'
    });
  }
  const canvas = document.createElement('canvas');
  const width = 720;
  const padding = 72;
  const contentWidth = width - (padding * 2);
  const title = targetEl.querySelector('#letter-title')?.textContent?.trim() || '';
  const date = targetEl.querySelector('#letter-date')?.textContent?.trim() || '';
  const to = targetEl.querySelector('#letter-to')?.textContent?.trim() || '';
  const body = targetEl.querySelector('#letter-body')?.innerText?.trim() || '';
  const from = targetEl.querySelector('#letter-from')?.textContent?.trim() || '';

  const measure = document.createElement('canvas').getContext('2d');
  if (!measure) throw new Error('FALLBACK_CONTEXT_UNAVAILABLE');
  measure.font = '500 42px "Cormorant Garamond", Georgia, serif';
  const titleLines = _canvasLines(measure, title, contentWidth - 40);
  measure.font = '400 27px "Lora", Georgia, serif';
  const bodyLines = _canvasLines(measure, body, contentWidth);
  const titleHeight = Math.max(1, titleLines.length) * 50;
  const bodyHeight = Math.max(1, bodyLines.length) * 42;
  const height = Math.max(980, Math.min(2600, padding * 2 + titleHeight + bodyHeight + 300));
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('FALLBACK_CONTEXT_UNAVAILABLE');
  const paper = ctx.createLinearGradient(0, 0, width, height);
  paper.addColorStop(0, '#f8f1e2');
  paper.addColorStop(0.55, '#f3ead8');
  paper.addColorStop(1, '#eee0c8');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(139,107,74,.42)';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, width - 20, height - 20);

  ctx.strokeStyle = 'rgba(135,105,65,.075)';
  ctx.lineWidth = 1;
  for (let y = 52; y < height - 40; y += 42) {
    ctx.beginPath();
    ctx.moveTo(36, y);
    ctx.lineTo(width - 36, y);
    ctx.stroke();
  }

  let y = padding + 12;
  ctx.fillStyle = '#594538';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = '500 42px "Cormorant Garamond", Georgia, serif';
  titleLines.forEach((line) => { ctx.fillText(line, width / 2, y); y += 50; });
  y += 12;
  ctx.font = 'italic 20px "Lora", Georgia, serif';
  ctx.fillStyle = '#897363';
  ctx.fillText(date, width / 2, y);
  y += 52;

  ctx.strokeStyle = 'rgba(139,107,74,.45)';
  ctx.beginPath();
  ctx.moveTo(padding + 36, y);
  ctx.lineTo(width - padding - 36, y);
  ctx.stroke();
  y += 38;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#594538';
  ctx.font = 'italic 32px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(to, padding, y);
  y += 58;
  ctx.font = '400 27px "Lora", Georgia, serif';
  ctx.fillStyle = '#51443b';
  bodyLines.forEach((line) => {
    if (!line) { y += 22; return; }
    ctx.fillText(line, padding, y);
    y += 42;
  });
  y += 28;
  ctx.strokeStyle = 'rgba(139,107,74,.35)';
  ctx.beginPath();
  ctx.moveTo(padding, y);
  ctx.lineTo(width - padding, y);
  ctx.stroke();
  y += 30;
  ctx.textAlign = 'right';
  ctx.font = 'italic 31px "Cormorant Garamond", Georgia, serif';
  ctx.fillStyle = '#594538';
  ctx.fillText(from, width - padding, y);
  return canvas;
}

function _initDownloadButton(config) {
  const btn = document.getElementById('btn-save-letter');
  if (!btn) return;

  const _doCapture = async () => {
    let resultBlob = null;
    let letterCanvas = null;
    let story = null;
    let stickerImgs = [];
    let btnContainer = null;
    let scrollWrapper = null;
    const originalText = btn.innerHTML;
    btn.innerHTML = 'Saving... ⏳';
    btn.style.opacity = '0.7';
    btn.style.pointerEvents = 'none';

    try {
      const targetEl     = document.getElementById('letter-paper');
      btnContainer = document.getElementById('save-letter-container');
      scrollWrapper = document.querySelector('.letter-scroll');

      if (scrollWrapper) scrollWrapper.style.overflow = 'hidden';
      if (btnContainer)  btnContainer.style.display   = 'none';

      // Pre-convert GIF sticker URLs to Base64 Data URLs so html2canvas renders them 100% without CORS taints
      stickerImgs = [
        document.getElementById('letter-header-gif-sticker-img'),
        document.getElementById('letter-gif-sticker-img')
      ].filter(Boolean);

      for (const imgEl of stickerImgs) {
        if (imgEl.src && !imgEl.src.startsWith('data:')) {
          try {
            const dataUrl = await _imgUrlToDataUrl(imgEl.src);
            if (dataUrl && dataUrl.startsWith('data:')) {
              imgEl.setAttribute('data-original-src', imgEl.src);
              imgEl.src = dataUrl;
            } else {
              // A remote image without CORS taints Safari's canvas and makes toBlob fail.
              // Keep the letter downloadable by omitting only that optional sticker.
              imgEl.setAttribute('data-capture-skip', 'true');
            }
          } catch(e) {
            imgEl.setAttribute('data-capture-skip', 'true');
          }
        }
      }

      await window.LetterDownloadFlow?.waitForAssets(targetEl);

      const paperWidth = Math.max(targetEl.scrollWidth, targetEl.offsetWidth, 1);
      const paperHeight = Math.max(targetEl.scrollHeight, targetEl.offsetHeight, 1);
      const isIOS = _isIOSBrowser();
      const maxCaptureSide = isIOS ? 2600 : 4096;
      const preferredScale = isIOS ? 1.25 : 2;
      const captureScale = Math.max(0.5, Math.min(preferredScale, maxCaptureSide / Math.max(paperWidth, paperHeight)));

      const renderDom = () => html2canvas(targetEl, {
          scale: captureScale,
          useCORS: true,
          allowTaint: false,
          backgroundColor: null,
          imageTimeout: 5000,
          logging: false,
          onclone: (clonedDoc) => {
            const paper = clonedDoc.getElementById('letter-paper');
            if (paper) {
              paper.style.animation  = 'none';
              paper.style.filter     = 'none';
              paper.style.transform  = 'none';
              paper.style.opacity    = '1';
            }

            // Safari can fail while rasterizing the SVG turbulence paper grain.
            // The gradients and ruled paper remain, only the subtle noise is removed.
            const captureStyle = clonedDoc.createElement('style');
            captureStyle.textContent = '.letter-paper::before{background-image:none!important;mix-blend-mode:normal!important}';
            clonedDoc.head.appendChild(captureStyle);

            // Force GIF stickers to be fully visible and rendered in the canvas capture
            clonedDoc.querySelectorAll('.letter-header-gif-sticker, .letter-gif-sticker, #letter-header-gif-sticker-wrap, #letter-gif-sticker-wrap').forEach(wrap => {
              const image = wrap.matches('img') ? wrap : wrap.querySelector('img');
              if (!image || image.hasAttribute('data-capture-skip') || !image.getAttribute('src')) {
                wrap.style.display = 'none';
                return;
              }
              wrap.style.opacity = '1';
              wrap.style.visibility = 'visible';
              wrap.style.transform = 'none';
              wrap.style.animation = 'none';
              wrap.style.transition = 'none';
              wrap.classList.add('is-visible');
            });

            clonedDoc.querySelectorAll('*').forEach(el => {
              el.style.animation  = 'none';
              el.style.transition = 'none';
            });
          }
        });

      if (_isMobileCaptureContext()) {
        // Direct canvas rendering avoids DOM-clone and memory failures on mobile browsers.
        letterCanvas = _renderVintageFallback(targetEl);
      } else {
        try {
          letterCanvas = await _withTimeout(renderDom(), 8000);
        } catch (captureError) {
          console.warn('[Vintage] DOM capture unavailable, using safe renderer:', captureError);
          letterCanvas = _renderVintageFallback(targetEl);
        }
      }

      // 1080x1920 keeps the PNG crisp while staying within iPhone canvas memory limits.
      // iOS uses a slightly smaller buffer because PNG encoding temporarily duplicates it.
      const storyW = isIOS ? 900 : 1080;
      const storyH = isIOS ? 1600 : 1920;
      story = document.createElement('canvas');
      story.width  = storyW;
      story.height = storyH;
      const ctx = story.getContext('2d');
      if (!ctx) throw new Error('CANVAS_CONTEXT_UNAVAILABLE');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const computedStyle = getComputedStyle(document.body);
      const bgTop    = computedStyle.getPropertyValue('--bg-top').trim()    || '#f5f0e8';
      const bgBottom = computedStyle.getPropertyValue('--bg-bottom').trim() || '#e8e0d0';

      const grad = ctx.createLinearGradient(0, 0, storyW, storyH);
      grad.addColorStop(0, bgTop);
      grad.addColorStop(1, bgBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, storyW, storyH);

      const maxW  = storyW * 0.84;
      const maxH  = storyH * 0.78;
      const scale = Math.min(maxW / letterCanvas.width, maxH / letterCanvas.height);
      const dw = letterCanvas.width  * scale;
      const dh = letterCanvas.height * scale;
      const dx = (storyW - dw) / 2;
      const dy = (storyH - dh) / 2;

      ctx.save();
      ctx.shadowColor   = 'rgba(60,40,20,0.3)';
      ctx.shadowBlur    = 100;
      ctx.shadowOffsetY = 32;
      ctx.drawImage(letterCanvas, dx, dy, dw, dh);
      ctx.restore();

      resultBlob = await new Promise((resolve, reject) => {
        try {
          story.toBlob((blob) => blob ? resolve(blob) : reject(new Error('PNG_ENCODE_FAILED')), 'image/png');
        } catch (error) {
          reject(error);
        }
      });

    } catch (err) {
      console.error('[Vintage] Download failed:', err);
      btn.innerHTML = '❌ Failed to save';
      btn.style.opacity = '1';
      btn.style.pointerEvents = 'auto';
      setTimeout(() => { btn.innerHTML = originalText; }, 3000);
      throw err;
    } finally {
      stickerImgs.forEach((imgEl) => {
        if (imgEl.hasAttribute('data-original-src')) {
          imgEl.src = imgEl.getAttribute('data-original-src');
          imgEl.removeAttribute('data-original-src');
        }
        imgEl.removeAttribute('data-capture-skip');
      });
      if (btnContainer) btnContainer.style.display = 'block';
      if (scrollWrapper) scrollWrapper.style.overflow = 'auto';
      if (letterCanvas) { letterCanvas.width = 0; letterCanvas.height = 0; }
      if (story) { story.width = 0; story.height = 0; }
    }

    btn.innerHTML = '✓ Saved!';
    btn.style.opacity = '1';
    btn.style.pointerEvents = 'auto';
    setTimeout(() => { btn.innerHTML = originalText; }, 2500);
    return resultBlob;
  };

  btn.addEventListener('click', () => {
    if (typeof html2canvas === 'undefined') {
      console.error('[Vintage] html2canvas not loaded');
      btn.innerHTML = '❌ Try again';
      setTimeout(() => { btn.innerHTML = originalText; }, 2500);
      return;
    }
    if (!window.LetterDownloadFlow) {
      alert('Fitur simpan PNG belum siap. Muat ulang halaman lalu coba kembali.');
      return;
    }
    const safeName = (config.recipientName || config.to || 'Kamu').replace(/[^a-zA-Z0-9]/g, '_');
    window.LetterDownloadFlow.run({ button: btn, filename: `Vintage_Untuk_${safeName}.png`, createBlob: _doCapture });
  });
}

/* ════════════════════════════════════════════════════════════
   FEATHER BURST (for secret memory modal open)
   ════════════════════════════════════════════════════════════ */
function _burstFeathers() {
  const count = 18;
  for (let i = 0; i < count; i++) {
    const el    = document.createElement('div');
    const angle = (i / count) * 360;
    const dist  = 60 + Math.random() * 80;
    const size  = 6 + Math.random() * 8;
    const dur   = 600 + Math.random() * 400;
    el.style.cssText = [
      'position:fixed',
      `left:${window.innerWidth / 2}px`,
      `top:${window.innerHeight / 2}px`,
      `width:${size}px`,
      `height:${size * 2.5}px`,
      'border-radius:50%',
      'background:var(--ribbon-red,#c0392b)',
      'opacity:0.85',
      'pointer-events:none',
      'z-index:99999',
      `transform:rotate(${angle}deg) translateY(-${dist}px)`,
      `transition:transform ${dur}ms cubic-bezier(0.2,0.8,0.4,1), opacity ${dur}ms ease`,
    ].join(';');
    document.body.appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.style.opacity   = '0';
      el.style.transform = `rotate(${angle}deg) translateY(-${dist + 40}px)`;
    }));
    setTimeout(() => el.remove(), dur + 100);
  }
}

/* ════════════════════════════════════════════════════════════
   SECRET MEMORY MODAL
   ════════════════════════════════════════════════════════════ */
function _initSecretMemory(config) {
  const modal     = document.getElementById('modal-secret-memory');
  const openBtn   = document.getElementById('btn-secret-memory');
  const closeBtn  = document.getElementById('btn-close-memory');
  const prevBtn   = document.getElementById('btn-memory-prev');
  const nextBtn   = document.getElementById('btn-memory-next');
  const frame     = document.getElementById('polaroid-frame');
  const mediaWrap = document.getElementById('polaroid-media-wrap');
  const caption   = document.getElementById('polaroid-caption');
  const counter   = document.getElementById('polaroid-counter');

  const list = config.secretMediaList || [];
  if (!modal || !openBtn || list.length === 0) return;

  let current = 0;

  const render = (idx) => {
    const item = list[idx];
    if (!item) return;

    LetterVideo.stop(mediaWrap);
    mediaWrap.innerHTML = '';

    const src     = item.url || item.src || item;
    const isVideo = typeof src === 'string' && /\.(mp4|webm|mov|ogg)(\?.*)?$/i.test(src);

    if (isVideo) {
      const vid = document.createElement('video');
      vid.src = src; vid.autoplay = true; vid.loop = true;
      vid.muted = false; vid.playsInline = true;
      vid.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;';
      mediaWrap.appendChild(vid);
      LetterVideo.attach(vid, mediaWrap);
    } else {
      const img = document.createElement('img');
      img.src = src;
      img.alt = item.caption || `Memory ${idx + 1}`;
      img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;';
      mediaWrap.appendChild(img);
    }

    if (caption) caption.textContent = item.caption || '';

    if (list.length > 1 && counter) {
      counter.textContent = `${idx + 1} / ${list.length}`;
      counter.style.display = 'block';
    }

    if (prevBtn) prevBtn.disabled = idx === 0;
    if (nextBtn) nextBtn.disabled = idx === list.length - 1;

    const tilt = idx % 2 === 0 ? '-2.5deg' : '2deg';
    if (frame) frame.style.transform = `rotate(${tilt})`;
  };

  const open = () => {
    current = 0;
    render(0);
    _burstFeathers();
    modal.setAttribute('aria-hidden', 'false');
    if (list.length > 1) {
      if (prevBtn) prevBtn.style.display = 'flex';
      if (nextBtn) nextBtn.style.display = 'flex';
    }
  };

  const close = () => {
    LetterVideo.stop(mediaWrap);
    modal.setAttribute('aria-hidden', 'true');
  };

  openBtn.addEventListener('click', open);
  closeBtn.addEventListener('click', close);
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

  prevBtn.addEventListener('click', () => { if (current > 0) { current--; render(current); } });
  nextBtn.addEventListener('click', () => { if (current < list.length - 1) { current++; render(current); } });

  document.addEventListener('keydown', (e) => {
    if (modal.getAttribute('aria-hidden') === 'true') return;
    if (e.key === 'ArrowLeft'  && current > 0)               { current--; render(current); }
    if (e.key === 'ArrowRight' && current < list.length - 1) { current++; render(current); }
    if (e.key === 'Escape') close();
  });

  let touchStartX = 0;
  modal.addEventListener('touchstart', e => { touchStartX = e.touches[0].clientX; }, { passive: true });
  modal.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) < 50) return;
    if (dx < 0 && current < list.length - 1) { current++; render(current); }
    if (dx > 0 && current > 0)               { current--; render(current); }
  });
}

/* ════════════════════════════════════════════════════════════
   MUSIC PLAYER FAB
   ════════════════════════════════════════════════════════════ */
function _initMusicPlayer(config) {
  const audio = _audioEl();
  if (!audio) return;

  const playlist = config.playlist || [];
  if (playlist.length === 0) return;
  audio.loop = playlist.length === 1;

  let trackIdx = 0;
  let playing  = false;

  const fab = document.createElement('button');
  fab.id = 'music-player-fab';
  fab.setAttribute('aria-label', 'Toggle music');
  fab.innerHTML = `<span id="music-fab-icon">♪</span><div class="music-slash"></div>`;
  document.body.appendChild(fab);

  const setTrack = (idx) => {
    trackIdx = idx;
    const t  = playlist[idx];
    audio.src = t.src || t.url || t;
    audio.load();
  };

  setTrack(0);

  const tryPlay = async () => {
    try {
      await audio.play();
      playing = true;
      fab.classList.remove('muted');
    } catch (_) {
      playing = false;
      fab.classList.add('muted');
    }
  };

  window.__playMusic = tryPlay;
  window.__pauseMusic = () => {
    const wasPlaying = playing;
    audio.pause();
    playing = false;
    fab.classList.add('muted');
    return wasPlaying;
  };

  fab.addEventListener('click', async () => {
    if (playing) {
      window.__pauseMusic();
    } else {
      await tryPlay();
    }
  });

  audio.addEventListener('ended', () => {
    setTrack((trackIdx + 1) % playlist.length);
    tryPlay();
  });

  setTimeout(() => fab.classList.add('visible'), 2000);
}

/* ════════════════════════════════════════════════════════════
   PASSWORD GATE
   ════════════════════════════════════════════════════════════ */
function _handlePasswordGate(password, hint) {
  return new Promise(resolve => {
    const gate     = document.getElementById('password-gate');
    const input    = document.getElementById('gate-password-input');
    const btn      = document.getElementById('btn-gate-verify');
    const errorEl  = document.getElementById('gate-error');
    const hintCont = document.getElementById('gate-hint-container');
    const hintText = document.getElementById('gate-hint-text');

    if (!gate) { resolve(true); return; }

    if (hint && hintText && hintCont) {
      hintText.textContent = hint;
      hintCont.classList.remove('hidden');
    }

    gate.classList.remove('hidden');
    gate.style.opacity    = '0';
    gate.style.transition = 'opacity 0.4s ease';
    void gate.offsetWidth;
    gate.style.opacity = '1';

    const verify = () => {
      const val      = (input.value || '').trim().toLowerCase();
      const expected = (password || '').trim().toLowerCase();
      if (val === expected) {
        gate.style.opacity    = '0';
        gate.style.transition = 'opacity 0.4s ease';
        setTimeout(() => { gate.classList.add('hidden'); resolve(true); }, 400);
      } else {
        errorEl.classList.remove('hidden');
        input.value = '';
        input.focus();
        setTimeout(() => errorEl.classList.add('hidden'), 2500);
      }
    };

    btn.addEventListener('click', verify);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') verify(); });
  });
}

/* ════════════════════════════════════════════════════════════
   DEMO CONFIG
   ════════════════════════════════════════════════════════════ */
function _demoConfig() {
  return {
    recipientName: 'Kamu',
    senderName:    'Seseorang yang menyayangimu',
    date:          _formatDate(new Date()),
    letterContent: `Kadang aku bertanya-tanya, apakah angin yang berhembus di tempatmu sama hangatnya dengan yang kurasakan di sini saat memikirkanmu.

Sore ini langit berwarna keemasan, dan aku duduk di dekat jendela sambil menulis surat ini untukmu. Ada banyak hal yang ingin kusampaikan, tapi entah kenapa, yang paling terasa hanyalah rindu yang sederhana.

Semoga surat ini bisa menyampaikan sedikit kehangatan dari tempatku kepadamu. Seperti kiriman kecil yang terbang melintasi langit, membawa pesan yang tak terucapkan.

Kamu selalu ada di dalam pikiranku, di setiap helaan napas dan di setiap detik yang berlalu.

Dengan sepenuh hati,`,
    photos:   [],
    playlist: []
  };
}

/* ════════════════════════════════════════════════════════════
   HELPERS
   ════════════════════════════════════════════════════════════ */
function _normalizeConfig(raw) {
  if (!raw) return {};
  const c = { ...raw };

  if (!c.playlist) {
    if (c.musicUrl) {
      c.playlist = [{ src: c.musicUrl, title: c.musicTitle || '' }];
    } else {
      c.playlist = [];
    }
  }

  if (!c.photos)        c.photos        = [];
  if (!c.recipientName) c.recipientName = c.to  || c.recipient || '';
  if (!c.senderName)    c.senderName    = c.from || c.sender   || '';
  if (!c.letterContent) c.letterContent = c.message || c.content || '';

  return c;
}

function _getTokenFromPath() {
  const parts = window.location.pathname.split('/').filter(Boolean);
  const last  = parts[parts.length - 1];
  if (last && last.length > 4 && !last.includes('.')) return last;
  return null;
}

function _formatDate(d) {
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function _audioEl() { return document.getElementById('audio-player'); }

function _delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

function _setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}
