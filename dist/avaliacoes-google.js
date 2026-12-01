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
    const canAutoplay = typeof list.animate === 'function' && 'IntersectionObserver' in window;
    const pixelsPerMillisecond = 0.026;
    let inView = false;
    let hovered = matchMedia('(any-hover: hover)').matches && viewport.matches(':hover');
    let touching = false;
    let touchResumeTimer = 0;
    let animation = null;
    let animationDistance = 0;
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

    function startMotion() {
      const loops = maxOffset >= cardStep;

      if (loops) {
        const travelled = viewport.scrollLeft;
        const passedCards = Math.floor(travelled / cardStep);
        for (let index = 0; index < passedCards; index += 1) {
          list.append(list.firstElementChild);
        }
        if (passedCards) viewport.scrollLeft = travelled - passedCards * cardStep;
      }

      const start = viewport.scrollLeft;
      if (!loops && ((direction === 1 && start >= maxOffset) || (direction === -1 && start <= 0))) {
        direction *= -1;
      }
      const end = loops ? cardStep : (direction === 1 ? maxOffset : 0);
      animationDistance = end - start;
      const cycle = list.animate([
        { transform: 'translate3d(0, 0, 0)' },
        { transform: `translate3d(${-animationDistance}px, 0, 0)` },
      ], { duration: Math.abs(animationDistance) / pixelsPerMillisecond, fill: 'forwards' });
      animation = cycle;

      cycle.onfinish = () => {
        if (animation !== cycle) return;
        animation = null;
        cycle.cancel();

        if (loops) {
          list.append(list.firstElementChild);
          viewport.scrollLeft = 0;
        } else {
          viewport.scrollLeft = end;
          direction *= -1;
        }
        syncMotion();
      };
    }

    function stopMotion() {
      if (!animation) return;
      const progress = animation.effect.getComputedTiming().progress ?? 0;
      const position = viewport.scrollLeft + animationDistance * progress;
      animation.cancel();
      animation = null;
      viewport.scrollLeft = position;
    }

    function syncMotion() {
      const keyboardFocus = viewport.matches(':focus-visible') || viewport.querySelector(':focus-visible');
      const moving = inView && maxOffset > 1 && cardStep > 0 && !motion.matches
        && !document.hidden && !hovered && !touching && !keyboardFocus && !dialog?.open;
      if (!moving) stopMotion();
      else if (!animation) startMotion();
    }

    function measure() {
      stopMotion();
      const [first, second] = list.children;
      cardStep = second ? second.getBoundingClientRect().left - first.getBoundingClientRect().left : 0;
      maxOffset = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
      viewport.tabIndex = maxOffset > 1 && cardStep > 0 ? 0 : -1;
      for (const { quote, button } of expandableReviews) {
        button.hidden = quote.scrollHeight <= quote.clientHeight + 1;
      }
      if (maxOffset >= cardStep) direction = 1;
      syncMotion();
    }

    function updateHover(event) {
      if (event.pointerType !== 'mouse') return;
      hovered = event.type === 'pointerenter';
      syncMotion();
    }

    function updateTouch(event) {
      const hasTouch = Array.from(event.touches).some(touch => viewport.contains(touch.target));
      if (hasTouch) {
        clearTimeout(touchResumeTimer);
        touchResumeTimer = 0;
        touching = true;
        syncMotion();
      } else if (touching) {
        resumeAfterTouch();
      }
    }

    function resumeAfterTouch() {
      // Let a swipe finish scrolling before resuming the animation.
      clearTimeout(touchResumeTimer);
      touchResumeTimer = setTimeout(() => {
        touchResumeTimer = 0;
        touching = false;
        syncMotion();
      }, 160);
    }

    for (const event of ['pointerenter', 'pointerleave']) viewport.addEventListener(event, updateHover);
    for (const event of ['touchstart', 'touchend', 'touchcancel']) viewport.addEventListener(event, updateTouch, { passive: true });
    viewport.addEventListener('scroll', () => { if (touchResumeTimer) resumeAfterTouch(); }, { passive: true });
    viewport.addEventListener('focusin', syncMotion);
    viewport.addEventListener('focusout', () => queueMicrotask(syncMotion));
    addEventListener('resize', measure, { passive: true });
    document.addEventListener('visibilitychange', syncMotion);
    motion.addEventListener?.('change', measure);

    if (canAutoplay) {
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
