// The review itself is pre-rendered by the server; this adds related reviews
// and a sticky "check price" bar on small screens.
document.addEventListener('DOMContentLoaded', async () => {
  const { escapeHtml, wall, coupon, goUrl, affAttrs, fetchPosts } = window.Reviews;
  const post = window.__REVIEW__;
  if (!post) return;

  window.oqTrack?.(post.category === 'Best Of' ? 'comparison_view' : 'product_view', post.category === 'Best Of'
    ? { comparison_type: 'buyers_guide', article_id: post.id, article_title: post.title }
    : { product_name: post.brand, product_category: post.category, affiliate_id: post.aff?.id || '', merchant_name: post.aff?.merchant || post.brand, article_id: post.id, article_title: post.title, rating: Number(post.rating) || 0 });

  if (post.hasLink) {
    const bar = document.createElement('div');
    bar.className = 'rv-sticky-cta';
    bar.innerHTML = `<div><strong>${escapeHtml(post.brand || post.title)}</strong>${post.rating ? `<span>&#9733; ${Number(post.rating).toFixed(1)} / 5</span>` : ''}</div><a class="rv-btn" href="${goUrl(post, 'sticky_mobile')}" ${affAttrs(post, 'sticky_mobile')} target="_blank" rel="sponsored nofollow noopener">${escapeHtml(post.ctaLabel || 'Check price')} &#8599;</a>`;
    document.body.append(bar);
    const verdict = document.querySelector('.rv-final-cta') || document.querySelector('.rv-verdict');
    const lead = document.querySelector('.rv-article-head');
    const toggle = () => {
      const pastHead = lead ? lead.getBoundingClientRect().bottom < 0 : true;
      const atVerdict = verdict ? verdict.getBoundingClientRect().top < window.innerHeight : false;
      bar.classList.toggle('visible', pastHead && !atVerdict);
    };
    window.addEventListener('scroll', toggle, { passive: true });
    toggle();
  }

  // Coupons and deals for this brand, revealed the same way as on the Coupons page.
  const offers = await fetch('/api/offers', { signal: AbortSignal.timeout(8000) }).then((response) => response.ok ? response.json() : []).catch(() => []);
  const brandOffers = offers.filter((offer) => String(offer.brand).toLowerCase() === String(post.brand || '').toLowerCase());
  if (brandOffers.length) {
    const box = document.createElement('section');
    box.className = 'rv-deals';
    box.setAttribute('aria-labelledby', 'deals');
    box.innerHTML = `<h2 id="deals">${escapeHtml(post.brand)} deals &amp; coupons</h2><div class="offers">${brandOffers.map((offer) => coupon(offer, { cta: 'review_deals' })).join('')}</div>`;
    const anchor = document.querySelector('.rv-sources') || document.querySelector('.rv-final-cta');
    anchor ? anchor.before(box) : document.querySelector('.rv-article-main')?.append(box);
    box.addEventListener('click', async (event) => {
      const copyButton = event.target.closest('[data-copy]');
      if (copyButton) { navigator.clipboard?.writeText(copyButton.dataset.copy).then(() => { copyButton.textContent = 'Copied!'; }, () => {}); return; }
      const button = event.target.closest('[data-reveal]');
      if (!button) return;
      const store = window.open('', '_blank');
      try {
        const response = await fetch(`/api/offers/${encodeURIComponent(button.dataset.reveal)}/code`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Code unavailable');
        button.closest('.offer').outerHTML = coupon(brandOffers.find((offer) => offer.id === button.dataset.reveal), { code: data.code, cta: 'review_deals' });
        navigator.clipboard?.writeText(data.code).catch(() => {});
        window.oqTrack?.('coupon_click', { coupon_id: button.dataset.reveal, merchant_name: post.brand, cta_position: 'review_deals', link_type: 'coupon' });
        if (store) store.location = data.redirect.replace('coupon_page', 'review_deals');
      } catch (error) {
        store?.close();
        button.textContent = error.message;
      }
    });
  }

  const others = (await fetchPosts(post.lang || 'en')).filter((item) => item.id !== post.id);
  const related = [...others.filter((item) => item.category === post.category), ...others.filter((item) => item.category !== post.category)].slice(0, 6);
  if (related.length) {
    document.querySelector('#related-reviews').innerHTML = wall(related);
    document.querySelector('.rv-related').hidden = false;
  }
});
