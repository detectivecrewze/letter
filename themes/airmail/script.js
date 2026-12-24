/**
 * Vintage Airmail — script.js
 * "A letter from across the distance."
 *
 * Architecture:
 *  - Same dual mode as letter-project: Online (Worker KV) + Standalone (config.js)
 *  - Same Worker URL & data schema
 *  - State machine: loading → envelope → letter
 *  - Swipe-to-tear envelope mechanic
 *  - Typewriter effect with mechanical keyboard SFX
 *  - Polaroid secret memory modal
 */

'use strict';

/* ════════════════════════════════════════════════════════════
   CONSTANTS
   ════════════════════════════════════════════════════════════ */
const WORKER_URL = 'https://letter-edition.aldoramadhan16.workers.dev';

// Typewriter speed (ms per character)
const TW_CHAR_DELAY = 42;
// Pause between paragraphs (ms)
const TW_PARA_PAUSE = 800;

/* ════════════════════════════════════════════════════════════
   STATE MACHINE
   ════════════════════════════════════════════════════════════ */
function showState(stateId, options = {}) {
  const { duration = 500 } = options;
  const ids = ['loading', 'envelope', 'letter', 'maintenance'];

  const incoming = document.getElementById(`state-${stateId}`);
  if (!incoming) return;

  // Find currently visible state (not hidden, not exiting)
  const outgoing = ids
    .filter(id => id !== stateId)
    .map(id => document.getElementById(`state-${id}`))
    .find(el => el && !el.classList.contains('hidden') && !el.classList.contains('is-exiting'));

  // Prepare incoming — unhide but invisible, shifted up from below
  incoming.classList.remove('hidden', 'is-exiting');
  incoming.classList.add('is-entering');

  // Force reflow so transition fires
  void incoming.offsetWidth;

  if (outgoing) {
    // Exit outgoing simultaneously
    outgoing.classList.add('is-exiting');
    setTimeout(() => {
      outgoing.classList.add('hidden');
      outgoing.classList.remove('is-exiting');
    }, duration);
  }

  // Enter incoming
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

  // Apply colour palette before rendering
  _applyAirmailTheme(config.airmailTheme || 'airmail-parchment');

  // Render static skeleton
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

  // Set envelope recipient name
  const envName = document.getElementById('env-to-name');
  if (envName) {
    let displayName = (config.recipientName || config.to || '')
      .replace(/^(Dearest|Dear|To)[:,\s]+/i, '')
      .replace(/[,;:.]\\s*$/, '');
    envName.textContent = displayName.trim() || 'Kamu';
  }

  // Set postmark date
  const postmarkDate = document.getElementById('postmark-date');
  if (postmarkDate && config.date) {
    postmarkDate.textContent = config.date.toUpperCase();
  }

  // ── Handle skipTW (preview from studio section buttons) ──
  const isSkipTW = params.get('skipTW') === '1';
  const isOpenMemory = params.get('openMemory') === '1';
  const previewPage = params.get('previewPage');

  const shouldDirectToLetter = isOpenMemory || (isSkipTW && previewPage === 'page-surat');

  if (shouldDirectToLetter) {
    config._forceSkipTW = true;
    showState('letter');
    _startBackgroundPlanes(config.airmailTheme || 'airmail-parchment');
    const paper = document.getElementById('letter-paper');
    if (paper) {
      requestAnimationFrame(() => requestAnimationFrame(() => paper.classList.add('is-revealing')));
    }
    await _delay(400);
    await _typewriteLetter(config);
    return;
  }

  // ── Show Envelope ──
  await _delay(200);
  showState('envelope');
  await _waitForEnvelopeOpen(config);

  // Transition to letter
  showState('letter');

  // Small delay so letter state crossfade overlaps with envelope exit
  await _delay(300);

  // Start background planes
  _startBackgroundPlanes(config.airmailTheme || 'airmail-parchment');

  // Trigger paper rise animation
  const paper = document.getElementById('letter-paper');
  if (paper) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        paper.classList.add('is-revealing');
      });
    });
  }

  // Wait for paper to finish rising then start typewriter
  await _delay(2000);
  await _typewriteLetter(config);
}

/* ════════════════════════════════════════════════════════════
   AIRMAIL COLOUR THEME
   ════════════════════════════════════════════════════════════ */
function _applyAirmailTheme(theme) {
  const validThemes = ['airmail-parchment', 'airmail-lilac', 'airmail-sage', 'airmail-rose', 'airmail-midnight', 'airmail-bordeaux'];
  const t = validThemes.includes(theme) ? theme : 'airmail-parchment';
  if (t === 'airmail-parchment') {
    // Default — remove attribute so :root CSS applies
    document.body.removeAttribute('data-airmail-theme');
  } else {
    document.body.setAttribute('data-airmail-theme', t);
  }
}

/* ════════════════════════════════════════════════════════════
   URL TOKEN PARSING
   ════════════════════════════════════════════════════════════ */
function _getTokenFromPath() {
  const parts = window.location.pathname.split('/').filter(Boolean);
  if (parts.length === 0) return null;
  const last = parts[parts.length - 1];
  const reserved = ['index.html', 'studio', 'generator', 'admin', 'letter', 'themes', 'airmail'];
  if (reserved.includes(last.toLowerCase())) return null;
  if (last.includes('.')) return null;
  return last;
}

/* ════════════════════════════════════════════════════════════
   CONFIG NORMALIZATION (same schema as letter-project)
   ════════════════════════════════════════════════════════════ */
function _normalizeConfig(raw) {
  return {
    locale: raw.locale === 'id' || raw.locale === 'en' ? raw.locale : 'en',
    recipientName: raw.recipientName || raw.to || raw.recipient || '',
    to: raw.to || raw.recipient || 'Dear,',
    title: raw.title || '',
    from: raw.from || raw.sender || '',
    letter_body: raw.letter_body || raw.message || '',
    date: raw.date || '',
    playlist: Array.isArray(raw.playlist) ? raw.playlist : [],
    theme: raw.theme || 'blush-cream',
    show_watermark: raw.show_watermark !== false,
    is_active: raw.is_active !== false,
    salutation: raw.letterTo || raw.salutation || raw.to || 'Dear,',
    fontFamily: raw.fontFamily || 'caveat',
    fontSize: raw.fontSize || 'size-medium',
    login_password: raw.login_password || '',
    login_hint: raw.login_hint || '',
    isPremium: raw.isPremium === true || raw.is_premium === true,
    secretMediaList: _normalizeMediaList(raw),
    paperTexture: raw.paperTexture || '',
    airmailTheme: raw.airmailTheme || 'airmail-parchment',
  };
}

function _normalizeMediaList(raw) {
  if (Array.isArray(raw.secretMediaList) && raw.secretMediaList.length) {
    return raw.secretMediaList.slice(0, 10).filter(m => m && m.url);
  }
  if (raw.secretMedia || raw.secret_media) {
    return [{ url: raw.secretMedia || raw.secret_media, caption: raw.secretCaption || raw.secret_caption || '' }];
  }
  return [];
}

function _demoConfig() {
  return _normalizeConfig({
    to: 'Dear Traveler,',
    from: 'Someone Far Away',
    letter_body: 'This is a placeholder letter sent across the distance.\n\nOpen via a link with a valid token to see real content.\n\nThis template holds words that travel — the kind that cross oceans and arrive right on time.',
    date: new Date().toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase(),
    playlist: [],
    theme: 'blush-cream',
    show_watermark: true,
    secretMediaList: [
      { url: 'https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?w=600&q=80', caption: 'Us. Always. ♡' },
    ],
  });
}

/* ════════════════════════════════════════════════════════════
   TYPEWRITER SOUND ENGINE
   ════════════════════════════════════════════════════════════ */
let _typeAudioCtx;

function _playTypeSound() {
  try {
    if (!_typeAudioCtx) {
      _typeAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (_typeAudioCtx.state === 'suspended') {
      _typeAudioCtx.resume().catch(() => {});
    }

    const t = _typeAudioCtx.currentTime;
    const osc = _typeAudioCtx.createOscillator();
    const gain = _typeAudioCtx.createGain();
    const filter = _typeAudioCtx.createBiquadFilter();

    // Mechanical typewriter clack
    osc.type = 'square';
    osc.frequency.setValueAtTime(80 + Math.random() * 40, t);
    osc.frequency.exponentialRampToValueAtTime(30, t + 0.03);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2000, t);
    filter.frequency.exponentialRampToValueAtTime(300, t + 0.04);

    gain.gain.setValueAtTime(0.06, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(_typeAudioCtx.destination);

    osc.start(t);
    osc.stop(t + 0.05);
  } catch (e) { /* silent */ }
}

function _playTearSound() {
  try {
    if (!_typeAudioCtx) {
      _typeAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (_typeAudioCtx.state === 'suspended') {
      _typeAudioCtx.resume().catch(() => {});
    }

    const t = _typeAudioCtx.currentTime;
    // White noise burst (paper tear)
    const bufferSize = _typeAudioCtx.sampleRate * 0.3;
    const buffer = _typeAudioCtx.createBuffer(1, bufferSize, _typeAudioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const noise = _typeAudioCtx.createBufferSource();
    noise.buffer = buffer;

    const gain = _typeAudioCtx.createGain();
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);

    const filter = _typeAudioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 3000;
    filter.Q.value = 0.5;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(_typeAudioCtx.destination);
    noise.start(t);
    noise.stop(t + 0.3);
  } catch (e) { /* silent */ }
}

/* ════════════════════════════════════════════════════════════
   ENVELOPE — CLICK TO OPEN (Flap + Letter Pop-Up)
   ════════════════════════════════════════════════════════════ */
function _waitForEnvelopeOpen(config) {
  return new Promise(resolve => {
    const envelope = document.getElementById('airmail-envelope');
    const scene    = document.getElementById('envelope-scene');
    const tapHint  = document.getElementById('tap-hint');
    let opened = false;

    async function attemptOpen() {
      if (opened) return;

      // Check password first
      if (config.login_password && config.login_password.trim() !== '') {
        await _handleAuthentication(config);
      }

      opened = true;

      // Play music synchronously on user click
      if (window.__playMusic) window.__playMusic();

      // Hide tap hint
      if (tapHint) tapHint.style.opacity = '0';

      // Play paper tear sound
      _playTearSound();

      // Animate envelope flap open
      if (envelope) envelope.classList.add('is-opening');

      // After flap (~550ms), launch planes + fade scene simultaneously
      setTimeout(async () => {
        if (scene) scene.classList.add('is-exit');

        // Paper planes burst — resolves once safe to show letter behind them
        await _playPaperPlaneTransition(config.airmailTheme || 'airmail-parchment');

        resolve();
      }, 550);
    }

    if (envelope) {
      envelope.addEventListener('click', () => attemptOpen());
      envelope.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') attemptOpen();
      });
      envelope.addEventListener('touchend', (e) => {
        e.preventDefault();
        attemptOpen();
      }, { passive: false });
    }
  });
}


/* ════════════════════════════════════════════════════════════
   PAPER PLANE TRANSITION  (canvas-based, 60 fps)
   ════════════════════════════════════════════════════════════ */
async function _playPaperPlaneTransition(airmailTheme) {

  /* ── 1. Theme palette ─────────────────────────────────── */
  const PALETTES = {
    'airmail-parchment': { plane: '#fdf6e3', ink: '#5a3e28', s1: '#c0392b', s2: '#2c3e80' },
    'airmail-lilac':     { plane: '#f7f0fc', ink: '#4a3060', s1: '#9b59b6', s2: '#5b4a8a' },
    'airmail-sage':      { plane: '#f3faf5', ink: '#2a4a35', s1: '#3a7d54', s2: '#2a5c44' },
    'airmail-rose':      { plane: '#fdf0f3', ink: '#5a2535', s1: '#c04060', s2: '#8a3050' },
    'airmail-midnight':  { plane: '#1e293b', ink: '#8da4c4', s1: '#e11d48', s2: '#3b82f6' },
    'airmail-bordeaux':  { plane: '#2d0a14', ink: '#d4a090', s1: '#e11d48', s2: '#c084fc' }
  };
  const C = PALETTES[airmailTheme] || PALETTES['airmail-parchment'];

  /* ── 2. Full-screen canvas overlay ───────────────────── */
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;top:0;left:0;z-index:9999;pointer-events:none;';
  canvas.width  = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  const W  = canvas.width;
  const H  = canvas.height;
  const cx = W / 2;
  const cy = H / 2;
  const maxR = Math.hypot(cx, cy);

  /* ── 3. Draw one paper plane (dart silhouette) ────────
     Origin = centre of plane body, pointing RIGHT (angle=0).
     Caller rotates ctx before calling this.                */
  function drawPlaneMesh(alpha) {
    ctx.beginPath();
    ctx.moveTo(30, 0); ctx.lineTo(-22, -19); ctx.lineTo(-11, 0); ctx.closePath();
    ctx.fillStyle = C.plane; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4; ctx.globalAlpha = alpha;
    ctx.fill(); ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(30, 0); ctx.lineTo(-22, 19); ctx.lineTo(-11, 0); ctx.closePath();
    ctx.fillStyle = C.plane; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4; ctx.globalAlpha = alpha;
    ctx.fill(); ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-22, -19); ctx.lineTo(-22, 19); ctx.lineTo(-11, 0); ctx.closePath();
    ctx.fillStyle = C.ink; ctx.globalAlpha = alpha * 0.14; ctx.fill();

    ctx.beginPath();
    ctx.moveTo(30, 0); ctx.lineTo(-11, 0);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.0; ctx.globalAlpha = alpha * 0.5; ctx.stroke();


  }

  /* ── 4. Flock Plane ──────────────────────────────────── */
  class FlockPlane {
    constructor(delay) {
      // Start near bottom-left, spread out a bit
      this.x = -100 - Math.random() * 200;
      this.y = H * 0.7 + Math.random() * H * 0.5;
      
      // Target top-right roughly
      const dx = W - this.x + (Math.random() - 0.5) * 400;
      const dy = 0 - this.y + (Math.random() - 0.5) * 400;
      this.angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.4;
      
      this.speed = (Math.max(W, H) / 110) * (0.8 + Math.random() * 0.5); 
      this.turn = (Math.random() - 0.5) * 0.005; // gentle curves
      this.scale = (W < 600 ? 1.0 : 1.3) * (0.6 + Math.random() * 0.6);
      this.alpha = 1;
      this.trail = [];
      this.delay = delay;
    }

    update() {
      if (this.delay-- > 0) return;
      
      this.angle += this.turn;
      this.x += Math.cos(this.angle) * this.speed;
      this.y += Math.sin(this.angle) * this.speed;
      
      this.trail.push({x: this.x, y: this.y});
      // Shorten the trail for a cleaner look
      if (this.trail.length > 45) this.trail.shift();

      // Fade out slowly if way off screen
      if (this.x > W + 200 || this.y < -200 || this.x < -400 || this.y > H + 400) {
        this.alpha -= 0.05;
      }
    }

    draw() {
      if (this.delay > 0) return;
      
      // Elegant wind streak (soft, solid, fading tail)
      if (this.trail.length > 2) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = this.scale * 1.8;
        
        const head = this.trail[this.trail.length - 1];
        const tail = this.trail[0];
        const dx = tail.x - head.x;
        const dy = tail.y - head.y;
        
        if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
          const grad = ctx.createLinearGradient(head.x, head.y, tail.x, tail.y);
          grad.addColorStop(0, `rgba(255, 255, 255, ${this.alpha * 0.55})`);
          grad.addColorStop(1, `rgba(255, 255, 255, 0)`);
          ctx.strokeStyle = grad;
        } else {
          ctx.strokeStyle = `rgba(255, 255, 255, ${this.alpha * 0.2})`;
        }

        ctx.beginPath();
        this.trail.forEach((p, i) => {
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);
      ctx.scale(this.scale, this.scale);
      drawPlaneMesh(Math.max(0, this.alpha));
      ctx.restore();
    }

    get done() {
      return this.delay <= 0 && this.alpha <= 0;
    }
  }

  /* ── 5. Spawn entities ─────────────────────────────── */
  const planeCount = W < 600 ? 35 : 60;
  const flock = Array.from({length: planeCount}, (_, i) => {
    // Spread launch delays across ~90 frames (1.5 seconds)
    const delay = Math.floor(Math.random() * 90) + Math.floor(i * 1.5);
    return new FlockPlane(delay);
  });

  /* ── 6. RAF loop ───────────────────────────────────────── */
  return new Promise(resolveTransition => {
    let frame    = 0;
    let resolved = false;

    function tick() {
      ctx.clearRect(0, 0, W, H);

      flock.forEach(p => {
        p.update();
        p.draw();
      });

      frame++;

      // Resolve at ~2500ms (frame 150 @ 60fps) — letter rises AFTER planes cross most of the screen
      if (!resolved && frame >= 150) {
        resolved = true;
        resolveTransition();
      }

      const allDone = flock.every(p => p.done);
      if (allDone && frame > 200) {
        canvas.remove();
        return;
      }

      requestAnimationFrame(tick);
    }

    tick();
  });
}


/* ════════════════════════════════════════════════════════════
   BACKGROUND PAPER PLANES
   ════════════════════════════════════════════════════════════ */
let _bgPlanesAnimId = null;

function _startBackgroundPlanes(airmailTheme) {
  const bgCanvas = document.getElementById('bg-planes-canvas');
  const fgCanvas = document.getElementById('fg-planes-canvas');
  if (!bgCanvas) return;

  const bgCtx = bgCanvas.getContext('2d');
  const fgCtx = fgCanvas ? fgCanvas.getContext('2d') : null;
  let W = window.innerWidth;
  let H = window.innerHeight;
  
  bgCanvas.width = W; bgCanvas.height = H;
  if (fgCanvas) { fgCanvas.width = W; fgCanvas.height = H; }

  window.addEventListener('resize', () => {
    W = window.innerWidth;
    H = window.innerHeight;
    bgCanvas.width = W; bgCanvas.height = H;
    if (fgCanvas) { fgCanvas.width = W; fgCanvas.height = H; }
  });

  const PALETTES = {
    'airmail-parchment': { plane: '#fdf6e3', ink: '#5a3e28', s1: '#c0392b', s2: '#2c3e80' },
    'airmail-lilac':     { plane: '#f7f0fc', ink: '#4a3060', s1: '#9b59b6', s2: '#5b4a8a' },
    'airmail-sage':      { plane: '#f3faf5', ink: '#2a4a35', s1: '#3a7d54', s2: '#2a5c44' },
    'airmail-rose':      { plane: '#fdf0f3', ink: '#5a2535', s1: '#c04060', s2: '#8a3050' },
    'airmail-midnight':  { plane: '#1e293b', ink: '#8da4c4', s1: '#e11d48', s2: '#3b82f6' },
    'airmail-bordeaux':  { plane: '#2d0a14', ink: '#d4a090', s1: '#e11d48', s2: '#c084fc' }
  };
  const C = PALETTES[airmailTheme] || PALETTES['airmail-parchment'];

  function drawPlaneMesh(ctx, alpha) {
    ctx.beginPath();
    ctx.moveTo(30, 0); ctx.lineTo(-22, -19); ctx.lineTo(-11, 0); ctx.closePath();
    ctx.fillStyle = C.plane; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4; ctx.globalAlpha = alpha;
    ctx.fill(); ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(30, 0); ctx.lineTo(-22, 19); ctx.lineTo(-11, 0); ctx.closePath();
    ctx.fillStyle = C.plane; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4; ctx.globalAlpha = alpha;
    ctx.fill(); ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-22, -19); ctx.lineTo(-22, 19); ctx.lineTo(-11, 0); ctx.closePath();
    ctx.fillStyle = C.ink; ctx.globalAlpha = alpha * 0.14; ctx.fill();

    ctx.beginPath();
    ctx.moveTo(30, 0); ctx.lineTo(-11, 0);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.0; ctx.globalAlpha = alpha * 0.5; ctx.stroke();


  }

  class BgPlane {
    constructor(isForeground) {
      this.isForeground = isForeground;
      this.reset(true);
    }
    reset(initial = false) {
      this.scale = 0.3;
      this.speed = 0.5 + Math.random() * 0.7;
      if (this.isForeground) {
        this.scale = 0.4;
        this.speed *= 1.2;
      }
      
      let angleBase = (Math.random() - 0.5) * Math.PI * 0.5;
      if (Math.random() > 0.5) {
        angleBase += Math.PI; 
        this.x = initial ? Math.random() * W : W + 50;
      } else {
        this.x = initial ? Math.random() * W : -50;
      }
      this.y = Math.random() * H;
      this.angle = angleBase;
      this.turn = (Math.random() - 0.5) * 0.003;
      this.baseAlpha = 0.12 + Math.random() * 0.18;
      if (this.isForeground) {
        this.baseAlpha *= 1.2;
      }
      this.swayPhase = Math.random() * Math.PI * 2;
      this.swaySpeed = 0.01 + Math.random() * 0.02;
    }
    update() {
      this.angle += this.turn;
      this.swayPhase += this.swaySpeed;
      const sway = Math.sin(this.swayPhase) * 0.4;
      this.x += Math.cos(this.angle) * this.speed + Math.cos(this.angle + Math.PI/2) * sway;
      this.y += Math.sin(this.angle) * this.speed + Math.sin(this.angle + Math.PI/2) * sway;
      if (this.x < -150 || this.x > W + 150 || this.y < -150 || this.y > H + 150) {
        this.reset();
      }
    }
    draw() {
      const ctx = this.isForeground ? fgCtx : bgCtx;
      if (!ctx) return;
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);
      ctx.scale(this.scale, this.scale);
      drawPlaneMesh(ctx, this.baseAlpha);
      ctx.restore();
    }
  }

  const isMobile = window.innerWidth < 600;
  const count = isMobile ? 18 : 36; // Increased to make the screen feel populated
  const fgCount = isMobile ? 2 : 3; // Slightly more foreground planes
  
  const planes = Array.from({ length: count }, () => new BgPlane(false));
  const fgPlanes = Array.from({ length: fgCount }, () => new BgPlane(true));

  setTimeout(() => {
    bgCanvas.classList.add('is-visible');
    if (fgCanvas) fgCanvas.classList.add('is-visible');
  }, 500);

  if (_bgPlanesAnimId) cancelAnimationFrame(_bgPlanesAnimId);
  
  function tick() {
    bgCtx.clearRect(0, 0, W, H);
    if (fgCtx) fgCtx.clearRect(0, 0, W, H);
    
    planes.forEach(p => { p.update(); p.draw(); });
    fgPlanes.forEach(p => { p.update(); p.draw(); });
    
    _bgPlanesAnimId = requestAnimationFrame(tick);
  }
  tick();
}

/* ════════════════════════════════════════════════════════════
   RENDER SKELETON
   ════════════════════════════════════════════════════════════ */
function _renderLetterSkeleton(config) {
  _setText('letter-date', '');
  _setText('letter-title', '');
  _setText('letter-to', '');
  _setText('letter-from', '');
  const bodyEl = document.getElementById('letter-body');
  if (bodyEl) bodyEl.innerHTML = '';
}

/* ════════════════════════════════════════════════════════════
   TYPEWRITER ENGINE
   ════════════════════════════════════════════════════════════ */
async function _typewriteLetter(config) {
  const params = new URLSearchParams(window.location.search);
  const skipTW = params.get('skipTW') === '1' || config._forceSkipTW === true;

  if (skipTW) {
    // ── Instant Render ──
    if (config.title) _setText('letter-title', config.title);
    if (config.date) _setText('letter-date', config.date);
    if (config.salutation) _setText('letter-to', config.salutation);

    const bodyEl = document.getElementById('letter-body');
    if (bodyEl) {
      if (config.fontFamily) bodyEl.classList.add(`font-${config.fontFamily}`);
      if (config.fontSize) bodyEl.classList.add(config.fontSize);
      const raw = (config.letter_body || '').trim();
      const paragraphs = raw.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
      LetterReading.renderParagraphs(bodyEl, raw);
    }

    if (config.from) _setText('letter-from', config.from);

    const saveBtnContainer = document.getElementById('save-letter-container');
    const secretBtn = document.getElementById('btn-secret-memory');
    if (saveBtnContainer) {
      if (config.secretMediaList && config.secretMediaList.length && secretBtn) {
        secretBtn.style.display = 'inline-flex';
      }
      saveBtnContainer.style.display = 'block';
      saveBtnContainer.style.opacity = '1';
    }
    _initSecretMemory(config);

    if ((config._readerSkipped || params.get('openMemory') === '1') && config.secretMediaList && config.secretMediaList.length) {
      setTimeout(() => {
        document.getElementById('letter-end')?.scrollIntoView({ behavior: 'smooth', block: 'end' });
        if (secretBtn) secretBtn.click();
      }, 100);
    }
    return;
  }

  const typing = LetterReading.startTyping();
  try {
    // ── Typewriter Mode ──

    // 1. Type Date
    if (config.date) {
      await _typewriteSimple('letter-date', config.date, 50, true);
      await LetterReading.wait(300);
    }

    // 2. Type Salutation
    if (config.salutation) {
      await _typewriteSimple('letter-to', config.salutation, 60, true);
      await LetterReading.wait(600);
    }

    // 4. Type Body
    const bodyEl = document.getElementById('letter-body');
    if (bodyEl) {
      if (config.fontFamily) bodyEl.classList.add(`font-${config.fontFamily}`);
      if (config.fontSize) bodyEl.classList.add(config.fontSize);

      const raw = (config.letter_body || '').trim();
      const paragraphs = raw.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);

      const cursor = document.createElement('span');
      cursor.className = 'typewriter-cursor';
      cursor.setAttribute('aria-hidden', 'true');

      for (let pi = 0; pi < paragraphs.length; pi++) {
        const para = paragraphs[pi];
        const p = document.createElement('p');
        p.style.opacity = '0';
        bodyEl.appendChild(p);
        p.appendChild(cursor);

        await LetterReading.wait(150);
        p.style.transition = 'opacity 0.4s';
        p.style.opacity = '1';

        for (const ch of para) {
          const textNode = document.createTextNode(ch);
          p.insertBefore(textNode, cursor);

          // Play typewriter sound on non-space chars
          if (ch !== ' ' && ch !== '\n') _playTypeSound();

          // Smart autoscroll
          const isAtBottom = (window.innerHeight + window.scrollY) >= (document.body.offsetHeight - 120);
          if (isAtBottom) cursor.scrollIntoView({ block: 'nearest', behavior: 'auto' });

          const delay = ch === '.' || ch === ',' || ch === '!' || ch === '?'
            ? TW_CHAR_DELAY * 4
            : TW_CHAR_DELAY + (Math.random() * 12 - 6);
          await LetterReading.wait(delay);
        }
        cursor.remove();
        await LetterReading.wait(TW_PARA_PAUSE);
      }
    }

    // 5. Type Signature
    if (config.from) {
      await LetterReading.wait(800);
      await _typewriteSimple('letter-from', config.from, 100, false);
    }

    // 6. Dramatic pause
    await LetterReading.wait(1500);

    // 7. Reveal action buttons
    const saveBtnContainer = document.getElementById('save-letter-container');
    const secretBtn = document.getElementById('btn-secret-memory');

    if (saveBtnContainer) {
      if (config.secretMediaList && config.secretMediaList.length && secretBtn) {
        secretBtn.style.display = 'inline-flex';
      }
      saveBtnContainer.style.display = 'block';
      setTimeout(() => { saveBtnContainer.style.opacity = '1'; }, 50);
    }

    // 8. Init Secret Memory Modal
    _initSecretMemory(config);

    // 9. Auto-open Secret Memory
    if (config.secretMediaList && config.secretMediaList.length && secretBtn) {
      setTimeout(() => {
        document.getElementById('letter-end')?.scrollIntoView({ behavior: 'smooth', block: 'end' });
        secretBtn.click();
      }, 150);
    }
  } catch (error) {
    if (!typing.wasSkipped(error)) throw error;
    await _typewriteLetter({ ...config, _forceSkipTW: true, _readerSkipped: true });
  } finally {
    typing.finish();
  }
}

async function _typewriteSimple(elId, text, speed, withSound = false) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.style.display = '';
  el.textContent = '';

  for (const ch of text) {
    el.textContent += ch;
    if (withSound && ch !== ' ') _playTypeSound();
    await LetterReading.wait(speed);
  }
}

/* ════════════════════════════════════════════════════════════
   SECRET MEMORY MODAL
   ════════════════════════════════════════════════════════════ */
function _initSecretMemory(config) {
  const modal = document.getElementById('modal-secret-memory');
  const openBtn = document.getElementById('btn-secret-memory');
  const closeBtn = document.getElementById('btn-close-memory');
  const mediaWrap = document.getElementById('polaroid-media-wrap');
  const captionEl = document.getElementById('polaroid-caption');
  const polaroid = document.getElementById('polaroid-frame');
  const prevBtn = document.getElementById('btn-memory-prev');
  const nextBtn = document.getElementById('btn-memory-next');
  const counterEl = document.getElementById('polaroid-counter');

  const list = config.secretMediaList || [];
  if (!modal || !openBtn || list.length === 0) return;

  let currentIndex = 0;
  let openTimer = null;
  let closeTimer = null;

  function _renderSlide(idx) {
    const item = list[idx];
    if (!item) return;

    LetterVideo.stop(mediaWrap);
    mediaWrap.innerHTML = '';

    const isVideo = /\.(mp4|webm|mov|ogg)(\?.*)?$/i.test(item.url);
    if (isVideo) {
      const vid = document.createElement('video');
      vid.src = item.url;
      vid.autoplay = true; vid.loop = true; vid.muted = false; vid.playsInline = true;
      vid.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;border-radius:1px;';
      mediaWrap.appendChild(vid);
      LetterVideo.attach(vid, mediaWrap);
    } else {
      const img = document.createElement('img');
      img.src = item.url;
      img.alt = item.caption || 'Memory';
      img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;border-radius:1px;';
      mediaWrap.appendChild(img);
    }

    if (captionEl) captionEl.textContent = item.caption || '';

    if (list.length > 1 && counterEl) {
      counterEl.textContent = `${idx + 1} / ${list.length}`;
      counterEl.style.display = 'block';
    }

    const rot = idx % 2 === 0 ? '-2.5deg' : '2deg';
    if (polaroid) polaroid.style.transform = `rotate(${rot}) translateY(0) scale(1)`;
  }

  function _goTo(idx) {
    currentIndex = (idx + list.length) % list.length;
    _renderSlide(currentIndex);
  }

  function _openModal() {
    clearTimeout(openTimer);
    clearTimeout(closeTimer);
    currentIndex = 0;
    modal.style.display = 'flex';
    modal.setAttribute('aria-hidden', 'false');

    if (list.length > 1) {
      if (prevBtn) prevBtn.style.display = 'flex';
      if (nextBtn) nextBtn.style.display = 'flex';
    }

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        modal.style.background = 'rgba(20, 14, 8, 0.92)';
        modal.style.backdropFilter = 'blur(12px)';
        modal.style.webkitBackdropFilter = 'blur(12px)';
      });
    });

    openTimer = setTimeout(() => {
      if (polaroid) {
        polaroid.style.opacity = '1';
        polaroid.style.filter = 'blur(0px)';
      }
      _renderSlide(0);
    }, 120);
  }

  function _closeModal() {
    clearTimeout(openTimer);
    clearTimeout(closeTimer);
    LetterVideo.stop(mediaWrap);
    if (polaroid) {
      polaroid.style.transform = 'rotate(-2.5deg) translateY(40px) scale(0.88)';
      polaroid.style.opacity = '0';
      polaroid.style.filter = 'blur(8px)';
    }
    modal.style.background = 'rgba(20, 14, 8, 0)';
    modal.style.backdropFilter = 'blur(0px)';
    modal.style.webkitBackdropFilter = 'blur(0px)';
    if (prevBtn) prevBtn.style.display = 'none';
    if (nextBtn) nextBtn.style.display = 'none';
    if (counterEl) counterEl.style.display = 'none';

    closeTimer = setTimeout(() => {
      modal.style.display = 'none';
      modal.setAttribute('aria-hidden', 'true');
      if (mediaWrap) mediaWrap.innerHTML = '';
    }, 750);
  }

  openBtn.addEventListener('click', _openModal);
  if (closeBtn) closeBtn.addEventListener('click', _closeModal);
  if (prevBtn) prevBtn.addEventListener('click', () => _goTo(currentIndex - 1));
  if (nextBtn) nextBtn.addEventListener('click', () => _goTo(currentIndex + 1));

  modal.addEventListener('click', (e) => {
    if (e.target === modal) _closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (modal.style.display === 'none') return;
    if (e.key === 'Escape') _closeModal();
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') _goTo(currentIndex + 1);
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') _goTo(currentIndex - 1);
  });
}

/* ════════════════════════════════════════════════════════════
   DOWNLOAD / SCREENSHOT
   ════════════════════════════════════════════════════════════ */
const _THEME_BG = {
  'sage': ['#dce8da', '#c8d8c6'],
  'dusty-rose': ['#f5dada', '#ead0d0'],
  'midnight': ['#1a1f2e', '#111624'],
  'blush-cream': ['#f5e8d8', '#ecdccb'],
  'crimson': ['#1a050a', '#120308'],
  'obsidian': ['#050a07', '#0a100c'],
  'default': ['#3a2a1a', '#2e2014'],
};

function _initDownloadButton(config) {
  const btn = document.getElementById('btn-save-letter');
  if (!btn) return;

  // ── CSS INJECTION FOR ROTATE HINT ──
  if (!document.getElementById('_rotate-hint-css')) {
    const s = document.createElement('style');
    s.id = '_rotate-hint-css';
    s.textContent = `
      @keyframes _phoneRotate {
        0%   { transform: rotate(0deg); }
        35%  { transform: rotate(-90deg); }
        65%  { transform: rotate(-90deg); }
        100% { transform: rotate(0deg); }
      }
      #_rotate-overlay {
        position: fixed; inset: 0; z-index: 99999;
        display: flex; flex-direction: column;
        align-items: center; justify-content: center; gap: 24px;
        backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
        padding: 48px 36px; text-align: center;
        opacity: 0; transition: opacity 0.3s ease;
      }
      #_rotate-overlay .rh-emoji {
        font-size: 54px;
        animation: _phoneRotate 2s ease-in-out infinite;
        display: block;
      }
      #_rotate-overlay .rh-title {
        font-family: var(--font-display, 'Playfair Display', serif);
        font-size: 1.3rem; font-weight: 600;
        margin: 0 0 6px; letter-spacing: 0.01em;
      }
      #_rotate-overlay .rh-sub {
        font-family: var(--font-ui, 'DM Sans', sans-serif);
        font-size: 0.78rem; line-height: 1.65;
        margin: 0; letter-spacing: 0.02em; opacity: 0.65;
      }
      #_rotate-overlay .rh-divider {
        width: 40px; height: 2px; border-radius: 2px; opacity: 0.4;
      }
      #_rotate-overlay .rh-skip {
        font-family: var(--font-ui, 'DM Sans', sans-serif);
        font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.18em;
        padding: 10px 26px; border-radius: 30px; cursor: pointer;
        background: transparent; transition: opacity 0.2s;
      }
      #_rotate-overlay .rh-skip:hover { opacity: 0.75; }
    `;
    document.head.appendChild(s);
  }

  const _doCapture = async () => {
    let resultBlob = null;
    const originalText = btn.innerHTML;
    btn.innerHTML = 'Saving... ⏳';
    btn.style.opacity = '0.7';
    btn.style.pointerEvents = 'none';

    try {
      const targetEl = document.getElementById('letter-paper');
      const btnContainer = document.getElementById('save-letter-container');
      const scrollWrapper = document.querySelector('.letter-scroll');

      if (scrollWrapper) scrollWrapper.style.overflow = 'hidden';
      if (btnContainer) btnContainer.style.display = 'none';

      await window.LetterDownloadFlow?.waitForAssets(targetEl);

      if (window.LetterDownloadFlow?.isMobileDevice()) {
        const computedStyle = getComputedStyle(document.body);
        const bgTop = computedStyle.getPropertyValue('--bg-top').trim() || '#f0e6ef';
        const bgBottom = computedStyle.getPropertyValue('--bg-bottom').trim() || '#e8ddd5';
        const activeTheme = document.body.getAttribute('data-airmail-theme') || 'airmail-parchment';
        const isDarkTheme = ['airmail-midnight', 'airmail-bordeaux'].includes(activeTheme);
        resultBlob = await window.LetterDownloadFlow.createMobilePng(targetEl, {
          backgroundTop: bgTop,
          backgroundBottom: bgBottom,
          paperTop: isDarkTheme ? '#202439' : '#fffaf0',
          paperBottom: isDarkTheme ? '#151827' : '#eee3d2',
          borderColor: isDarkTheme ? 'rgba(220,228,247,.34)' : 'rgba(63,83,114,.30)',
          lineColor: isDarkTheme ? 'rgba(255,255,255,.05)' : 'rgba(63,83,114,.065)',
          accentColor: isDarkTheme ? 'rgba(220,228,247,.38)' : 'rgba(176,48,44,.32)'
        });
        if (btnContainer) btnContainer.style.display = 'block';
        if (scrollWrapper) scrollWrapper.style.overflow = 'auto';
        return resultBlob;
      }

      const letterCanvas = await html2canvas(targetEl, {
        scale: 2,
        useCORS: true,
        backgroundColor: null,
        onclone: (clonedDoc) => {
          // Preserve theme in cloned document
          const currentTheme = document.body.getAttribute('data-airmail-theme');
          if (currentTheme) {
            clonedDoc.body.setAttribute('data-airmail-theme', currentTheme);
            clonedDoc.documentElement.setAttribute('data-airmail-theme', currentTheme);
          }

          const paper = clonedDoc.getElementById('letter-paper');
          if (paper) {
            paper.style.animation = 'none';
            paper.style.filter = 'none';
            paper.style.transform = 'none';
            paper.style.opacity = '1';
          }

          // CRITICAL for iOS: Remove SVG animations and path drawing that crash html2canvas
          clonedDoc.querySelectorAll('svg, svg path, svg circle, svg text, svg polygon').forEach(el => {
            el.style.animation = 'none';
            el.style.strokeDashoffset = '0';
            el.style.strokeDasharray = 'none';
            el.style.opacity = '1';
            el.style.transform = 'none';
          });
        }
      });

      if (btnContainer) btnContainer.style.display = 'block';
      if (scrollWrapper) scrollWrapper.style.overflow = 'auto';

      const STORY_W = 1080;
      const STORY_H = 1920;
      const PADDING = 80;

      const story = document.createElement('canvas');
      story.width = STORY_W;
      story.height = STORY_H;
      const ctx = story.getContext('2d');

      // Desk-colored background
      const computedStyle = getComputedStyle(document.body);
      const bgTop = computedStyle.getPropertyValue('--bg-top').trim() || '#f0e6ef';
      const bgBot = computedStyle.getPropertyValue('--bg-bottom').trim() || '#e8ddd5';
      const grad = ctx.createLinearGradient(0, 0, 0, STORY_H);
      grad.addColorStop(0, bgTop);
      grad.addColorStop(0.5, bgBot);
      grad.addColorStop(1, bgTop);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, STORY_W, STORY_H);

      const maxW = STORY_W - PADDING * 2;
      const maxH = STORY_H - PADDING * 2;
      const scale = Math.min(maxW / letterCanvas.width, maxH / letterCanvas.height, 1);
      const drawW = Math.round(letterCanvas.width * scale);
      const drawH = Math.round(letterCanvas.height * scale);
      const drawX = Math.round((STORY_W - drawW) / 2);
      const drawY = Math.round((STORY_H - drawH) / 2);

      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.4)';
      ctx.shadowBlur = 48;
      ctx.shadowOffsetY = 12;
      ctx.fillStyle = 'rgba(0,0,0,0.01)';
      ctx.fillRect(drawX, drawY, drawW, drawH);
      ctx.restore();

      ctx.drawImage(letterCanvas, drawX, drawY, drawW, drawH);

      resultBlob = await new Promise(resolve => {
        story.toBlob((blob) => {
          if (!blob) { resolve(null); return; }
          resolve(blob);
        }, 'image/png');
      });

      letterCanvas.width = 0; letterCanvas.height = 0;
      story.width = 0; story.height = 0;

    } catch (e) {
      console.error('Screenshot failed:', e);
      const btnContainer = document.getElementById('save-letter-container');
      const scrollWrapper = document.querySelector('.letter-scroll');
      if (btnContainer) btnContainer.style.display = 'block';
      if (scrollWrapper) scrollWrapper.style.overflow = 'auto';
      throw e;
    } finally {
      btn.innerHTML = originalText;
      btn.style.opacity = '1';
      btn.style.pointerEvents = 'auto';
    }
    return resultBlob;
  };

  btn.addEventListener('click', async () => {
    if (typeof html2canvas === 'undefined') {
      alert('System is loading... please try again in a moment.');
      return;
    }

    if (!window.LetterDownloadFlow) {
      alert('Fitur simpan PNG belum siap. Muat ulang halaman lalu coba kembali.');
      return;
    }
    const safeName = (config.recipientName || config.to || 'Kamu').replace(/[^a-zA-Z0-9]/g, '_');
    window.LetterDownloadFlow.run({ button: btn, filename: `Airmail_Untuk_${safeName}.png`, createBlob: _doCapture });
    return;

    // Already landscape → langsung capture tanpa modal
    if (window.innerWidth > window.innerHeight) {
      await _doCapture();
      return;
    }

    // ── Build modal overlay ───────────────────────────────────────
    const accent = '#c0392b';
    const bg = 'rgba(253, 250, 245, 0.96)';
    const textColor = '#1a1610';

    const overlay = document.createElement('div');
    overlay.id = '_rotate-overlay';
    overlay.style.background = bg;
    overlay.innerHTML = `
      <span class="rh-emoji">📱</span>
      <div>
        <p class="rh-title" style="color:${textColor};">Untuk hasil terbaik,<br>miringkan HP kamu dulu 🔁</p>
        <p class="rh-sub" style="color:${textColor};">Surat tampil lebih lebar &amp; proporsional saat landscape ✨<br>Pastikan <em>rotation lock</em> tidak aktif.</p>
      </div>
      <div class="rh-divider" style="background:${accent};"></div>
      <button class="rh-skip" id="_rotate-skip"
        style="border:1px solid ${accent}; color:${accent};">
        Tetap Simpan (Portrait)
      </button>
    `;
    document.body.appendChild(overlay);
    // Fade in
    requestAnimationFrame(() => requestAnimationFrame(() => { overlay.style.opacity = '1'; }));

    let done = false;

    const closeModal = () => {
      overlay.style.opacity = '0';
      setTimeout(() => overlay.remove(), 320);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onOrient);
    };

    const trigger = async () => {
      if (done) return;
      done = true;
      closeModal();
      // Tunggu sebentar agar layout selesai rotate sebelum capture
      await new Promise(r => setTimeout(r, 350));
      await _doCapture();
    };

    // Auto-detect rotate
    const onResize = () => {
      if (window.innerWidth > window.innerHeight) trigger();
    };
    const onOrient = () => {
      // orientationchange butuh delay kecil agar innerWidth sudah update
      setTimeout(() => { if (window.innerWidth > window.innerHeight) trigger(); }, 150);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onOrient);

    // Fallback button
    document.getElementById('_rotate-skip').addEventListener('click', () => {
      if (done) return;
      done = true;
      closeModal();
      _doCapture();
    });
  });
}

/* ════════════════════════════════════════════════════════════
   MUSIC PLAYER FAB
   (icon only, no track title)
   ════════════════════════════════════════════════════════════ */
const _audioEl = () => document.getElementById('audio-player');

function _initMusicPlayer(config) {
  const audio = _audioEl();
  if (!audio) return;

  const playlist = config.playlist || [];
  if (playlist.length === 0) return;
  audio.loop = playlist.length === 1;

  let trackIdx = 0;
  let playing   = false;

  const fab = document.createElement('button');
  fab.id = 'music-player-fab';
  fab.setAttribute('aria-label', 'Toggle music');
  fab.innerHTML = `<span id="music-fab-icon">♪</span><div class="music-slash"></div>`;
  document.body.appendChild(fab);

  const iconEl = fab.querySelector('#music-fab-icon');

  const setTrack = (idx) => {
    trackIdx = idx;
    const t = playlist[idx];
    audio.src = t.src || t.url || t;
    audio.volume = 0.2; 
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
   PASSWORD AUTHENTICATION
   ════════════════════════════════════════════════════════════ */
function _handleAuthentication(config) {
  const params = new URLSearchParams(window.location.search);
  const skipAuth = params.get('skipAuth') === '1';

  const gateEl = document.getElementById('password-gate');
  const passInput = document.getElementById('gate-password-input');
  const verifyBtn = document.getElementById('btn-gate-verify');
  const hintContainer = document.getElementById('gate-hint-container');
  const hintText = document.getElementById('gate-hint-text');
  const errorEl = document.getElementById('gate-error');

  if (skipAuth || !config.login_password || config.login_password.trim() === '') {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    gateEl.classList.remove('hidden');
    gateEl.style.opacity = '0';
    gateEl.style.display = 'flex';

    void gateEl.offsetWidth;
    gateEl.style.opacity = '1';

    if (config.login_hint) {
      hintText.textContent = config.login_hint;
      hintContainer.classList.remove('hidden');
    }

    verifyBtn.addEventListener('click', () => {
      const inputPass = passInput.value.trim().toLowerCase();
      const actualPass = config.login_password.trim().toLowerCase();
      const card = gateEl.querySelector('.gate-card');

      if (inputPass === actualPass) {
        gateEl.style.opacity = '0';
        setTimeout(() => {
          gateEl.classList.add('hidden');
          resolve();
        }, 700);
      } else {
        errorEl.classList.remove('hidden');
        passInput.value = '';
        passInput.focus();
        card.classList.remove('gate-shake');
        void card.offsetWidth;
        card.classList.add('gate-shake');
        if (window.navigator && window.navigator.vibrate) {
          window.navigator.vibrate(50);
        }
      }
    });

    passInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') verifyBtn.click();
    });
  });
}

/* ════════════════════════════════════════════════════════════
   HELPERS
   ════════════════════════════════════════════════════════════ */
function _setText(id, text) {
  const el = document.getElementById(id);
  if (!el) return;
  if (text) {
    el.textContent = text;
    el.style.display = '';
  } else {
    el.textContent = '';
    el.style.display = 'none';
  }
}

function _delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
