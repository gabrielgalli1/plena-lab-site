(() => {
  const slot = document.querySelector('[data-google-reviews-slot]');
  if (!slot) return;

  const section = slot.querySelector('section');
  const list = section.querySelector('[data-review-list]');
  const template = section.querySelector('[data-review-card]');
  const formatRating = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const formatCount = new Intl.NumberFormat('pt-BR');

  function httpsUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch {
      return '';
    }
  }

  function validRating(value) {
    return typeof value === 'number' && value >= 1 && value <= 5;
  }

  function makeCard(review) {
    const original = review?.originalText?.text ? review.originalText : review?.text;
    const author = review?.authorAttribution;
    const source = httpsUrl(review?.googleMapsUri);
    if (typeof original?.text !== 'string' || !original.text.trim() || !author?.displayName || !source || !validRating(review.rating)) return null;

    const card = template.content.cloneNode(true);
    const name = card.querySelector('[data-review-author]');
    name.textContent = author.displayName;
    const authorUrl = httpsUrl(author.uri);
    if (authorUrl) name.href = authorUrl;

    const photo = card.querySelector('[data-review-photo]');
    const photoUrl = httpsUrl(author.photoUri);
    if (photoUrl) {
      photo.addEventListener('error', () => { photo.hidden = true; }, { once: true });
      photo.src = photoUrl;
      photo.hidden = false;
    }

    const time = card.querySelector('[data-review-time]');
    if (review.relativePublishTimeDescription) {
      time.textContent = review.relativePublishTimeDescription;
      time.hidden = false;
    }

    const rating = card.querySelector('[data-review-rating]');
    rating.textContent = `${'★'.repeat(Math.round(review.rating))}${'☆'.repeat(5 - Math.round(review.rating))}`;
    rating.setAttribute('aria-label', `${review.rating} de 5 estrelas`);

    const quote = card.querySelector('[data-review-text]');
    quote.textContent = original.text;
    if (original.languageCode) quote.lang = original.languageCode;
    card.querySelector('[data-review-source]').href = source;
    return card;
  }

  async function loadReviews() {
    try {
      const response = await fetch('avaliacoes-google.php', { cache: 'no-store' });
      if (response.status !== 200) return;
      const data = await response.json();
      if (!Array.isArray(data?.reviews)) return;

      const cards = data.reviews.map(makeCard).filter(Boolean).slice(0, 3);
      if (!cards.length) return;
      list.replaceChildren(...cards);

      if (validRating(data.rating) && Number.isInteger(data.userRatingCount) && data.userRatingCount > 0) {
        const score = section.querySelector('[data-review-score]');
        const grade = document.createElement('strong');
        grade.textContent = `${formatRating.format(data.rating)} de 5`;
        const count = data.userRatingCount === 1 ? 'avaliação' : 'avaliações';
        score.replaceChildren(grade, ` · ${formatCount.format(data.userRatingCount)} ${count}`);
        score.hidden = false;
      }

      const profileUrl = httpsUrl(data.googleMapsLinks?.reviewsUri) || httpsUrl(data.googleMapsUri);
      if (profileUrl) {
        const profile = section.querySelector('[data-review-profile]');
        profile.href = profileUrl;
        profile.hidden = false;
      }

      if (Array.isArray(data.attributions)) {
        const credits = section.querySelector('[data-review-attributions]');
        for (const attribution of data.attributions) {
          if (!attribution?.provider) continue;
          const url = httpsUrl(attribution.providerUri);
          const label = document.createElement(url ? 'a' : 'span');
          label.textContent = attribution.provider;
          if (url) label.href = url;
          if (credits.childNodes.length) credits.append(' · ');
          credits.append(label);
        }
        credits.hidden = !credits.childNodes.length;
      }

      section.hidden = false;
    } catch {
      // A página segue disponível enquanto o Google estiver inacessível.
    }
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      loadReviews();
    });
    observer.observe(slot);
  } else {
    loadReviews();
  }
})();
