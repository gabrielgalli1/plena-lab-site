const header=document.querySelector('[data-header]');
const menuButton=document.querySelector('.menu-trigger');
const mobilePanel=document.querySelector('.mobile-panel');
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const reducedMotion = motionPreference.matches;
const canObserve = 'IntersectionObserver' in window;
const updateHeader=()=>header?.classList.toggle('is-scrolled',scrollY>12);
addEventListener('scroll',updateHeader,{passive:true});updateHeader();
if (header && menuButton && mobilePanel) {
  const mobileNavigation = matchMedia('(max-width: 880px)');
  const isMenuOpen = () => menuButton.getAttribute('aria-expanded') === 'true';

  function setMenu(open) {
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    mobilePanel.classList.toggle('is-open', open);
    mobilePanel.setAttribute('aria-hidden', String(!open));
    mobilePanel.toggleAttribute('inert', !open);
    document.body.classList.toggle('menu-open', open);
  }

  menuButton.addEventListener('click', () => setMenu(!isMenuOpen()));
  mobilePanel.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setMenu(false)));
  mobileNavigation.addEventListener('change', event => {
    if (!event.matches && isMenuOpen()) setMenu(false);
  });

  function dismissOutsideHeader(event) {
    if (isMenuOpen() && !header.contains(event.target)) setMenu(false);
  }

  document.addEventListener('click', dismissOutsideHeader);
  document.addEventListener('focusin', dismissOutsideHeader);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !isMenuOpen()) return;
    setMenu(false);
    menuButton.focus();
  });
}
const current=(location.pathname.split('/').pop()||'index.html').toLowerCase();
document.querySelectorAll('.desktop-nav a,.mobile-panel nav a').forEach(a=>{if((a.getAttribute('href')||'').toLowerCase()===current)a.setAttribute('aria-current','page')});
if(!reducedMotion&&canObserve){const revealObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('is-visible');revealObserver.unobserve(entry.target)}}),{threshold:.12});document.querySelectorAll('.reveal').forEach(el=>revealObserver.observe(el))}else{document.querySelectorAll('.reveal').forEach(el=>el.classList.add('is-visible'))}

const footerMascot = document.querySelector('.footer-mascot img');
if (footerMascot && canObserve && !reducedMotion) {
  let mascotInView = false;
  let decodedMascot;
  const mascotObserver = new IntersectionObserver(async ([entry], observer) => {
    mascotInView = entry.intersectionRatio >= 0.3;
    if (!mascotInView) return;

    decodedMascot ??= footerMascot.decode?.().catch(() => {});
    await decodedMascot;
    if (!mascotInView) return;

    observer.disconnect();
    if (motionPreference.matches) footerMascot.classList.remove('is-mascot-waiting');
    else footerMascot.classList.replace('is-mascot-waiting', 'is-mascot-entering');
  }, { threshold: 0.3 });
  footerMascot.classList.add('is-mascot-waiting');
  mascotObserver.observe(footerMascot);
}

const heroFacts = document.querySelector('.hero-facts');
if (heroFacts && canObserve) {
  let factsInView = false;
  const syncHeroPulses = () => heroFacts.classList.toggle('is-pulsing', factsInView && !document.hidden);
  const observer = new IntersectionObserver(([entry]) => {
    factsInView = entry.intersectionRatio >= 0.1;
    syncHeroPulses();
  }, { threshold: 0.1 });
  observer.observe(heroFacts);
  document.addEventListener('visibilitychange', syncHeroPulses);
}

const story = document.querySelector('[data-beaker-frames]');
const canvas = story?.querySelector('[data-beaker-canvas]');
if (canvas && canObserve && typeof Image.prototype.decode === 'function') {
  const sticky = story.querySelector('.story-sticky');
  const highlights = [...story.querySelectorAll('.story-highlight')];
  const progressMarks = [...story.querySelectorAll('.story-progress span')];
  const framesPerStrip = 4;
  const stripCount = 12;
  const frameCount = framesPerStrip * stripCount;
  const strips = new Map();
  let drawing;
  let loadingFailed = false;
  let inView = false;
  let stickyMetrics;
  let currentFrame = -1;
  let currentHighlight = -1;
  let frameRequest = 0;

  function drawBeaker() {
    frameRequest = 0;
    if (!inView || motionPreference.matches) return;
    stickyMetrics ??= {
      height: sticky.getBoundingClientRect().height,
      top: parseFloat(getComputedStyle(sticky).top) || 0,
    };
    const bounds = story.getBoundingClientRect();
    const travel = Math.max(1, bounds.height - stickyMetrics.height);
    const progress = Math.max(0, Math.min(1, (stickyMetrics.top - bounds.top) / travel));
    const highlight = Math.min(highlights.length - 1, Math.floor(progress * highlights.length));
    if (highlight !== currentHighlight) {
      currentHighlight = highlight;
      highlights.forEach((item, index) => item.classList.toggle('is-current', index === highlight));
      progressMarks.forEach((mark, index) => mark.classList.toggle('is-current', index === highlight));
    }
    const frame = Math.round(progress * frameCount) % frameCount;
    if (frame === currentFrame) return;
    const stripIndex = Math.floor(frame / framesPerStrip);
    const strip = strips.get(stripIndex);
    if (!strip) {
      loadBeakerStrip(stripIndex);
      return;
    }
    loadBeakerStrip(stripIndex + 1);
    loadBeakerStrip(stripIndex - 1);
    currentFrame = frame;
    const { width, height } = canvas;
    const x = (frame % framesPerStrip) * width;
    drawing.drawImage(strip, x, 0, width, height, 0, 0, width, height);
    if (canvas.hidden) {
      canvas.hidden = false;
      story.classList.add('is-beaker-ready');
    }
  }

  function loadBeakerStrip(index) {
    if (index < 0 || index >= stripCount || strips.has(index) || loadingFailed || motionPreference.matches) return;
    const image = new Image();
    strips.set(index, null);
    image.decoding = 'async';
    image.src = story.dataset.beakerFrames + (index + 1) + '.webp';
    image.decode().then(() => {
      if (image.naturalWidth !== canvas.width * framesPerStrip || image.naturalHeight !== canvas.height) {
        keepBeakerPoster();
        return;
      }
      strips.set(index, image);
      requestBeakerFrame();
    }, keepBeakerPoster);
  }

  function requestBeakerFrame() {
    if (!inView || frameRequest || motionPreference.matches) return;
    frameRequest = requestAnimationFrame(drawBeaker);
  }

  function invalidateStickyMetrics() {
    stickyMetrics = undefined;
    requestBeakerFrame();
  }

  const stickyResize = 'ResizeObserver' in window ? new ResizeObserver(invalidateStickyMetrics) : null;
  const preloadObserver = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting || motionPreference.matches) return;
    preloadObserver.disconnect();
    loadBeakerStrip(0);
  }, { rootMargin: '160px 0px' });

  const visibilityObserver = new IntersectionObserver(([entry]) => {
    if (motionPreference.matches || loadingFailed) return;
    inView = entry.isIntersecting;
    requestBeakerFrame();
  });

  function stopBeakerMotion() {
    preloadObserver.disconnect();
    visibilityObserver.disconnect();
    stickyResize?.disconnect();
    inView = false;
    stickyMetrics = undefined;
    if (frameRequest) cancelAnimationFrame(frameRequest);
    frameRequest = 0;
    currentFrame = -1;
    canvas.hidden = true;
    story.classList.remove('is-beaker-interactive', 'is-beaker-ready');
  }

  function syncBeakerMotion() {
    if (motionPreference.matches || loadingFailed) {
      stopBeakerMotion();
      return;
    }
    if (!drawing) {
      drawing = canvas.getContext('2d');
      if (!drawing) return;
      drawing.globalCompositeOperation = 'copy';
    }
    story.classList.add('is-beaker-interactive');
    if (!strips.has(0)) preloadObserver.observe(story);
    visibilityObserver.observe(story);
    stickyResize?.observe(sticky);
  }

  function keepBeakerPoster() {
    loadingFailed = true;
    stopBeakerMotion();
  }

  motionPreference.addEventListener?.('change', syncBeakerMotion);
  syncBeakerMotion();
  addEventListener('scroll', requestBeakerFrame, { passive: true });
  addEventListener('resize', invalidateStickyMetrics, { passive: true });
}

const homeEntrances = document.querySelectorAll('[data-home-entrance]');
if (homeEntrances.length && !reducedMotion && canObserve) {
  const entranceObserver = new IntersectionObserver(entries => {
    for (const { target, intersectionRatio } of entries) {
      if (intersectionRatio < 0.5) continue;
      entranceObserver.unobserve(target);
      target.classList.replace('is-entrance-pending', 'is-entering');
    }
  }, { rootMargin: '0px 0px -72px 0px', threshold: 0.5 });

  for (const target of homeEntrances) {
    target.classList.add('is-entrance-pending');
    entranceObserver.observe(target);
    target.addEventListener('focusin', () => {
      entranceObserver.unobserve(target);
      target.classList.remove('is-entrance-pending', 'is-entering');
    }, { once: true });
  }

  motionPreference.addEventListener?.('change', event => {
    if (!event.matches) return;
    entranceObserver.disconnect();
    for (const target of homeEntrances) {
      target.classList.remove('is-entrance-pending', 'is-entering');
    }
  });
}

const portfolioRows = [...document.querySelectorAll('#portfolio .category-row')];
if (portfolioRows.length && !reducedMotion && canObserve) {
  let portfolioObserver;
  let activePortfolioRow;

  function observePortfolioCenter() {
    portfolioObserver?.disconnect();
    const middle = Math.floor(innerHeight / 2);
    const belowCenter = Math.max(0, innerHeight - middle - 1);
    const atCenter = new Set();

    portfolioObserver = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) atCenter.add(target);
        else atCenter.delete(target);
      }
      const row = portfolioRows.find(item => atCenter.has(item));
      if (row === activePortfolioRow) return;
      activePortfolioRow?.classList.remove('is-scroll-active');
      row?.classList.add('is-scroll-active');
      activePortfolioRow = row;
    }, { rootMargin: `-${middle}px 0px -${belowCenter}px 0px` });

    portfolioRows.forEach(row => portfolioObserver.observe(row));
  }

  observePortfolioCenter();
  addEventListener('resize', observePortfolioCenter, { passive: true });
}

const toast=document.querySelector('.toast');let toastTimer;function showToast(message){if(!toast)return;clearTimeout(toastTimer);toast.textContent=message;toast.classList.add('is-visible');toastTimer=setTimeout(()=>toast.classList.remove('is-visible'),3800)}
document.querySelectorAll('[data-demo]').forEach(button=>button.addEventListener('click',event=>{event.preventDefault();showToast(button.dataset.message||'Esta função está reservada para uma próxima etapa do projeto.')}));
const search=document.querySelector('[data-product-search]');const productCards=[...document.querySelectorAll('[data-product]')];const chips=[...document.querySelectorAll('[data-filter]')];const resultCount=document.querySelector('[data-result-count]');const emptyState=document.querySelector('[data-empty]');let activeCategory='todos';
function normalize(text){return text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()}
function filterProducts(){if(!productCards.length)return;const term=normalize(search?.value||'');let visible=0;productCards.forEach(card=>{const category=card.dataset.category||'';const matchesCategory=activeCategory==='todos'||category===activeCategory;const matchesTerm=!term||normalize(card.textContent).includes(term);const show=matchesCategory&&matchesTerm;card.hidden=!show;if(show)visible++});if(resultCount)resultCount.textContent=`${visible} ${visible===1?'categoria encontrada':'categorias encontradas'}`;if(emptyState)emptyState.style.display=visible?'none':'block'}
search?.addEventListener('input',filterProducts);chips.forEach(chip=>chip.addEventListener('click',()=>{activeCategory=chip.dataset.filter;chips.forEach(item=>{const active=item===chip;item.classList.toggle('is-active',active);item.setAttribute('aria-pressed',String(active))});filterProducts()}));
const initialCategory=new URLSearchParams(location.search).get('categoria');if(initialCategory){const chip=chips.find(item=>item.dataset.filter===initialCategory);chip?.click()}filterProducts();
document.querySelectorAll('[data-year]').forEach(el=>el.textContent=String(new Date().getFullYear()));
const contactWhatsApp = document.querySelector('[data-contact-whatsapp]');
if (contactWhatsApp) {
  const contactTopics = new Map([
    ['produtos', 'produtos'],
    ['especial', 'fabricação especial'],
    ['calibracao', 'calibração'],
    ['revenda', 'revenda'],
  ]);
  const topic = contactTopics.get(new URLSearchParams(location.search).get('assunto'));
  if (topic) {
    const url = new URL(contactWhatsApp.href);
    url.searchParams.set('text', 'Olá! Gostaria de falar com a Plena-Lab sobre ' + topic + '.');
    contactWhatsApp.href = url.href;
  }
}

const contactMap = document.querySelector('[data-map-src]');
if (contactMap) {
  const loadMap = () => { contactMap.src = contactMap.dataset.mapSrc; };
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      loadMap();
    }, { rootMargin: '240px 0px' });
    observer.observe(contactMap);
  } else loadMap();
}
