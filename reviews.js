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

  // Themed cover tile (galaxy, gold and silver) rather than vendor artwork, so every
  // card matches the site palette. Vendor images are still used for social sharing.
  const logoMark = (post, className = 'rv-logo') => post.logo
    ? `<span class="${className}"><img src="${escapeHtml(post.logo)}" alt="${escapeHtml(post.brand || '')} logo" width="64" height="64" loading="lazy" decoding="async"></span>`
    : '';

  const cover = (post, className = '') => {
    const name = String(post.brand || post.title || '?').trim();
    return `<div class="rv-cover ${className}" aria-hidden="true">${logoMark(post, 'rv-cover-logo')}<span class="rv-cover-name">${escapeHtml(name)}</span><span class="rv-cover-cat">${escapeHtml(post.category || t(post).review)}</span></div>`;
  };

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

  const card = (post) => `
    <article class="rv-card">
      <a class="rv-card-link" href="${reviewUrl(post)}" tabindex="-1" aria-hidden="true">${cover(post)}</a>
      <div class="rv-card-body">
        <div class="rv-meta"><span class="rv-chip">${escapeHtml(post.category || t(post).review)}</span>${stars(post.rating, t(post))}</div>
        <h3><a href="${reviewUrl(post)}">${escapeHtml(post.title)}</a></h3>
        <p>${escapeHtml(post.excerpt)}</p>
        <div class="rv-card-foot"><a class="rv-read" href="${reviewUrl(post)}">${t(post).readReview} <span aria-hidden="true">&rarr;</span></a>${post.hasLink ? ctaLink(post, 'rv-mini-cta', '', 'card') : ''}</div>
      </div>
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
        ${post.sponsored ? `<span class="rv-sponsored">${s.sponsored}</span>` : ''}
        <div class="rv-title-row">${logoMark(post, 'rv-logo rv-title-logo')}<h1>${escapeHtml(post.title)}</h1></div>
        <div class="rv-byline">${stars(post.rating, s)}${post.author ? `<span>${s.by} ${post.authorUrl ? `<a href="${escapeHtml(post.authorUrl)}" rel="author">${escapeHtml(post.author)}</a>` : escapeHtml(post.author)}</span>` : ''}<span>${s.updated} <time datetime="${escapeHtml(updated)}">${escapeHtml(formatDate(updated, s.locale))}</time></span><span>${readingTime(post.content)} ${s.minRead}</span></div>
        ${post.excerpt ? `<p class="rv-article-lead">${escapeHtml(post.excerpt)}</p>` : ''}
        ${post.bestFor ? `<p class="rv-bestfor rv-bestfor-lg"><b>${s.bestFor}:</b> ${escapeHtml(post.bestFor)}</p>` : ''}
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
    <section class="rv-section rv-related" hidden><div class="container"><div class="rv-section-head"><div><span class="rv-kicker">${s.keepReading}</span><h2>${s.more}</h2></div><a class="rv-link" href="${s.viewAllUrl}">${s.viewAll} &rarr;</a></div><div class="rv-grid" id="related-reviews"></div></div></section>`;
  };

  const fetchPosts = (lang = 'en') => fetch(lang === 'en' ? '/api/blog' : `/api/blog?lang=${encodeURIComponent(lang)}`, { signal: AbortSignal.timeout(8000) })
    .then((response) => response.ok ? response.json() : [])
    .then((posts) => Array.isArray(posts) ? posts : [])
    .catch(() => []);

  return { STRINGS, t, escapeHtml, reviewUrl, goUrl, affAttrs, formatDate, readingTime, stars, logoMark, cover, card, renderContent, tableOfContents, article, fetchPosts };
});
