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
      by: 'By', updated: 'Updated', minRead: 'min read', rated: (v) => `Rated ${v} out of 5`, bands: ['Outstanding', 'Very good', 'Good', 'Mixed'], cited: (n) => `${n} source${n === 1 ? '' : 's'} cited`, toc: 'On this page', sources: 'Sources &amp; references',
      sourcesNote: (d) => `This review is based on the official product information and the independent sources below. Last checked ${d}.`, official: 'Official website',
      pros: 'Pros', cons: 'Cons', prosCons: 'Pros &amp; cons', scores: 'Score breakdown', howScore: 'How we score', bestFor: 'Best for', verdict: 'Our verdict', verdictLabel: 'Our verdict',
      sponsored: 'Sponsored review', disclosure: 'Some links on this page are affiliate links. If you buy through them we may earn a commission, at no extra cost to you. <a href="/affiliate-disclosure.html">Learn more</a>.',
      ready: (b) => `Ready to try ${b}?`, latest: 'Check the latest price and availability.', keepReading: 'Keep reading', more: 'More reviews', viewAll: 'View all', viewAllUrl: '/blog.html' },
    fr: { locale: 'fr-FR', home: 'Accueil', homeUrl: '/fr/', section: 'En fran\u00e7ais', sectionUrl: '/fr/', review: 'Article', readReview: 'Lire l\u2019article', checkPrice: 'Voir le prix', visit: 'Visiter', website: 'le site',
      by: 'Par', updated: 'Mis \u00e0 jour le', minRead: 'min de lecture', rated: (v) => `Note : ${v} sur 5`, bands: ['Excellent', 'Tr\u00e8s bon', 'Bon', 'Mitig\u00e9'], cited: (n) => `${n} source${n === 1 ? '' : 's'} cit\u00e9e${n === 1 ? '' : 's'}`, toc: 'Sommaire', sources: 'Sources et r\u00e9f\u00e9rences',
      sourcesNote: (d) => `Cet article s\u2019appuie sur les informations officielles des \u00e9diteurs et sur les sources ci-dessous. Derni\u00e8re v\u00e9rification le ${d}.`, official: 'Site officiel',
      pros: 'Points forts', cons: 'Points faibles', prosCons: 'Points forts et points faibles', scores: 'D\u00e9tail de la note', howScore: 'Notre m\u00e9thode', bestFor: 'Id\u00e9al pour', verdict: 'Notre avis', verdictLabel: 'Notre avis',
      sponsored: 'Article sponsoris\u00e9', disclosure: 'Certains liens de cette page peuvent \u00eatre des liens d\u2019affiliation : si vous souscrivez via ces liens, nous pouvons toucher une commission, sans surco\u00fbt pour vous. <a href="/affiliate-disclosure.html">En savoir plus</a> (en anglais).',
      ready: (b) => `Envie d\u2019essayer ${b} ?`, latest: 'V\u00e9rifiez le prix actuel sur le site officiel.', keepReading: '\u00c0 lire aussi', more: 'Autres articles en fran\u00e7ais', viewAll: 'Tout voir', viewAllUrl: '/fr/' },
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
      return `<i style="--fill:${Math.round(fill * 100)}%" aria-hidden="true"></i>`;
    }).join('');
    return `<span class="rv-stars" role="img" aria-label="${s.rated(value)}">${icons}<b>${value.toFixed(1)}</b></span>`;
  };

  const logoMark = (post, className = 'rv-logo') => post.logo
    ? `<span class="${className}"><img src="${escapeHtml(post.logo)}" alt="${escapeHtml(post.brand || '')} logo" width="64" height="64" loading="lazy" decoding="async"></span>`
    : '';
  // Products without a logo file show their initial instead.
  const mark = (post, className = 'rv-logo') => logoMark(post, className) || `<span class="${className} rv-logo-letter" aria-hidden="true">${escapeHtml(String(post.brand || post.title || '?').charAt(0))}</span>`;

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

  // Short price for a tile: "Free or $129/year", "from $79/year". Uses the normal price when a sale is described.
  const shortPrice = (post) => {
    const price = String(post.price || '');
    const found = (price.match(/normally from (\S+?)\)/) || [])[1] || (price.match(/[$\u20ac]\d[\d.,]*(?:\u2013\d+)?(?: per proxy)?(?:\/\w+)?|\d+ THB\/\w+/) || [])[0] || '';
    const amount = escapeHtml(found);
    if (/^free/i.test(price)) return amount ? `<b>Free</b> or ${amount}` : '<b>Free</b>';
    return amount ? `from <b>${amount}</b>` : '<b>See price</b>';
  };
  const isTool = (post) => post.category !== 'Best Of' && (!post.lang || post.lang === 'en');
  const nameOf = (post) => post.brand || post.title;
  // Score bands as explained on the methodology page.
  const bandOf = (score, s = STRINGS.en) => s.bands[score >= 4.5 ? 0 : score >= 4 ? 1 : score >= 3.5 ? 2 : 3];
  // What stands behind a review: sources cited and the last update.
  const proof = (post) => {
    const s = t(post);
    const cited = Array.isArray(post.sources) ? post.sources.length : 0;
    return [cited ? s.cited(cited) : '', `${s.updated} ${formatDate(post.updatedAt || post.publishedAt, s.locale)}`].filter(Boolean).map((item) => `<span>${escapeHtml(item)}</span>`).join('');
  };
  const compareButton = (post, className = 'pick', label = 'Compare') => `<button class="${className}" type="button" data-compare="${escapeHtml(post.slug)}" data-name="${escapeHtml(nameOf(post))}" data-logo="${escapeHtml(post.logo || '')}" aria-pressed="false" aria-label="Compare ${escapeHtml(nameOf(post))}">${label}</button>`;

  // A reviewed product: logo, score and evidence open the review, the price is the tracked link.
  const tile = (post, cta = 'card') => {
    const s = t(post);
    const name = nameOf(post);
    const score = Number(post.rating) || 0;
    const points = (items, kind) => (items || []).slice(0, kind === 'pros' ? 2 : 1).map((item) => `<li class="is-${kind}">${escapeHtml(item)}</li>`).join('');
    return `
    <article class="tile">
      <a class="tile-open" href="${reviewUrl(post)}" data-tile>${mark(post)}<h3>${escapeHtml(name)}<span class="rv-sr">: ${escapeHtml(post.title)}</span></h3><span class="tile-for">${escapeHtml(post.bestFor || post.category || '')}</span><ul class="tile-points">${points(post.pros, 'pros')}${points(post.cons, 'cons')}</ul>${score ? `<span class="tile-score" role="img" aria-label="${s.rated(score)}"><b>${score.toFixed(1)}</b><span>${bandOf(score, s)}</span></span>` : ''}<span class="proof">${proof(post)}</span></a>
      ${isTool(post) ? compareButton(post) : ''}
      ${post.hasLink ? `<a class="tile-price" href="${goUrl(post, cta)}" ${affAttrs(post, cta)} target="_blank" rel="sponsored nofollow noopener" title="Check the price of ${escapeHtml(name)}">${shortPrice(post)} <span aria-hidden="true">&#8599;</span></a>` : `<span class="tile-price">${shortPrice(post)}</span>`}
    </article>`;
  };

  // Guides and French articles are wide: the full title, the summary and the products they cover.
  const wideTile = (post) => {
    const s = t(post);
    const score = Number(post.rating) || 0;
    return `
    <article class="tile tile-wide">
      <a class="tile-open" href="${reviewUrl(post)}" data-tile><span class="tile-kicker">${escapeHtml(post.brand || post.category || '')}</span><h3>${escapeHtml(post.title)}</h3><p>${escapeHtml(post.excerpt)}</p>${(post.covers || []).length ? `<span class="covers">${post.covers.slice(0, 8).map((item) => mark(item, 'rv-logo rv-logo-sm')).join('')}</span>` : ''}${score ? `<span class="tile-score" role="img" aria-label="${s.rated(score)}"><b>${score.toFixed(1)}</b><span>${bandOf(score, s)}</span></span>` : ''}<span class="proof">${proof(post)}</span><em>${s.readReview} &rarr;</em></a>
      ${post.hasLink ? ctaLink(post, 'rv-btn tile-cta', '', 'card') : ''}
    </article>`;
  };
  const wall = (posts, cta = 'card', className = '') => posts.length ? `<div class="wall ${className}">${posts.map((post) => (isTool(post) ? tile(post, cta) : wideTile(post))).join('')}</div>` : '';

  // One coupon or deal. The code itself never reaches the page before it is revealed.
  const coupon = (offer, { code = '', cta = 'coupon_page' } = {}) => {
    const go = (className, label) => `<a class="${className}" href="/go/${encodeURIComponent(offer.id)}?c=${cta}" data-coupon="${escapeHtml(offer.id)}" data-product="${escapeHtml(offer.brand)}" data-cta="${cta}" target="_blank" rel="sponsored nofollow noopener">${label}</a>`;
    return `
    <article class="offer${code ? ' is-open' : ''}">
      <strong class="offer-value">${escapeHtml(offer.discount || 'DEAL')}</strong>
      <div class="offer-main">
        <p class="offer-brand">${mark(offer, 'rv-logo rv-logo-sm')}<b>${escapeHtml(offer.brand)}</b></p>
        <h3>${escapeHtml(offer.title)}</h3>
        ${offer.description ? `<p>${escapeHtml(offer.description)}</p>` : ''}
        ${offer.expiry ? `<p><b>Expires ${escapeHtml(offer.expiry)}</b></p>` : ''}
      </div>
      <div class="offer-act">${code
    ? `<span class="offer-code"><code>${escapeHtml(code)}</code><button type="button" data-copy="${escapeHtml(code)}">Copy</button></span>${go('rv-read', `Go to ${escapeHtml(offer.brand)}`)}`
    : offer.hasCode ? `<button class="rv-btn" type="button" data-reveal="${escapeHtml(offer.id)}">Show the code</button>` : go('rv-btn', 'Get deal &#8599;')}</div>
    </article>`;
  };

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
      <header class="rv-article-head"><div class="container head-grid"><div class="head-text">
        <nav class="rv-crumbs" aria-label="Breadcrumb"><a href="${s.homeUrl}">${s.home}</a><span aria-hidden="true">/</span><a href="${s.sectionUrl}">${s.section}</a><span aria-hidden="true">/</span>${post.lang && post.lang !== 'en' ? `<span>${escapeHtml(post.category || s.review)}</span>` : `<a href="/blog.html?category=${encodeURIComponent(post.category || '')}">${escapeHtml(post.category || s.review)}</a>`}</nav>
        ${post.sponsored ? `<span class="rv-sponsored">${s.sponsored}</span>` : ''}
        <h1>${escapeHtml(post.title)}</h1>
        ${post.excerpt ? `<p class="rv-article-lead">${escapeHtml(post.excerpt)}</p>` : ''}
        <div class="rv-byline">${stars(post.rating, s)}${post.author ? `<span>${s.by} ${post.authorUrl ? `<a href="${escapeHtml(post.authorUrl)}" rel="author">${escapeHtml(post.author)}</a>` : escapeHtml(post.author)}</span>` : ''}<span>${s.updated} <time datetime="${escapeHtml(updated)}">${escapeHtml(formatDate(updated, s.locale))}</time></span><span>${readingTime(post.content)} ${s.minRead}</span>${(post.sources || []).length ? `<a href="#sources">${s.cited(post.sources.length)}</a>` : ''}</div>
        <div class="rv-actions">${cta('', 'review_top')}${isTool(post) ? compareButton(post, 'rv-btn rv-btn-ghost', 'Add to compare') : ''}</div>
        ${(post.covers || []).length ? `<div class="covers">${post.covers.map((item) => mark(item, 'rv-logo rv-logo-sm')).join('')}</div>` : ''}
      </div></div></header>
      <div class="container rv-article-grid${post.rating || post.hasLink || (post.pros || []).length || (post.cons || []).length ? '' : ' rv-article-solo'}">
        <div class="rv-article-main">
          <p class="rv-disclosure">${s.disclosure}</p>
          ${tableOfContents(post.content, (post.sources || []).length || post.sourceUrl ? [['sources', s.sources]] : [], s.toc)}
          <div class="rv-prose">${renderContent(post.content)}</div>
          ${sourcesBlock(post)}
          ${verdictList ? `<section class="rv-verdict-inline" aria-label="${s.prosCons}"><h2>${s.prosCons}</h2><div class="rv-pc-grid">${verdictList}</div></section>` : ''}
          <!--@alternatives-->
          ${post.hasLink ? `<section class="rv-final-cta">${mark(post)}<div><h2>${s.ready(escapeHtml(post.brand || 'it'))}</h2>${post.price ? `<p>${escapeHtml(post.price)}</p>` : `<p>${s.latest}</p>`}</div>${cta('', 'final_verdict')}</section>` : ''}
        </div>
        ${post.rating || post.hasLink || verdictList ? `<aside class="rv-verdict" aria-label="${s.verdictLabel}">
          <div class="rv-verdict-card">
            <span class="rv-kicker">${s.verdict}</span>
            <div class="rv-verdict-brand">${mark(post)}<h2>${escapeHtml(post.brand || post.title)}</h2></div>
            ${post.rating ? `<div class="rv-score"><strong>${Number(post.rating).toFixed(1)}</strong><span>/ 5<b>${bandOf(Number(post.rating), s)}</b></span></div><div class="gauge" aria-hidden="true" style="--s:${Number(post.rating)}"></div>` : ''}
            ${post.price ? `<p class="rv-price">${escapeHtml(post.price)}</p>` : ''}
            ${post.bestFor ? `<p class="rv-bestfor"><b>${s.bestFor}:</b> ${escapeHtml(post.bestFor)}</p>` : ''}
            ${cta('rv-btn-block', 'review_top')}
            ${criteriaBars(post.criteria, s)}
            ${verdictList ? `<div class="rv-pc-stack">${verdictList}</div>` : ''}
          </div>
        </aside>` : ''}
      </div>
    </article>
    <section class="rv-section rv-related" hidden><div class="container"><div class="rv-section-head"><div><span class="rv-kicker">${s.keepReading}</span><h2>${s.more}</h2></div><a class="rv-link" href="${s.viewAllUrl}">${s.viewAll} &rarr;</a></div></div><div id="related-reviews"></div></section>`;
  };

  const fetchPosts = (lang = 'en') => fetch(lang === 'en' ? '/api/blog' : `/api/blog?lang=${encodeURIComponent(lang)}`, { signal: AbortSignal.timeout(8000) })
    .then((response) => response.ok ? response.json() : [])
    .then((posts) => Array.isArray(posts) ? posts : [])
    .catch(() => []);

  return { STRINGS, t, escapeHtml, reviewUrl, goUrl, affAttrs, formatDate, readingTime, stars, logoMark, mark, shortPrice, isTool, bandOf, tile, wideTile, wall, coupon, renderContent, tableOfContents, article, fetchPosts };
});
