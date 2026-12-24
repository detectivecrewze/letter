/* Shared controls for the four Letter gift renderers. */
(function (global) {
  let activeTyping = null;

  function startTyping() {
    const skipped = new Error('Letter typing skipped');
    let skipRequested = false;
    let timer = null;
    let rejectWait = null;
    const button = document.createElement('button');
    button.id = 'btn-skip-letter';
    button.type = 'button';
    button.textContent = 'Skip';
    button.setAttribute('aria-label', global.LetterI18n?.get() === 'id'
      ? 'Tampilkan seluruh isi surat' : 'Show the full letter');
    button.setAttribute('aria-controls', 'letter-body');
    button.setAttribute('data-html2canvas-ignore', 'true');
    Object.assign(button.style, {
      display: 'block', position: 'relative', zIndex: '1',
      minWidth: '64px', minHeight: '44px', margin: '24px auto 0',
      padding: '8px 12px', border: '0', background: 'transparent',
      color: 'var(--ink-primary, var(--text, #382a24))',
      font: '600 22px/1.2 Caveat, cursive', textDecoration: 'underline',
      textUnderlineOffset: '5px', cursor: 'pointer',
    });
    button.addEventListener('click', () => {
      if (skipRequested) return;
      skipRequested = true;
      button.disabled = true;
      button.remove();
      clearTimeout(timer);
      if (rejectWait) rejectWait(skipped);
    });
    const paper = document.getElementById('letter-paper');
    const footer = paper?.querySelector('.letter-footer');
    if (footer) footer.after(button);
    else paper?.appendChild(button);

    const session = {
      wait(ms) {
        if (skipRequested) return Promise.reject(skipped);
        return new Promise((resolve, reject) => {
          rejectWait = reject;
          timer = setTimeout(() => { rejectWait = null; resolve(); }, ms);
        });
      },
      wasSkipped(error) { return error === skipped; },
      finish() {
        clearTimeout(timer);
        button.remove();
        if (activeTyping === session) activeTyping = null;
      },
    };
    activeTyping = session;
    return session;
  }

  function wait(ms) {
    return activeTyping ? activeTyping.wait(ms) : new Promise(resolve => setTimeout(resolve, ms));
  }

  // Keep customer text literal, including apostrophes, <, &, and line breaks.
  function renderParagraphs(container, text) {
    const paragraphs = String(text || '').trim().split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
    container.replaceChildren(...paragraphs.map(paragraph => {
      const p = document.createElement('p');
      paragraph.split('\n').forEach((line, index) => {
        if (index) p.appendChild(document.createElement('br'));
        p.appendChild(document.createTextNode(line));
      });
      return p;
    }));
  }

  global.LetterReading = { startTyping, wait, renderParagraphs };
})(window);
