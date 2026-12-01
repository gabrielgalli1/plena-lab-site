(() => {
  const section = document.querySelector('[data-google-reviews]');
  if (!section) return;
  const list = section.querySelector('[data-review-list]');
  if (!list.children.length) return;

  function initializeMarquee() {
    const viewport = section.querySelector('[data-review-viewport]');
    const dialog = section.querySelector('[data-review-dialog]');
    const expandableReviews = [];
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const canObserve = 'IntersectionObserver' in window;
    let inView = false;
    let hovered = matchMedia('(any-hover: hover)').matches && viewport.matches(':hover');
    let touching = false;
    let frame = 0;
    let previousTime = null;
    let offset = 0;
    let lastPixel = 0;
    let cardStep = 0;
    let maxOffset = 0;
    let direction = 1;

    if (typeof dialog?.showModal === 'function') {
      const title = dialog.querySelector('h3');
      const fullQuote = dialog.querySelector('blockquote');

      for (const card of list.children) {
        const quote = card.querySelector('blockquote');
        const credit = card.querySelector('.google-review-credit');
        const author = credit?.querySelector('.google-review-author');
        if (!quote || !author) continue;

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'google-review-read';
        button.textContent = 'Ler completo';
        button.hidden = true;
        button.setAttribute('aria-label', `Ler depoimento completo de ${author.textContent.trim()}`);
        button.setAttribute('aria-haspopup', 'dialog');
        button.addEventListener('click', () => {
          title.textContent = author.textContent;
          fullQuote.textContent = quote.textContent;
          dialog.showModal();
          syncMotion();
        });
        credit.append(button);
        card.classList.add('google-review-card--compact');
        expandableReviews.push({ quote, button });
      }

      dialog.addEventListener('close', () => {
        hovered = matchMedia('(any-hover: hover)').matches && viewport.matches(':hover');
        syncMotion();
      });
    }

    function roll(time) {
      const elapsed = previousTime === null ? 0 : Math.min(time - previousTime, 50);
      previousTime = time;
      offset += direction * elapsed * 0.026;

      if (maxOffset >= cardStep) {
        if (offset >= cardStep) {
          list.append(list.firstElementChild);
          offset -= cardStep;
        }
      } else if (offset >= maxOffset || offset <= 0) {
        direction = offset >= maxOffset ? -1 : 1;
        offset = Math.max(0, Math.min(offset, maxOffset));
      }

      const pixel = Math.round(offset);
      if (pixel !== lastPixel) {
        viewport.scrollLeft = pixel;
        lastPixel = pixel;
      }
      frame = requestAnimationFrame(roll);
    }

    function syncMotion() {
      const keyboardFocus = viewport.matches(':focus-visible') || viewport.querySelector(':focus-visible');
      const moving = inView && maxOffset > 1 && cardStep > 0 && !motion.matches
        && !document.hidden && !hovered && !touching && !keyboardFocus && !dialog?.open;
      if (!moving && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      } else if (moving && !frame) {
        offset = lastPixel = viewport.scrollLeft;
        previousTime = null;
        frame = requestAnimationFrame(roll);
      }
    }

    function measure() {
      const [first, second] = list.children;
      cardStep = second ? second.getBoundingClientRect().left - first.getBoundingClientRect().left : 0;
      maxOffset = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
      viewport.tabIndex = maxOffset > 1 && cardStep > 0 ? 0 : -1;
      for (const { quote, button } of expandableReviews) {
        button.hidden = quote.scrollHeight <= quote.clientHeight + 1;
      }
      offset = lastPixel = viewport.scrollLeft;
      if (maxOffset >= cardStep) direction = 1;
      syncMotion();
    }

    function updateHover(event) {
      if (event.pointerType !== 'mouse') return;
      hovered = event.type === 'pointerenter';
      syncMotion();
    }

    function updateTouch(event) {
      touching = Array.from(event.touches).some(touch => viewport.contains(touch.target));
      syncMotion();
    }

    for (const event of ['pointerenter', 'pointerleave']) viewport.addEventListener(event, updateHover);
    for (const event of ['touchstart', 'touchend', 'touchcancel']) viewport.addEventListener(event, updateTouch, { passive: true });
    viewport.addEventListener('focusin', syncMotion);
    viewport.addEventListener('focusout', () => queueMicrotask(syncMotion));
    addEventListener('resize', measure, { passive: true });
    document.addEventListener('visibilitychange', syncMotion);
    motion.addEventListener?.('change', measure);

    if (canObserve) {
      const visibility = new IntersectionObserver(([entry]) => {
        inView = entry.intersectionRatio >= 0.2;
        syncMotion();
      }, { threshold: 0.2 });
      visibility.observe(viewport);
    }
    measure();
    if (expandableReviews.length) document.fonts?.ready.then(measure);
  }

  initializeMarquee();
})();
