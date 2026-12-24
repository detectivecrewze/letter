/* Sound controls shared by the four Letter memory-video renderers. */
(function (global) {
  const players = new WeakMap();

  function stop(container) {
    const state = container && players.get(container);
    if (!state?.session) return;
    state.session.dispose();
    state.session = null;
  }

  function attach(video, container) {
    stop(container);
    let state = players.get(container);
    if (!state) {
      state = { muted: false, volume: 1, session: null };
      players.set(container, state);
    }
    const isId = global.LetterI18n?.get() === 'id';
    let disposed = false;
    let playing = false;
    let musicHeld = false;
    let resumeMusic = false;
    video.controls = true;
    video.defaultMuted = false;
    video.muted = state.muted;
    video.volume = state.volume;
    video.playsInline = true;
    video.preload = 'metadata';
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';

    const soundButton = document.createElement('button');
    soundButton.type = 'button';
    soundButton.dataset.videoSound = '';
    Object.assign(soundButton.style, {
      position: 'absolute', top: '8px', right: '8px', zIndex: '3', minHeight: '44px',
      maxWidth: 'calc(100% - 16px)', padding: '8px 12px', borderRadius: '22px',
      border: '1px solid rgba(255,255,255,.3)', background: 'rgba(20,16,14,.8)',
      color: '#fff', font: '600 12px/1.3 system-ui, sans-serif', cursor: 'pointer',
    });
    const playButton = document.createElement('button');
    playButton.type = 'button';
    playButton.dataset.videoPlay = '';
    playButton.textContent = isId ? 'Putar video' : 'Play video';
    playButton.setAttribute('aria-label', isId ? 'Putar video dengan pilihan suara ini' : 'Play video with the selected sound setting');
    Object.assign(playButton.style, {
      position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)',
      zIndex: '3', minHeight: '44px', maxWidth: 'calc(100% - 24px)', padding: '12px 20px',
      border: '1px solid rgba(255,255,255,.5)', borderRadius: '24px',
      background: 'rgba(20,16,14,.85)', color: '#fff',
      font: '600 13px/1.4 system-ui, sans-serif', whiteSpace: 'nowrap', cursor: 'pointer',
    });
    playButton.hidden = true;
    container.append(soundButton, playButton);

    function releaseMusic() {
      if (!musicHeld) return;
      musicHeld = false;
      const shouldResume = resumeMusic;
      resumeMusic = false;
      if (shouldResume) global.__playMusic?.();
    }
    function syncMusic() {
      const audible = playing && !video.paused && !video.muted && video.volume > 0;
      if (audible && !musicHeld) {
        musicHeld = true;
        resumeMusic = Boolean(global.__pauseMusic?.());
      } else if (!audible) releaseMusic();
    }
    function syncSound() {
      const muted = video.muted || video.volume === 0;
      state.muted = muted;
      state.volume = video.volume;
      soundButton.textContent = muted ? (isId ? 'Aktifkan suara' : 'Unmute video') : (isId ? 'Bisukan video' : 'Mute video');
      soundButton.setAttribute('aria-pressed', String(muted));
      soundButton.setAttribute('aria-label', soundButton.textContent);
      syncMusic();
    }
    function onPlaying() {
      playing = true;
      playButton.hidden = true;
      syncMusic();
    }
    function onPause() {
      playing = false;
      releaseMusic();
    }
    function stopGalleryGesture(event) { event.stopPropagation(); }
    function onVideoKey(event) {
      if (event.key.startsWith('Arrow')) event.stopPropagation();
    }
    async function tryPlay() {
      try {
        await video.play();
      } catch (_) {
        if (!disposed) playButton.hidden = !video.paused;
      }
    }
    soundButton.addEventListener('click', () => {
      if (video.muted || video.volume === 0) {
        video.muted = false;
        if (video.volume === 0) video.volume = 1;
      } else video.muted = true;
      syncSound();
    });
    playButton.addEventListener('click', tryPlay);
    video.addEventListener('volumechange', syncSound);
    video.addEventListener('playing', onPlaying);
    video.addEventListener('pause', onPause);
    video.addEventListener('ended', onPause);
    video.addEventListener('keydown', onVideoKey);
    container.addEventListener('touchstart', stopGalleryGesture, { passive: true });
    container.addEventListener('touchend', stopGalleryGesture, { passive: true });
    state.session = {
      dispose() {
        disposed = true;
        state.muted = video.muted || video.volume === 0;
        state.volume = video.volume;
        video.removeEventListener('volumechange', syncSound);
        video.removeEventListener('playing', onPlaying);
        video.removeEventListener('pause', onPause);
        video.removeEventListener('ended', onPause);
        video.removeEventListener('keydown', onVideoKey);
        container.removeEventListener('touchstart', stopGalleryGesture);
        container.removeEventListener('touchend', stopGalleryGesture);
        video.pause();
        releaseMusic();
        soundButton.remove();
        playButton.remove();
      },
    };
    syncSound();
    tryPlay(); // Never silently fall back to muted autoplay.
  }

  global.LetterVideo = { attach, stop };
})(window);
