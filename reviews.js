// Shared rendering helpers for the public review pages. Runs in the browser
// (window.Reviews) and on the server (require), so pages are pre-rendered for SEO.
(function (factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.Reviews = api;
})(() => {
  const escapeHtml = (input) => String(input ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));

  // Interface strings per article language (post.lang); English is the default.
  const STRINGS = {
    en: { locale: 'en-US', home: 'Home', homeUrl: '/', section: 'Reviews', sectionUrl: '/blog.html', review: 'Review', readReview: 'Read review', checkPrice: 'Check price', visit: 'Visit', website: 'website',
      by: 'By', updated: 'Updated', minRead: 'min read', rated: (v) => `Rated ${v} out of 5`, toc: 'On this page', sources: 'Sources &amp; references',
      sourcesNote: (d) => `This review is based on the official product information and the independent sources below. Last checked ${d}.`, official: 'Official website',
      pros: 'Pros', cons: 'Cons', prosCons: 'Pros &amp; cons', scores: 'Score breakdown', howScore: 'How we score', bestFor: 'Best for', verdict: 'OUR VERDICT', verdictLabel: 'Our verdict',
      sponsored: 'Sponsored review', disclosure: 'Some links on this page are affiliate links. If you buy through them we may earn a commission, at no extra cost to you. <a href="/affiliate-disclosure.html">Learn more</a>.',
      ready: (b) => `Ready to try ${b}?`, latest: 'Check the latest price and availability.', keepReading: 'KEEP READING', more: 'More reviews', viewAll: 'View all', viewAllUrl: '/blog.html' },
    fr: { locale: 'fr-FR', home: 'Accueil', homeUrl: '/fr/', section: 'En fran\u00e7ais', sectionUrl: '/fr/', review: 'Article', readReview: 'Lire l\u2019article', checkPrice: 'Voir le prix', visit: 'Visiter', website: 'le site',
      by: 'Par', updated: 'Mis \u00e0 jour le', minRead: 'min de lecture', rated: (v) => `Note : ${v} sur 5`, toc: 'Sommaire', sources: 'Sources et r\u00e9f\u00e9rences',
      sourcesNote: (d) => `Cet article s\u2019appuie sur les informations officielles des \u00e9diteurs et sur les sources ci-dessous. Derni\u00e8re v\u00e9rification le ${d}.`, official: 'Site officiel',
      pros: 'Points forts', cons: 'Points faibles', prosCons: 'Points forts et points faibles', scores: 'D\u00e9tail de la note', howScore: 'Notre m\u00e9thode', bestFor: 'Id\u00e9al pour', verdict: 'NOTRE AVIS', verdictLabel: 'Notre avis',
      sponsored: 'Article sponsoris\u00e9', disclosure: 'Certains liens de cette page peuvent \u00eatre des liens d\u2019affiliation : si vous souscrivez via ces liens, nous pouvons toucher une commission, sans surco\u00fbt pour vous. <a href="/affiliate-disclosure.html">En savoir plus</a> (en anglais).',
      ready: (b) => `Envie d\u2019essayer ${b} ?`, latest: 'V\u00e9rifiez le prix actuel sur le site officiel.', keepReading: '\u00c0 LIRE AUSSI', more: 'Autres articles en fran\u00e7ais', viewAll: 'Tout voir', viewAllUrl: '/fr/' },
  };
  const t = (post) => STRINGS[post?.lang] || STRINGS.en;

  const reviewUrl = (post) => `/review/${encodeURIComponent(post.slug)}`;
  // Affiliate links go through the central /go/<link>/ redirect; ?c= records the CTA position.
  const goUrl = (post, cta = 'unknown') => post.aff?.id ? `/go/${encodeURIComponent(post.aff.id)}/?c=${cta}` : `/go/review/${encodeURIComponent(post.id)}?c=${cta}`;
  // Data attributes read by site.js for the GA4 affiliate_click event (no secrets, no destinations).
  const affAttrs = (post, cta) => `data-aff="${escapeHtml(post.aff?.id || post.id)}" data-aff-network="${escapeHtml(post.aff?.network || '')}" data-aff-merchant="${escapeHtml(post.aff?.merchant || post.brand || '')}" data-aff-domain="${escapeHtml(post.aff?.domain || '')}" data-product="${escapeHtml(post.brand || '')}" data-category="${escapeHtml(post.category || '')}" data-cta="${cta}"`;

  const formatDate = (value, locale = 'en-US') => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(locale, { year: 'numeric', month: locale === 'en-US' ? 'short' : 'long', day: 'numeric', timeZone: 'UTC' });
  };

  const readingTime = (content) => Math.max(1, Math.round(String(content || '').split(/\s+/).filter(Boolean).length / 220));

  const headingId = (text) => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z#0-9]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

  const stars = (rating, s = STRINGS.en) => {
    const value = Number(rating) || 0;
    if (!value) return '';
    const icons = Array.from({ length: 5 }, (_, index) => {
      const fill = Math.max(0, Math.min(1, value - index));
      return `<span class="rv-star" style="--fill:${fill * 100}%" aria-hidden="true">&#9733;</span>`;
    }).join('');
    return `<span class="rv-stars" role="img" aria-label="${s.rated(value)}">${icons}<b>${value.toFixed(1)}</b></span>`;
  };

  const logoMark = (post, className = 'rv-logo') => post.logo
    ? `<span class="${className}"><img src="${escapeHtml(post.logo)}" alt="${escapeHtml(post.brand || '')} logo" width="64" height="64" loading="lazy" decoding="async"></span>`
    : '';

  const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };

  // Structured "Sources & references" block plus the official website link.
  const sourcesBlock = (post) => {
    const sources = Array.isArray(post.sources) ? post.sources.filter((source) => source && source.url) : [];
    if (!sources.length && !post.sourceUrl) return '';
    const s = t(post);
    const official = post.sourceUrl ? `<p class="rv-official">${s.official}: <a href="${escapeHtml(post.sourceUrl)}" target="_blank" rel="nofollow noopener">${escapeHtml(hostOf(post.sourceUrl))}</a></p>` : '';
    const list = sources.length ? `<ol>${sources.map((source) => `<li><a href="${escapeHtml(source.url)}" target="_blank" rel="nofollow noopener">${escapeHtml(source.label || hostOf(source.url))}</a> <span>${escapeHtml(hostOf(source.url))}</span></li>`).join('')}</ol>` : '';
    return `<section class="rv-sources" aria-labelledby="sources"><h2 id="sources">${s.sources}</h2><p class="rv-sources-note">${s.sourcesNote(escapeHtml(formatDate(post.updatedAt || post.publishedAt, s.locale)))}</p>${official}${list}</section>`;
  };

  const ctaLink = (post, className, label, cta = 'unknown') => `<a class="${className}" href="${goUrl(post, cta)}" ${affAttrs(post, cta)} target="_blank" rel="sponsored nofollow noopener">${escapeHtml(label || post.ctaLabel || t(post).checkPrice)} <span aria-hidden="true">&#8599;</span></a>`;

  // Short price for a shelf tag: "Free or $129/year", "from $79/year". Uses the normal price when a sale is described.
  const shortPrice = (post) => {
    const price = String(post.price || '');
    const found = (price.match(/normally from (\S+?)\)/) || [])[1] || (price.match(/[$\u20ac]\d[\d.,]*(?:\u2013\d+)?(?: per proxy)?(?:\/\w+)?|\d+ THB\/\w+/) || [])[0] || '';
    const amount = escapeHtml(found);
    if (/^free/i.test(price)) return amount ? `<b>Free</b> or ${amount}` : '<b>Free</b>';
    return amount ? `from <b>${amount}</b>` : '<b>See price</b>';
  };
  // Box colour: set by the server from the product ranking, so neighbours on a shelf differ.
  const tone = (post) => `t${(Number(post.tone) || 0) % 8}`;
  // Display type is wide, so long brand names get a smaller size instead of breaking mid-word.
  const fitName = (name, width, max) => Math.min(max, width / 0.8 / Math.max(...String(name).split(/\s+/).map((word) => word.length), 1)).toFixed(1);
  const boxLogo = (post, className = 'rv-logo') => logoMark(post, className) || `<span class="${className}" aria-hidden="true">${escapeHtml(String(post.brand || post.title || '?').charAt(0))}</span>`;
  const isBox = (post) => post.category !== 'Best Of' && (!post.lang || post.lang === 'en');
  const compareButton = (post, className = 'box-add', label = '+') => `<button class="${className}" type="button" data-compare="${escapeHtml(post.slug)}" data-name="${escapeHtml(post.brand || post.title)}" aria-pressed="false" aria-label="Compare ${escapeHtml(post.brand || post.title)}">${label}</button>`;

  // A product on the shelf: the box opens the review, the shelf tag is the tracked price link.
  const box = (post, cta = 'card') => {
    const name = post.brand || post.title;
    const score = Number(post.rating) || 0;
    return `
    <article class="slot">
      <a class="box ${tone(post)}" href="${reviewUrl(post)}" data-box><h3 class="box-name" style="font-size:${fitName(name, 106, 16)}px">${escapeHtml(name)}<span class="rv-sr">: ${escapeHtml(post.title)}</span></h3>${boxLogo(post)}<span class="box-for">${escapeHtml(post.bestFor || post.category || '')}</span>${score ? `<span class="burst" role="img" aria-label="${t(post).rated(score)}">${score.toFixed(1)}</span>` : ''}</a>
      ${compareButton(post)}
      ${post.hasLink ? `<a class="tag" href="${goUrl(post, cta)}" ${affAttrs(post, cta)} target="_blank" rel="sponsored nofollow noopener" title="Check the price of ${escapeHtml(name)}">${shortPrice(post)} <span aria-hidden="true">&#8599;</span></a>` : `<span class="tag">${shortPrice(post)}</span>`}
    </article>`;
  };
  const shelf = (posts, cta) => posts.length ? `<div class="shelf">${posts.map((post) => box(post, cta)).join('')}</div>` : '';

  // Guides and French articles are magazines.
  const magazine = (post) => `
    <article class="mag ${tone(post)}">
      <a class="mag-open" href="${reviewUrl(post)}" data-box><span class="mag-kicker">${escapeHtml(post.brand || post.category || '')}</span><h3>${escapeHtml(post.title)}</h3><p>${escapeHtml(post.excerpt)}</p><em>${t(post).readReview} &rarr;</em></a>
      ${post.hasLink ? ctaLink(post, 'rv-btn mag-cta', '', 'card') : ''}
    </article>`;
  const mags = (posts) => posts.length ? `<div class="mags">${posts.map(magazine).join('')}</div>` : '';
  const cards = (posts) => shelf(posts.filter(isBox)) + mags(posts.filter((post) => !isBox(post)));

  // 3D product box with a "Review facts" back label. Decorative: everything on it is also in the page.
  const pack = (post) => {
    const s = t(post);
    const name = post.brand || post.title;
    const facts = (items) => (items || []).slice(0, 2).map((item) => `<p class="fact">${escapeHtml(item)}</p>`).join('');
    const spine = `<b style="font-size:${Math.min(27, 375 / name.length).toFixed(1)}px">${escapeHtml(name)}</b>`;
    const fr = post.lang === 'fr';
    return `<div class="pack-wrap"><div class="stage" data-spin><div class="pack ${tone(post)}" aria-hidden="true">
      <div class="pack-top"></div><div class="pack-bottom"></div><div class="pack-left">${spine}</div><div class="pack-right">${spine}</div>
      <div class="pack-back"><div class="facts"><strong class="facts-title">${fr ? 'Fiche' : 'Review facts'}</strong>${post.rating ? `<p>${fr ? 'Note' : 'Score'} <b>${Number(post.rating).toFixed(1)} / 5</b></p>` : ''}${fr ? '' : `<p>Price <span>${shortPrice(post)}</span></p>`}<strong>${s.pros}</strong>${facts(post.pros)}<strong>${s.cons}</strong>${facts(post.cons)}</div></div>
      <div class="pack-front"><span class="pack-name" style="font-size:${fitName(name, 208, 33)}px">${escapeHtml(name)}</span>${boxLogo(post)}<p>${escapeHtml(post.bestFor || post.category || '')}</p>${post.rating ? `<span class="burst">${Number(post.rating).toFixed(1)}</span>` : ''}</div>
    </div></div><div class="pack-turn"><button type="button" data-turn="-28">${fr ? 'Face' : 'Front'}</button><button type="button" data-turn="152">${fr ? 'Fiche' : 'Facts label'}</button><button type="button" data-turn="-70">${fr ? 'C\u00f4t\u00e9' : 'Side'}</button></div></div>`;
  };
  // Magazine cover for guides, with the logos of the products it covers.
  const guideCover = (post) => `<div class="cover stage-flat ${tone(post)}" aria-hidden="true"><i>Shelf &amp; Score</i><span class="pack-name">${escapeHtml(post.brand || post.title)}</span><div>${(post.covers || []).map((item) => logoMark(item)).join('')}</div><b>${escapeHtml(new Date(post.updatedAt || post.publishedAt).toLocaleDateString(t(post).locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }))}</b></div>`;

  // Tear-off coupon, used on the coupons page and inside reviews. The code stays hidden until revealed.
  const coupon = (offer, { code = '', cta = 'coupon_page' } = {}) => `
    <article class="ticket${code ? ' torn' : ''}">
      <div class="ticket-main">
        <div class="ticket-brand">${offer.logo ? `<span class="rv-logo rv-logo-sm"><img src="${escapeHtml(offer.logo)}" alt="" width="28" height="28" loading="lazy"></span>` : ''}<b>${escapeHtml(offer.brand)}</b></div>
        <strong class="ticket-value">${escapeHtml(offer.discount || 'DEAL')}</strong>
        <h3>${escapeHtml(offer.title)}</h3>
        ${offer.description ? `<p>${escapeHtml(offer.description)}</p>` : ''}
        ${offer.expiry ? `<p><b>Expires ${escapeHtml(offer.expiry)}</b></p>` : ''}
      </div>
      <div class="ticket-stub">${code
    ? `<code>${escapeHtml(code)}</code><button type="button" class="text-btn" data-copy="${escapeHtml(code)}">Copy</button><a class="text-btn" href="/go/${encodeURIComponent(offer.id)}?c=${cta}" data-coupon="${escapeHtml(offer.id)}" data-product="${escapeHtml(offer.brand)}" data-cta="${cta}" target="_blank" rel="sponsored nofollow noopener">Go to ${escapeHtml(offer.brand)}</a>`
    : offer.hasCode
      ? `<button class="rv-btn rv-btn-block" type="button" data-reveal="${escapeHtml(offer.id)}">Tear off the code</button>`
      : `<a class="rv-btn rv-btn-block" href="/go/${encodeURIComponent(offer.id)}?c=${cta}" data-coupon="${escapeHtml(offer.id)}" data-product="${escapeHtml(offer.brand)}" data-cta="${cta}" target="_blank" rel="sponsored nofollow noopener">Get deal &#8599;</a>`}</div>
    </article>`;

  const inline = (escaped) => escaped
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/)[^\s)]+)\)/g, (_, label, url) => {
      if (url.startsWith('/go/')) return `<a href="${url}" target="_blank" rel="sponsored nofollow noopener">${label}</a>`;
      if (url.startsWith('/')) return `<a href="${url}">${label}</a>`;
      return `<a href="${url}" target="_blank" rel="nofollow noopener">${label}</a>`;
    });

  const cells = (line) => line.replace(/^\||\|$/g, '').split('|').map((cell) => inline(escapeHtml(cell.trim())));

  // Minimal, escape-first formatting: ## headings, - lists, | tables |, **bold**, [text](url).
  const renderContent = (content) => String(content || '').replace(/\r/g, '').trim().split(/\n\s*\n/).map((block) => {
    const lines = block.split('\n').map((line) => line.trim()).filter(Boolean);
    if (!lines.length) return '';
    if (lines.length === 1 && /^###\s+/.test(lines[0])) return `<h3>${inline(escapeHtml(lines[0].replace(/^###\s+/, '')))}</h3>`;
    if (lines.length === 1 && /^##\s+/.test(lines[0])) {
      const text = inline(escapeHtml(lines[0].replace(/^##\s+/, '')));
      return `<h2 id="${headingId(text)}">${text}</h2>`;
    }
    if (lines.length >= 2 && lines.every((line) => line.startsWith('|'))) {
      const rows = lines.filter((line) => !/^\|[\s:|-]+\|$/.test(line));
      const [head, ...body] = rows;
      return `<div class="rv-table-wrap"><table><thead><tr>${cells(head).map((cell) => `<th>${cell}</th>`).join('')}</tr></thead><tbody>${body.map((row) => `<tr>${cells(row).map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    if (lines.every((line) => /^[-*]\s+/.test(line))) return `<ul>${lines.map((line) => `<li>${inline(escapeHtml(line.replace(/^[-*]\s+/, '')))}</li>`).join('')}</ul>`;
    return `<p>${lines.map((line) => inline(escapeHtml(line))).join('<br>')}</p>`;
  }).join('');

  const tableOfContents = (content, extra = [], label = 'On this page') => {
    const headings = String(content || '').split('\n').map((line) => line.trim()).filter((line) => /^##\s+/.test(line))
      .map((line) => inline(escapeHtml(line.replace(/^##\s+/, ''))));
    const items = [...headings.map((text) => [headingId(text), text.replace(/<[^>]+>/g, '')]), ...extra];
    if (items.length < 3) return '';
    return `<nav class="rv-toc" aria-label="${label}"><h2>${label}</h2><ul>${items.map(([id, text]) => `<li><a href="#${id}">${text}</a></li>`).join('')}</ul></nav>`;
  };

  const prosCons = (items, kind, s = STRINGS.en) => Array.isArray(items) && items.length
    ? `<div class="rv-pc rv-${kind}"><h3>${kind === 'pros' ? s.pros : s.cons}</h3><ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul></div>`
    : '';

  // Optional per-criterion scores ("Features | 4.5"), shown as bars in the verdict box.
  const criteriaBars = (criteria, s = STRINGS.en) => Array.isArray(criteria) && criteria.length
    ? `<div class="rv-criteria"><h3>${s.scores}</h3>${criteria.map((item) => `<div class="rv-criterion"><span>${escapeHtml(item.label)}</span><span class="rv-bar" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, Number(item.score) * 20))}%"></i></span><b>${Number(item.score).toFixed(1)}</b></div>`).join('')}<a class="rv-read" href="/methodology.html">${s.howScore} &rarr;</a></div>`
    : '';

  // Full single-review markup, shared by server pre-rendering and the client.
  const article = (post) => {
    const s = t(post);
    const verdictList = `${prosCons(post.pros, 'pros', s)}${prosCons(post.cons, 'cons', s)}`;
    const cta = (extra = '', position = 'review_top') => post.hasLink ? ctaLink(post, `rv-btn ${extra}`, post.ctaLabel || `${s.visit} ${post.brand || s.website}`, position) : '';
    const updated = post.updatedAt || post.publishedAt;
    return `
    <article class="rv-article">
      <header class="rv-article-head container">
        <nav class="rv-crumbs" aria-label="Breadcrumb"><a href="${s.homeUrl}">${s.home}</a><span aria-hidden="true">/</span><a href="${s.sectionUrl}">${s.section}</a><span aria-hidden="true">/</span>${post.lang && post.lang !== 'en' ? `<span>${escapeHtml(post.category || s.review)}</span>` : `<a href="/blog.html?category=${encodeURIComponent(post.category || '')}">${escapeHtml(post.category || s.review)}</a>`}</nav>
        <div class="head-grid">${(post.pros || []).length ? pack(post) : guideCover(post)}<div>
        ${post.sponsored ? `<span class="rv-sponsored">${s.sponsored}</span>` : ''}
        <h1>${escapeHtml(post.title)}</h1>
        <div class="rv-byline">${stars(post.rating, s)}${post.author ? `<span>${s.by} ${post.authorUrl ? `<a href="${escapeHtml(post.authorUrl)}" rel="author">${escapeHtml(post.author)}</a>` : escapeHtml(post.author)}</span>` : ''}<span>${s.updated} <time datetime="${escapeHtml(updated)}">${escapeHtml(formatDate(updated, s.locale))}</time></span><span>${readingTime(post.content)} ${s.minRead}</span></div>
        ${post.excerpt ? `<p class="rv-article-lead">${escapeHtml(post.excerpt)}</p>` : ''}
        ${post.bestFor ? `<p class="rv-bestfor rv-bestfor-lg"><b>${s.bestFor}:</b> ${escapeHtml(post.bestFor)}</p>` : ''}
        <div class="rv-actions">${cta('', 'review_top')}${isBox(post) ? compareButton(post, 'rv-btn rv-btn-ghost', 'Add to compare') : ''}</div>
        </div></div>
      </header>
      <div class="container rv-article-grid${post.rating || post.hasLink || (post.pros || []).length || (post.cons || []).length ? '' : ' rv-article-solo'}">
        <div class="rv-article-main">
          <p class="rv-disclosure">${s.disclosure}</p>
          ${tableOfContents(post.content, (post.sources || []).length || post.sourceUrl ? [['sources', s.sources]] : [], s.toc)}
          <div class="rv-prose">${renderContent(post.content)}</div>
          ${sourcesBlock(post)}
          ${verdictList ? `<section class="rv-verdict-inline" aria-label="${s.prosCons}"><h2>${s.prosCons}</h2><div class="rv-pc-grid">${verdictList}</div></section>` : ''}
          <!--@alternatives-->
          ${post.hasLink ? `<section class="rv-final-cta"><div><h2>${s.ready(escapeHtml(post.brand || 'it'))}</h2>${post.price ? `<p>${escapeHtml(post.price)}</p>` : `<p>${s.latest}</p>`}</div>${cta('', 'final_verdict')}</section>` : ''}
        </div>
        ${post.rating || post.hasLink || verdictList ? `<aside class="rv-verdict" aria-label="${s.verdictLabel}">
          <div class="rv-verdict-card">
            <span class="rv-kicker">${s.verdict}</span>
            <div class="rv-verdict-brand">${logoMark(post)}<h2>${escapeHtml(post.brand || post.title)}</h2></div>
            ${post.rating ? `<div class="rv-score"><strong>${Number(post.rating).toFixed(1)}</strong><span>/ 5</span></div>${stars(post.rating, s)}` : ''}
            ${post.price ? `<p class="rv-price">${escapeHtml(post.price)}</p>` : ''}
            ${post.bestFor ? `<p class="rv-bestfor"><b>${s.bestFor}:</b> ${escapeHtml(post.bestFor)}</p>` : ''}
            ${cta('rv-btn-block', 'review_top')}
            ${criteriaBars(post.criteria, s)}
            ${verdictList ? `<div class="rv-pc-stack">${verdictList}</div>` : ''}
          </div>
        </aside>` : ''}
      </div>
    </article>
    <section class="rv-section rv-related" hidden><div class="container"><div class="rv-section-head"><div><span class="rv-kicker">${s.keepReading}</span><h2>${s.more}</h2></div><a class="rv-link" href="${s.viewAllUrl}">${s.viewAll} &rarr;</a></div><div id="related-reviews"></div></div></section>`;
  };

  const fetchPosts = (lang = 'en') => fetch(lang === 'en' ? '/api/blog' : `/api/blog?lang=${encodeURIComponent(lang)}`, { signal: AbortSignal.timeout(8000) })
    .then((response) => response.ok ? response.json() : [])
    .then((posts) => Array.isArray(posts) ? posts : [])
    .catch(() => []);

  return { STRINGS, t, escapeHtml, reviewUrl, goUrl, affAttrs, formatDate, readingTime, stars, logoMark, shortPrice, tone, isBox, shelf, box, magazine, mags, cards, pack, boxLogo, coupon, renderContent, tableOfContents, article, fetchPosts };
});
