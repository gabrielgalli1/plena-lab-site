/* Consulta no navegador com dados estáticos carregados por categoria. */
(() => {
  'use strict';
  const search = document.querySelector('#pesquisa-produtos');
  if (!search) return;
  const productsById = new Map();
  const loadedCategories = new Map();
  const pendingCategories = new Map();
  const staticCards = new Map([...document.querySelectorAll('[data-catalog-item]')].map(card => [
    card.dataset.catalogItem, card
  ]));
  const cardTemplate = document.querySelector('[data-catalog-card-template]');
  const categories = new Map([...document.querySelectorAll('[data-open-category]')].map(link => [
    link.dataset.openCategory,
    { link, name: link.querySelector('h3').textContent }
  ]));
  const groups = [...document.querySelectorAll('[data-category-group]')].map(section => ({
    section,
    type: section.dataset.categoryGroup,
    grid: section.querySelector('.catalog-items'),
    heading: section.querySelector('.catalog-group-heading')
  }));
  const groupsByType = new Map(groups.map(group => [group.type, group]));
  const categoryTypes = [...groupsByType.keys()];
  const listView = document.querySelector('[data-catalog-list-view]');
  const detailView = document.querySelector('[data-catalog-detail-view]');
  const details = [...document.querySelectorAll('[data-product-detail]')];
  const catalogLineDetail = document.querySelector('[data-catalog-line-detail]');
  const catalogLineNames = new Map(groups.filter(group => group.section.classList.contains('catalog-line')).map(group => [
    group.type,
    group.heading.querySelector('h2').textContent
  ]));
  const catalog = document.querySelector('#resultados-produtos');
  const resultsHeader = document.querySelector('.catalog-results-header');
  const resultsTitle = resultsHeader.querySelector('h2');
  const count = document.querySelector('[data-catalog-count]');
  const empty = document.querySelector('[data-catalog-empty]');
  const loadState = document.querySelector('[data-catalog-load-state]');
  const loadMessage = loadState.querySelector('[data-catalog-load-message]');
  const retryButton = loadState.querySelector('[data-catalog-retry]');
  const back = document.querySelector('[data-catalog-back]');
  const form = document.querySelector('.catalog-search-form');
  const searchLabel = form.querySelector('[data-search-label]');
  const clearSearch = form.querySelector('[data-search-clear]');
  const familyField = form.querySelector('[data-glass-family]');
  const familySelect = form.querySelector('#familia-vidrarias');
  const validFamilies = new Set([...familySelect.options].map(option => option.value));
  const capacityField = form.querySelector('[data-glass-capacity]');
  const capacitySelect = form.querySelector('#capacidade-vidrarias');
  const resetFamily = document.querySelector('[data-reset-family]');
  const matchLabels = new WeakMap();
  const clearFilters = document.querySelector('[data-clear-filters]');
  const allCategories = document.querySelector('[data-all-categories]');
  const allCategoriesLabel = allCategories.querySelector('span');
  const overview = document.querySelector('[data-category-overview]');
  const productGroups = document.querySelector('[data-product-groups]');
  const displayOptions = document.querySelector('[data-display-options]');
  const displayButtons = [...displayOptions.querySelectorAll('[data-display]')];
  const globalView = document.querySelector('[data-global-results-view]');
  const globalGrid = document.querySelector('[data-global-results]');
  const more = document.querySelector('[data-catalog-more]');
  const moreButton = more.querySelector('button');
  const batchSize = 24;
  const searchDelay = 110;
  let activeType = 'todos';
  let currentId = null;
  let lastFocusedLink = null;
  let lastSignature = '';
  let listScroll = null;
  let currentGrid = null;
  let visibleCards = new Map();
  let viewRequest = 0;
  let retryView;
  let capacityFamily;
  let searchTimer;
  let resultScope;
  let resultLimit = batchSize;

  const normalize = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const compact = value => normalize(value).replace(/[^a-z0-9]/g, '');
  function searchIndex(product) {
    const references = [
      ...product.variants.map(option => option.reference),
      ...(product.features || []).filter(([label]) => /refer[eê]ncia|c[oó]digo/i.test(label)).map(([, value]) => value)
    ].filter(Boolean);
    const fields = [
      product.name, product.subtitle, product.description, product.sourceName,
      ...product.aliases, ...references,
      ...product.variants.flatMap(option => [option.capacity, option.detail])
    ].filter(Boolean);
    const compactFields = fields.map(compact);
    const dimensions = fields.filter(field => String(field).includes('×'));
    compactFields.push(...dimensions.map(field => compact(String(field).replaceAll('×', 'x'))));
    return { text: normalize(fields.join(' ')), compactFields, references: new Set(references.map(compact)) };
  }
  const indexes = new WeakMap();
  const normalizeMeasure = value => normalize(value).trim().replace(/\s+/g, '').replaceAll('×', 'x')
    .replace(/(\d)\.(?=\d{3}(?:\D|$))/g, '$1').replace(/(\d)\.(?=\d)/g, '$1,');
  function volumeKey(value) {
    const match = normalizeMeasure(String(value).trim().replace(/^0\./, '0,')).match(/^(\d+(?:,\d+)?)(ml|l)$/);
    if (!match) return '';
    const amount = Number(match[1].replace(',', '.'));
    return String(match[2] === 'l' ? amount * 1000 : amount) + 'ml';
  }
  const volumesByProduct = new WeakMap();

  function loadCategory(type) {
    if (loadedCategories.has(type)) return Promise.resolve();
    if (!pendingCategories.has(type)) {
      const request = fetch(`produtos-dados/${type}.json?v=20261204-beckers`)
        .then(response => {
          if (!response.ok) throw new Error('Categoria indisponível');
          return response.json();
        })
        .then(products => {
          if (!Array.isArray(products) || products.some(product => product.type !== type || !Array.isArray(product.variants))) {
            throw new Error('Dados inválidos');
          }
          for (const product of products) {
            productsById.set(product.id, product);
            for (const id of product.previousIds || []) productsById.set(id, product);
          }
          loadedCategories.set(type, products);
        })
        .finally(() => pendingCategories.delete(type));
      pendingCategories.set(type, request);
    }
    return pendingCategories.get(type);
  }

  function waitForCategories(types, render) {
    const request = ++viewRequest;
    if (types.every(type => loadedCategories.has(type))) {
      loadState.hidden = true;
      retryView = null;
      return false;
    }
    const restoreFocus = document.activeElement === retryButton;
    loadMessage.textContent = 'Carregando produtos…';
    loadState.hidden = false;
    retryButton.hidden = true;
    Promise.all(types.map(loadCategory)).then(() => {
      if (request !== viewRequest) return;
      render();
      if (restoreFocus && document.activeElement === document.body) resultsTitle.focus({ preventScroll: true });
    }).catch(() => {
      if (request !== viewRequest) return;
      loadMessage.textContent = 'Os produtos não carregaram. Tente novamente.';
      retryButton.hidden = false;
      retryView = render;
      if (restoreFocus) retryButton.focus({ preventScroll: true });
    });
    return true;
  }

  function createCard(product) {
    const card = cardTemplate.content.firstElementChild.cloneNode(true);
    card.dataset.catalogItem = product.id;
    const photo = card.querySelector('img');
    if (product.image) {
      photo.alt = product.imageAlt || '';
      photo.src = product.image;
      card.querySelector('.product-photo-unavailable').remove();
    } else {
      photo.remove();
      card.querySelector('.product-photo-unavailable').hidden = false;
    }
    const photoNote = card.querySelector('.catalog-line-photo-note');
    if (product.imageCaption) photoNote.hidden = false;
    else photoNote.remove();
    card.querySelector('h3').textContent = product.name;
    card.querySelector('.catalog-item-range').textContent = product.range;
    card.querySelector('.catalog-item-count').textContent = product.optionCount;
    const link = card.querySelector('.catalog-detail-link');
    link.href = '#produto=' + encodeURIComponent(product.id);
    link.setAttribute('aria-label', 'Ver ficha de ' + product.name);
    return card;
  }

  function productVolumes(product) {
    if (!volumesByProduct.has(product)) {
      const volumes = new Map();
      for (const variant of product.variants) {
        const key = volumeKey(variant.capacity);
        if (key) volumes.set(key, variant.capacity);
      }
      volumesByProduct.set(product, volumes);
    }
    return volumesByProduct.get(product);
  }

  function updateCapacityFilter(family, selection) {
    if (capacityFamily !== family) {
      capacityFamily = family;
      const volumes = new Map();
      if (family) {
        for (const product of loadedCategories.get('vidrarias') || []) {
          if (product.family !== family) continue;
          for (const [key, label] of productVolumes(product)) volumes.set(key, label);
        }
      }
      const options = [...volumes].sort(([a], [b]) => parseFloat(a) - parseFloat(b));
      capacitySelect.replaceChildren(new Option('Todas as capacidades', ''), ...options.map(([value, label]) => new Option(label, value)));
      capacityField.hidden = !options.length;
    }
    capacitySelect.value = selection;
    if (capacitySelect.selectedIndex === -1) capacitySelect.value = '';
  }

  function showVariantMatch(card, product, reference, measure, queryVolume, capacity) {
    const variants = product.variants;
    const matchesCapacity = variant => !capacity || volumeKey(variant.capacity) === capacity;
    let match = reference && variants.find(variant => matchesCapacity(variant) && variant.reference && compact(variant.reference) === reference);
    if (!match && (measure || capacity)) {
      match = variants.find(variant => matchesCapacity(variant) &&
        (capacity || normalizeMeasure(variant.capacity) === measure || (queryVolume && volumeKey(variant.capacity) === queryVolume)));
    }
    const link = card.querySelector('.catalog-detail-link');
    let label = matchLabels.get(card);
    if (match && !label) {
      label = document.createElement('p');
      label.className = 'catalog-item-match';
      label.dataset.matchVariant = '';
      link.before(label);
      matchLabels.set(card, label);
    }
    if (label) {
      label.hidden = !match;
      if (match) label.textContent = [match.capacity, match.reference === match.capacity ? '' : match.reference].filter(Boolean).join(' · ');
    }
    if (catalogLineNames.has(product.type)) {
      const hash = new URLSearchParams({ produto: product.id });
      if (match) hash.set('variacao', variants.indexOf(match));
      const href = '#' + hash.toString();
      if (link.getAttribute('href') !== href) link.setAttribute('href', href);
    }
  }

  function updateSearchUrl(push = false, capacity = capacitySelect.value) {
    const url = new URL(location.href);
    const query = search.value.trim();
    if (query) url.searchParams.set('q', query); else url.searchParams.delete('q');
    if (activeType !== 'todos') url.searchParams.set('tipo', activeType); else url.searchParams.delete('tipo');
    if (activeType === 'vidrarias' && familySelect.value) url.searchParams.set('familia', familySelect.value);
    else url.searchParams.delete('familia');
    url.searchParams.delete('classe');
    if (activeType === 'vidrarias' && capacity) url.searchParams.set('capacidade', capacity);
    else url.searchParams.delete('capacidade');
    if (push) url.hash = 'resultados-produtos';
    history[push ? 'pushState' : 'replaceState'](null, '', url);
    lastSignature = location.search + location.hash;
  }

  function filterProducts(syncUrl = true, selectedCapacity = capacitySelect.value) {
    const query = search.value.trim();
    const global = activeType === 'todos';
    const isOverview = global && !query;
    const isGlobalSearch = global && Boolean(query);
    const family = activeType === 'vidrarias' ? familySelect.value : '';
    const group = groupsByType.get(activeType);
    const categoryName = catalogLineNames.get(activeType) || categories.get(activeType)?.name;
    searchLabel.textContent = categoryName ? 'Buscar em ' + categoryName : 'Buscar produtos';
    resultsTitle.textContent = isOverview ? 'Todas as categorias' : isGlobalSearch ? 'Resultados da busca' :
      family ? familySelect.selectedOptions[0].textContent : categoryName;
    resultsHeader.classList.toggle('catalog-line-results', !isOverview);
    overview.hidden = !isOverview;
    allCategories.hidden = global;
    clearSearch.hidden = !query;
    familyField.hidden = activeType !== 'vidrarias';
    resetFamily.hidden = !family;

    if (!global) {
      allCategoriesLabel.textContent = query ? 'Buscar em todas as categorias' : 'Voltar para todas as categorias';
      const url = new URL(location.href);
      url.searchParams.delete('tipo');
      url.searchParams.delete('familia');
      url.searchParams.delete('classe');
      url.searchParams.delete('capacidade');
      if (query) url.searchParams.set('q', query); else url.searchParams.delete('q');
      url.hash = 'resultados-produtos';
      allCategories.href = url.href;
    }

    const types = isOverview ? [] : isGlobalSearch ? categoryTypes : [activeType];
    if (waitForCategories(types, () => filterProducts(syncUrl, selectedCapacity))) {
      productGroups.hidden = true;
      displayOptions.hidden = true;
      empty.hidden = true;
      more.hidden = true;
      capacityField.hidden = true;
      count.textContent = '';
      if (syncUrl) updateSearchUrl(false, selectedCapacity);
      return;
    }

    updateCapacityFilter(family, selectedCapacity);
    const capacity = capacitySelect.value;
    const scope = JSON.stringify([activeType, family, capacity, query]);
    if (resultScope !== scope) {
      resultScope = scope;
      resultLimit = batchSize;
    }
    const normalizedQuery = normalize(query).replace(/\b(?:bequer(?:es|s)?|beckers)\b/g, 'becker');
    const terms = normalizedQuery.split(/\s+/).filter(Boolean);
    const compactTerm = compact(normalizedQuery);
    const measure = normalizeMeasure(query);
    const queryVolume = volumeKey(query);
    const exactMatches = [];
    const otherMatches = [];

    for (const type of types) {
      for (const product of loadedCategories.get(type)) {
        if (family && product.family !== family) continue;
        let index;
        if (query) {
          index = indexes.get(product);
          if (!index) {
            index = searchIndex(product);
            indexes.set(product, index);
          }
        }
        const exactReference = index?.references.has(compactTerm);
        const textMatch = !index || terms.every(term => index.text.includes(term)) ||
          (queryVolume && productVolumes(product).has(queryVolume)) ||
          (compactTerm && index.compactFields.some(field => field.includes(compactTerm)));
        if (!textMatch) continue;
        const exactVariant = capacity && exactReference &&
          product.variants.find(variant => variant.reference && compact(variant.reference) === compactTerm);
        const matchesCapacity = !capacity || productVolumes(product).has(capacity) &&
          (!queryVolume || queryVolume === capacity) && (!exactVariant || volumeKey(exactVariant.capacity) === capacity);
        if (!matchesCapacity) continue;

        (isGlobalSearch && exactReference ? exactMatches : otherMatches).push(product);
      }
    }

    const grid = isGlobalSearch ? globalGrid : group?.grid;
    const products = exactMatches.concat(otherMatches);
    const nextCards = new Map();
    const orderedCards = products.slice(0, resultLimit).map(product => {
      const card = visibleCards.get(product.id) || staticCards.get(product.id) || createCard(product);
      if (query || capacity || matchLabels.has(card)) {
        showVariantMatch(card, product, compactTerm, measure, queryVolume, capacity);
      }
      nextCards.set(product.id, card);
      return card;
    });
    if (currentGrid !== grid) currentGrid?.replaceChildren();
    if (grid) {
      const existing = [...grid.children];
      if (!existing.every((card, index) => orderedCards[index] === card)) {
        grid.replaceChildren(...orderedCards);
      } else if (existing.length < orderedCards.length) {
        grid.append(...orderedCards.slice(existing.length));
      }
    }
    currentGrid = grid;
    visibleCards = nextCards;
    const visible = orderedCards.length;
    for (const entry of groups) {
      entry.section.hidden = entry !== group || !visible;
      entry.heading.hidden = true;
    }
    productGroups.hidden = isOverview || !visible;
    displayOptions.hidden = productGroups.hidden;
    globalView.hidden = !isGlobalSearch;
    empty.hidden = isOverview || visible !== 0;
    clearFilters.textContent = family || capacity ? 'Limpar busca e filtros' : 'Limpar busca';
    const total = products.length;
    more.hidden = visible === total;
    count.textContent = isOverview ? categories.size + ' categorias' :
      (visible < total ? visible + ' de ' : '') + total + (total === 1 ? ' item' : ' itens');
    if (syncUrl) updateSearchUrl();
  }

  function readSearchUrl() {
    const query = new URLSearchParams(location.search);
    search.value = query.get('q') || '';
    const type = query.get('tipo');
    activeType = categories.has(type) ? type : 'todos';
    const family = query.get('familia');
    familySelect.value = activeType === 'vidrarias' && validFamilies.has(family) ? family : '';
    return query.get('capacidade') || '';
  }

  function renderCatalogLineDetail(detail, product, lineName) {
    const panel = detail.querySelector('.detail-capacity');
    if (currentId !== product.id) panel.open = false;
    if (detail.dataset.productDetail === product.id) return;
    detail.dataset.productDetail = product.id;

    const title = detail.querySelector('h1');
    title.id = `titulo-${product.id}`;
    title.textContent = product.name;
    detail.setAttribute('aria-labelledby', title.id);
    const category = detail.querySelector('[data-detail-category]');
    category.textContent = lineName;
    category.href = `produtos.html?tipo=${product.type}`;

    const photo = detail.querySelector('[data-detail-image]');
    photo.alt = product.imageAlt || '';
    photo.hidden = !product.image;
    if (product.image) photo.src = product.image;
    else photo.removeAttribute('src');
    detail.querySelector('[data-detail-photo-placeholder]').hidden = Boolean(product.image);
    const caption = detail.querySelector('[data-detail-image-caption]');
    caption.textContent = product.imageCaption || '';
    caption.hidden = !product.imageCaption;

    const photoOptions = detail.querySelector('[data-detail-photo-options]');
    const images = [{ src: product.image, alt: product.imageAlt }, ...(product.additionalImages || [])];
    photoOptions.hidden = !product.image || images.length < 2;
    photoOptions.replaceChildren(...(photoOptions.hidden ? [] : images.map((image, index) => {
      const option = document.createElement('button');
      option.type = 'button';
      option.setAttribute('aria-label', image.alt || `Foto ${index + 1}`);
      option.setAttribute('aria-pressed', String(index === 0));
      const thumbnail = document.createElement('img');
      thumbnail.src = image.src;
      thumbnail.alt = '';
      thumbnail.loading = 'lazy';
      option.append(thumbnail);
      option.addEventListener('click', () => {
        photo.src = image.src;
        photo.alt = image.alt || '';
        photoOptions.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
        option.setAttribute('aria-pressed', 'true');
      });
      return option;
    })));

    detail.querySelector('.detail-description').textContent = product.description;
    const facts = detail.querySelector('.detail-facts');
    facts.hidden = product.features.length === 0;
    facts.replaceChildren(...product.features.map(([label, value]) => {
      const fact = document.createElement('div');
      const term = document.createElement('dt');
      const definition = document.createElement('dd');
      term.textContent = label;
      definition.textContent = value;
      fact.append(term, definition);
      return fact;
    }));

    panel.hidden = product.variants.length === 0;
    detail.querySelector('[data-detail-variant-label]').textContent = product.availabilityLabel;
    detail.querySelector('[data-detail-variant-summary]').textContent = [product.optionCount, product.availabilitySummary].filter(Boolean).join(' · ');
    detail.querySelector('[data-detail-variants]').replaceChildren(...product.variants.map(variant => {
      const item = document.createElement('li');
      const value = document.createElement('strong');
      value.textContent = variant.capacity;
      item.append(value);
      if (variant.detail) {
        const dimensions = document.createElement('small');
        dimensions.textContent = variant.detail;
        item.append(dimensions);
      }
      if (variant.reference && variant.reference !== variant.capacity) {
        const reference = document.createElement('small');
        reference.className = 'detail-variant-reference';
        reference.textContent = variant.reference;
        item.append(reference);
      }
      return item;
    }));
    const variantNote = detail.querySelector('[data-detail-variant-note]');
    variantNote.textContent = product.variantNote || '';
    variantNote.hidden = !product.variantNote;

    const storeLink = detail.querySelector('.detail-store-link');
    storeLink.hidden = !product.storeUrl;
    if (product.storeUrl) storeLink.href = product.storeUrl;
    else storeLink.removeAttribute('href');
    storeLink.querySelector('[data-detail-store-label]').textContent = product.storeLabel || 'Ver produto na loja virtual';
  }
  function updateInquiry(detail, product, lineName) {
    const subject = [product.name, product.subtitle].filter(Boolean).join(' — ');
    const inquiry = detail.querySelector('[data-product-inquiry]');
    const message = lineName
      ? `Olá! Gostaria de consultar o estoque de ${product.name} (${lineName}) e saber mais sobre as opções disponíveis.`
      : inquiry.dataset.productInquiry || `Olá! Gostaria de informações sobre ${subject} e as opções disponíveis.`;
    inquiry.href = `https://wa.me/5511947092039?text=${encodeURIComponent(message)}`;
  }
  function showRoute(focus = false, selectedCapacity = capacitySelect.value) {
    clearTimeout(searchTimer);
    const hash = new URLSearchParams(location.hash.slice(1));
    const id = hash.get('produto');
    lastSignature = location.search + location.hash;
    const product = productsById.get(id);
    if (id) {
      const routeType = /^(bequer-griffin|erlenmeyer-boca-estreita|proveta-base-hexagonal)$/.test(id) ? 'vidrarias' :
        categoryTypes.find(type => id.startsWith(type + '-'));
      const types = product ? [] : routeType ? [routeType] : categoryTypes;
      if (waitForCategories(types, () => showRoute(focus, selectedCapacity))) {
        document.body.classList.add('viewing-product');
        listView.hidden = true;
        detailView.hidden = true;
        loadState.scrollIntoView({ block: 'start', behavior: 'instant' });
        return;
      }
    }
    const lineName = catalogLineNames.get(product?.type);
    const selectedDetail = product && (lineName
      ? catalogLineDetail
      : details.find(detail => detail.dataset.productDetail === product.id));
    document.body.classList.toggle('viewing-product', Boolean(selectedDetail));
    listView.hidden = Boolean(selectedDetail);
    detailView.hidden = !selectedDetail;
    let matchedVariant;
    if (selectedDetail && lineName) {
      renderCatalogLineDetail(selectedDetail, product, lineName);
      const variants = selectedDetail.querySelector('[data-detail-variants]');
      const previousMatch = variants.querySelector('[aria-current]');
      previousMatch?.removeAttribute('aria-current');
      previousMatch?.removeAttribute('tabindex');
      const position = hash.get('variacao');
      if (position !== null && /^\d+$/.test(position)) matchedVariant = variants.children[Number(position)];
      if (matchedVariant) {
        matchedVariant.setAttribute('aria-current', 'true');
        matchedVariant.tabIndex = -1;
        variants.closest('details').open = true;
      }
    }
    details.forEach(detail => { detail.hidden = detail !== selectedDetail; });
    if (selectedDetail) {
      updateInquiry(selectedDetail, product, lineName);
      currentId = product.id;
      document.title = lineName
        ? `${product.name} | ${lineName} | Plena-Lab`
        : `${product.name} ${product.subtitle} | Plena-Lab`;
      if (matchedVariant) {
        if (focus) matchedVariant.focus({ preventScroll: true });
        matchedVariant.scrollIntoView({ block: 'center', behavior: 'instant' });
      } else if (focus) {
        selectedDetail.querySelector('h1').focus({ preventScroll: true });
        detailView.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
    } else {
      const previousId = currentId;
      currentId = null;
      document.title = 'Produtos e categorias para laboratório | Plena-Lab';
      filterProducts(false, selectedCapacity);
      if (focus && previousId) {
        const target = lastFocusedLink?.isConnected && !lastFocusedLink.closest('[hidden]') ? lastFocusedLink : search;
        target.focus({ preventScroll: true });
        const restoredUrl = location.href;
        requestAnimationFrame(() => {
          if (location.href === restoredUrl && document.activeElement === document.body) {
            target.focus({ preventScroll: true });
          }
        });
        if (listScroll !== null) window.scrollTo({ top: listScroll, behavior: 'instant' });
        else document.querySelector('.catalog-results-header').scrollIntoView({ block: 'start', behavior: 'instant' });
      }
    }
  }
  function focusCatalog() {
    resultsTitle.focus({ preventScroll: true });
    catalog.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  function chooseCategory(category) {
    clearTimeout(searchTimer);
    if (activeType !== category) familySelect.value = '';
    activeType = category;
    filterProducts(false);
    updateSearchUrl(true);
    focusCatalog();
  }

  function isPrimary(event) {
    return !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && event.button === 0;
  }

  search.addEventListener('input', () => {
    clearTimeout(searchTimer);
    if (search.value.trim()) searchTimer = setTimeout(filterProducts, searchDelay);
    else filterProducts();
  });
  moreButton.addEventListener('click', event => {
    clearTimeout(searchTimer);
    const firstAddedIndex = currentGrid.childElementCount;
    resultLimit += batchSize;
    filterProducts();
    if (event.detail === 0 || more.hidden) {
      currentGrid.children[firstAddedIndex]?.querySelector('.catalog-detail-link')?.focus();
    }
  });
  displayButtons.forEach(button => button.addEventListener('click', () => {
    productGroups.dataset.catalogLayout = button.dataset.display;
    displayButtons.forEach(option => option.setAttribute('aria-pressed', String(option === button)));
  }));
  categories.forEach(({link}, category) => link.addEventListener('click', event => {
    if (!isPrimary(event)) return;
    event.preventDefault();
    chooseCategory(category);
  }));
  allCategories.addEventListener('click', event => {
    if (!isPrimary(event)) return;
    event.preventDefault();
    chooseCategory('todos');
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    clearTimeout(searchTimer);
    filterProducts();
    resultsTitle.focus({ preventScroll: true });
    resultsHeader.scrollIntoView({ block: 'start', behavior: 'instant' });
  });
  function resetSearch() {
    clearTimeout(searchTimer);
    search.value = '';
    filterProducts();
    search.focus();
  }
  clearSearch.addEventListener('click', resetSearch);
  clearFilters.addEventListener('click', () => {
    familySelect.value = '';
    resetSearch();
  });
  function applyGlassFilters() {
    clearTimeout(searchTimer);
    filterProducts(false);
    updateSearchUrl(true);
  }
  familySelect.addEventListener('change', () => {
    capacitySelect.value = '';
    applyGlassFilters();
  });
  capacitySelect.addEventListener('change', applyGlassFilters);
  resetFamily.addEventListener('click', () => {
    familySelect.value = '';
    applyGlassFilters();
    familySelect.focus();
  });
  productGroups.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#produto="]');
    if (!link || !isPrimary(event)) return;
    event.preventDefault();
    lastFocusedLink = link;
    listScroll = window.scrollY;
    const url = new URL(location.href);
    url.hash = link.hash;
    history.pushState(null, '', url);
    showRoute(true);
  });
  back.addEventListener('click', () => {
    const url = new URL(location.href);
    url.hash = 'resultados-produtos';
    history.pushState(null, '', url);
    showRoute(true, url.searchParams.get('capacidade') || '');
  });
  function onNavigation() {
    if (lastSignature === location.search + location.hash) return;
    const previousType = activeType;
    const wasDetail = Boolean(currentId);
    showRoute(true, readSearchUrl());
    if (!wasDetail && !location.hash.startsWith('#produto=') && previousType !== activeType) {
      if (activeType === 'todos' && !search.value.trim() && categories.has(previousType)) {
        categories.get(previousType).link.focus({ preventScroll: true });
      } else focusCatalog();
    }
  }
  addEventListener('hashchange', onNavigation);
  addEventListener('popstate', onNavigation);
  retryButton.addEventListener('click', () => retryView?.());
  document.body.classList.add('catalog-enhanced');
  showRoute(false, readSearchUrl());
})();
