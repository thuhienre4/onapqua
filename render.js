// Server-side page shell and SEO for the public review pages.
// HTML files opt in with <!--@head-->, <!--@header:name-->, <!--@footer--> placeholders.
const Reviews = require('./reviews.js');
const Catalog = require('./catalog.js');
const Woods = require('./woods.js');

const { escapeHtml } = Reviews;
const siteName = 'Plain Tool Reviews';
const tagline = 'Software reviews for small online businesses';
const defaultDescription = 'Honest, research-based reviews of WordPress plugins, hosting and marketing tools for small online businesses, with clear pricing, pros, cons and who each one suits.';

// The site's author: a consistent pen name, explained on the About page.
const author = { name: 'Alex Tran', url: '/about.html#author' };

const nav = [
  ['reviews', '/blog.html', 'Reviews'],
  ['best', '/best-software.html', 'Best Software'],
  ['comparisons', '/comparisons.html', 'Comparisons'],
  ['coupons', '/coupons.html', 'Deals & Coupons'],
  ['about', '/about.html', 'About Us'],
];

// French labels for the shared header and footer on /fr/ pages.
const navFr = { reviews: 'Tests (EN)', best: 'Meilleurs logiciels (EN)', comparisons: 'Comparatifs (EN)', coupons: 'Bons plans (EN)', about: '\u00c0 propos (EN)' };

// Set by the server: affiliate link metadata for analytics, and the public GA4 config.
let linkInfo = () => new Map();
let publicConfig = () => ({});
const setLinkInfo = (fn) => { linkInfo = fn; };
const setPublicConfig = (fn) => { publicConfig = fn; };
// All published posts, so a guide can show the logos of the products it covers.
let allPosts = () => [];
const setPosts = (fn) => { allPosts = fn; };
let topazLinkIds = [];
const setTopazLinks = (ids) => { topazLinkIds = ids.filter(Boolean); };

// Sponsored Topaz Labs banner on the coupons page. Clicks go through the tracked /go/ redirect.
function topazBanner() {
  if (!topazLinkIds.length) return '';
  const topazLinkId = topazLinkIds[Math.floor(Math.random() * topazLinkIds.length)];
  const href = `/go/${encodeURIComponent(topazLinkId)}?c=coupons_banner`;
  return `<section class="rv-section rv-promo-section" aria-label="Sponsored">
      <div class="container">
        <a class="rv-promo" href="${escapeHtml(href)}" target="_blank" rel="sponsored nofollow noopener" data-product="Topaz Labs" data-cta="coupons_banner">
          <span class="rv-promo-text">
            <span class="rv-promo-tag">Sponsored &middot; affiliate link</span>
            <strong>Turn blurry, low-res shots into <em>sharp, detailed images</em></strong>
            <span class="rv-promo-sub">Topaz Labs uses AI to upscale, sharpen and denoise photos and videos. Check current plans and prices on the official site.</span>
            <span class="rv-promo-points"><span>Upscale</span><span>Sharpen</span><span>Denoise</span><span>Video</span></span>
            <span class="rv-btn rv-promo-cta">Try Topaz Labs &#8599;</span>
          </span>
          <span class="rv-promo-visual" aria-hidden="true"><span>${Woods.draw('barnowl', 190)}</span><span>${Woods.draw('barnowl', 190)}</span><i>Before</i><i>After</i></span>
        </a>
      </div>
    </section>`;
}

const searchIcon = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>';

function header(active, lang = 'en') {
  const fr = lang === 'fr';
  return `<a class="skip-link" href="#main">${fr ? 'Aller au contenu' : 'Skip to content'}</a>
  <header class="site-header"><div class="container header-inner">
    <a class="brand-logo" href="${fr ? '/fr/' : '/'}" aria-label="Plain Tool Reviews ${fr ? 'accueil' : 'home'}">${Woods.wordmark()}</a>
    <nav class="main-nav" id="main-nav" aria-label="${fr ? 'Navigation principale' : 'Main navigation'}">${fr ? `<a class="active" aria-current="page" href="/fr/">Accueil FR</a>${nav.map(([key, href]) => `<a href="${href}" hreflang="en">${escapeHtml(navFr[key])}</a>`).join('')}` : nav.map(([key, href, label]) => `<a${key === active ? ' class="active" aria-current="page"' : ''} href="${href}">${escapeHtml(label)}</a>`).join('')}</nav>
    <div class="header-tools">
      <button class="icon-btn" type="button" data-search-toggle aria-expanded="false" aria-controls="site-search" aria-label="Search">${searchIcon}</button>
      <button class="icon-btn nav-toggle" type="button" data-nav-toggle aria-expanded="false" aria-controls="main-nav" aria-label="Menu"><span></span><span></span><span></span></button>
    </div>
  </div>
  <div class="site-search" id="site-search" hidden><form class="container" action="/blog.html" role="search"><label class="rv-sr" for="site-search-q">Search reviews</label><input id="site-search-q" type="search" name="q" placeholder="Search software, reviews or comparisons..." autocomplete="off" /><button type="submit">Search</button></form></div>
  </header>`;
}

// The wood at night stands above every footer, and somebody is always watching.
const thicket = () => `<div class="thicket" aria-hidden="true">${[0, 1, 2, 3].map(Woods.lurking).join('')}</div>`;

function footer(lang = 'en') {
  if (lang === 'fr') return footerFr();
  return `<footer class="site-footer">
    ${thicket()}
    <div class="container site-footer-grid">
      <div class="site-footer-brand"><a href="/" aria-label="Plain Tool Reviews home">${Woods.wordmark()}</a><p>${tagline}: what each tool does, what it costs and who it suits.</p><small>Independent reviews &middot; Updated regularly</small></div>
      <nav class="site-footer-column" aria-label="Explore"><h2>Explore</h2><a href="/blog.html">All reviews</a><a href="/best-software.html">Best software</a><a href="/comparisons.html">Comparisons</a><a href="/alternatives.html">Alternatives</a><a href="/coupons.html">Deals &amp; coupons</a><a href="/products.html">Product directory</a><a href="/fr/" hreflang="fr" lang="fr">En fran\u00e7ais</a></nav>
      <nav class="site-footer-column" aria-label="Company"><h2>Company</h2><a href="/about.html">About Plain Tool Reviews</a><a href="/editorial-policy.html">Editorial policy</a><a href="/methodology.html">Review methodology</a><a href="mailto:hello@plaintoolreviews.com">Contact</a></nav>
      <nav class="site-footer-column" aria-label="Legal"><h2>Legal</h2><a href="/affiliate-disclosure.html">Affiliate disclosure</a><a href="/privacy.html">Privacy policy</a><a href="/terms.html">Terms of service</a><a href="/sitemap.html">Sitemap</a><a href="#cookie-settings" data-cookie-settings>Cookie settings</a></nav>
    </div>
    <div class="container site-footer-bottom"><span>&copy; ${new Date().getUTCFullYear()} Plain Tool Reviews. All rights reserved.</span><span>Some links are affiliate links. We may earn a commission at no extra cost to you.</span></div>
  </footer>
  <script>window.OQ_CONFIG = ${JSON.stringify(publicConfig()).replace(/</g, '\\u003c')};</script>
  <script src="/site.js?v=4" defer></script>
  <script src="/plain.js?v=1" defer></script>`;
}

function footerFr() {
  return `<footer class="site-footer">
    ${thicket()}
    <div class="container site-footer-grid">
      <div class="site-footer-brand"><a href="/fr/" aria-label="Plain Tool Reviews accueil">${Woods.wordmark()}</a><p>Tests et guides de logiciels pour ind\u00e9pendants et petites entreprises : ce que fait chaque outil, ce qu\u2019il co\u00fbte et \u00e0 qui il convient.</p><small>Par ${author.name} &middot; Mis \u00e0 jour r\u00e9guli\u00e8rement</small></div>
      <nav class="site-footer-column" aria-label="En fran\u00e7ais"><h2>En fran\u00e7ais</h2><a href="/fr/">Tous les articles</a><a href="/review/indy-gratuit">Indy gratuit</a><a href="/review/indy-avis">Avis Indy</a><a href="/review/indy-compte-pro">Compte pro Indy</a><a href="/review/indy-vs-tiime">Indy ou Tiime</a><a href="/review/facturation-electronique-2026-auto-entrepreneur">Facturation \u00e9lectronique 2026</a></nav>
      <nav class="site-footer-column" aria-label="Le site"><h2>Le site (en anglais)</h2><a href="/" hreflang="en">Accueil</a><a href="/about.html" hreflang="en">\u00c0 propos</a><a href="/editorial-policy.html" hreflang="en">Politique \u00e9ditoriale</a><a href="/methodology.html" hreflang="en">M\u00e9thode de notation</a><a href="mailto:hello@plaintoolreviews.com">Contact : hello@plaintoolreviews.com</a></nav>
      <nav class="site-footer-column" aria-label="Mentions"><h2>Mentions</h2><a href="/affiliate-disclosure.html" hreflang="en">Liens d\u2019affiliation</a><a href="/privacy.html" hreflang="en">Confidentialit\u00e9</a><a href="/terms.html" hreflang="en">Conditions d\u2019utilisation</a><a href="#cookie-settings" data-cookie-settings>Cookies</a></nav>
    </div>
    <div class="container site-footer-bottom"><span>&copy; ${new Date().getUTCFullYear()} Plain Tool Reviews. Tous droits r\u00e9serv\u00e9s.</span><span>Certains liens sont des liens d\u2019affiliation : nous pouvons toucher une commission, sans surco\u00fbt pour vous.</span></div>
  </footer>
  <script>window.OQ_CONFIG = ${JSON.stringify(publicConfig()).replace(/</g, '\\u003c')};</script>
  <script src="/site.js?v=4" defer></script>
  <script src="/plain.js?v=1" defer></script>`;
}

function jsonLd(value) {
  return `<script type="application/ld+json">${JSON.stringify(value).replace(/</g, '\\u003c')}</script>`;
}

function head({ siteUrl, path, title, description, image, type = 'website', extra = '', lang = 'en' }) {
  const url = `${siteUrl}${path}`;
  const ogImage = image ? (image.startsWith('/') ? `${siteUrl}${image}` : image) : `${siteUrl}/assets/og-default.png`;
  return `<title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <link rel="canonical" href="${escapeHtml(url)}" />
  <meta property="og:site_name" content="${escapeHtml(siteName)}" />
  <meta property="og:locale" content="${lang === 'fr' ? 'fr_FR' : 'en_US'}" />
  <meta property="og:type" content="${type}" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${escapeHtml(url)}" />
  <meta property="og:image" content="${escapeHtml(ogImage)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(title)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
  <meta name="theme-color" content="#04181a" />
  ${extra}`;
}

const pages = {
  '/fr/index.html': { title: 'Logiciels pour auto-entrepreneurs : tests et guides | Plain Tool Reviews', description: 'Avis Indy, comparatif Indy ou Tiime et guide de la facturation \u00e9lectronique 2026 pour les auto-entrepreneurs, avec prix officiels et sources.' },
  '/index.html': { title: 'Plain Tool Reviews | Software Reviews for Small Online Businesses', description: defaultDescription },
  '/blog.html': { title: 'All Reviews | Plain Tool Reviews', description: 'Browse every review by category, with ratings, pros, cons and where to buy.' },
  '/about.html': { title: 'About Plain Tool Reviews & How We Review', description: 'Who we are, how we research and score products, and how Plain Tool Reviews is funded.' },
  '/privacy.html': { title: 'Privacy Policy | Plain Tool Reviews', description: 'How Plain Tool Reviews handles information when you visit the site.' },
  '/terms.html': { title: 'Terms of Use | Plain Tool Reviews', description: 'The terms that apply when you use Plain Tool Reviews' },
  '/products.html': { title: 'Product Directory | Plain Tool Reviews', description: 'Every product we review, with our score and a direct link to the official site.' },
  '/coupons.html': { title: 'Coupons & Deals | Plain Tool Reviews', description: 'Promo codes and deals for the hosting, WordPress and AI tools we review.' },
  '/best-software.html': { title: 'Best Software 2026: Top-Rated Tools by Category | Plain Tool Reviews', description: 'The best WordPress plugins, hosting, marketing, productivity and business software, ranked by our review scores with pricing and key features.' },
  '/comparisons.html': { title: 'Software Comparisons: Compare Tools Side by Side | Plain Tool Reviews', description: 'Compare software side by side: ratings, pricing, pros, cons and best use cases, plus in-depth comparison guides.' },
  '/alternatives.html': { title: 'Software Alternatives: Find a Better Fit | Plain Tool Reviews', description: 'Top-rated alternatives to popular software, hosting and WordPress plugins, based on our reviews.' },
  '/editorial-policy.html': { title: 'Editorial Policy | Plain Tool Reviews', description: 'How Plain Tool Reviews keeps reviews independent, accurate and up to date.' },
  '/methodology.html': { title: 'Review Methodology | Plain Tool Reviews', description: 'How Plain Tool Reviews researches, scores and updates software reviews.' },
  '/sitemap.html': { title: 'Sitemap | Plain Tool Reviews', description: 'Every page and review on Plain Tool Reviews' },
  '/404.html': { title: 'Page not found | Plain Tool Reviews', description: defaultDescription },
  '/affiliate-disclosure.html': { title: 'Affiliate Disclosure | Plain Tool Reviews', description: 'How affiliate links work on Plain Tool Reviews and how they affect (and do not affect) our reviews.' },
};

function siteSchema(siteUrl) {
  return jsonLd({
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', '@id': `${siteUrl}/#org`, name: siteName, description: tagline, url: `${siteUrl}/`, logo: `${siteUrl}/assets/logo.svg` },
      { '@type': 'WebSite', '@id': `${siteUrl}/#website`, name: siteName, url: `${siteUrl}/`, publisher: { '@id': `${siteUrl}/#org` },
        potentialAction: { '@type': 'SearchAction', target: `${siteUrl}/blog.html?q={search_term_string}`, 'query-input': 'required name=search_term_string' } },
    ],
  });
}

// The home page wood: every reviewed product is a tree. Three animals stand between them; at night only their eyes show.
const CREW = [['fox', 33, 0.3], ['deer', 56.5, 0.36], ['barnowl', 86, 0.25]];
const wild = (products) => `${Catalog.grove(products.filter(Reviews.isTool).slice(0, 25), 'grove-hero')}${CREW.map(([animal, x, width]) => `<span class="crew" aria-hidden="true" style="--x:${x}%;--w:${width}">${Woods.draw(animal, 240)}</span>`).join('')}`;

const newestFirst = (posts) => [...posts].sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));

// Server-rendered sections, so search engines see real content and links instead of a loading message.
const sitemapList = (posts) => {
  const links = [['/', 'Home'], ['/blog.html', 'All reviews'], ['/best-software.html', 'Best software'], ['/comparisons.html', 'Comparisons'], ['/alternatives.html', 'Alternatives'], ['/coupons.html', 'Deals & coupons'], ['/products.html', 'Product directory'], ['/fr/', 'En fran\u00e7ais (French articles)'], ['/about.html', 'About Plain Tool Reviews'], ['/editorial-policy.html', 'Editorial policy'], ['/methodology.html', 'Review methodology'], ['/affiliate-disclosure.html', 'Affiliate disclosure'], ['/privacy.html', 'Privacy policy'], ['/terms.html', 'Terms of service']];
  const item = ([href, label]) => `<li><a href="${escapeHtml(href)}">${escapeHtml(label)}</a></li>`;
  return `<h2>Pages</h2><ul>${links.map(item).join('')}</ul><h2>Reviews &amp; guides</h2><ul>${newestFirst(posts).map((post) => item([Reviews.reviewUrl(post), post.title])).join('')}</ul>`;
};

// Fills placeholders in a static page. Returns the original HTML when it has none.
function renderPage(html, { siteUrl, path, posts = [] }) {
  if (!html.includes('<!--@')) return html;
  const lang = path.startsWith('/fr/') ? 'fr' : 'en';
  const meta = pages[path] || { title: siteName, description: defaultDescription };
  const loading = '<div class="rv-loading">Loading reviews...</div>';
  const safe = posts.map(publicPost);
  const products = Catalog.topRated(safe);
  return html
    .replace('<!--@wild-->', () => wild(products))
    .replace('<!--@home-hubs-->', () => Catalog.hubCards(safe))
    .replace('<!--@home-goals-->', () => Catalog.goalCards(safe))
    .replace('<!--@home-featured-->', () => Catalog.topWall(safe) || loading)
    .replace('<!--@all-->', () => Reviews.wall(newestFirst(safe)) || loading)
    .replace('<!--@best-->', () => Catalog.bestSections(safe))
    .replace('<!--@guides-->', () => Catalog.guideCards(newestFirst(safe)))
    .replace('<!--@alternatives-->', () => Catalog.alternativesDirectory(safe))
    .replace('<!--@sitemap-->', () => sitemapList(safe))
    .replace('<!--@topaz-banner-->', topazBanner)
    .replace('<!--@fr-posts-->', () => Reviews.wall(newestFirst(safe)) || '<p class="rv-empty">Articles \u00e0 venir.</p>')
    .replace(/<!--@author-->/g, author.name)
    .replace(/<!--@animal:(\w+)-->/g, (_, animal) => Woods.draw(animal))
    .replace(/<!--@exhibit:(\w+)-->/g, (_, kind) => Catalog.exhibit(safe, kind))
    .replace('<!--@eyes-->', () => [0, 1, 2, 3, 4, 5, 6].map(Woods.lurking).join(''))
    .replace('<!--@count-->', () => String(products.length))
    .replace('<!--@head-->', head({ siteUrl, path: path === '/index.html' ? '/' : path === '/fr/index.html' ? '/fr/' : path, ...meta, lang, extra: path === '/index.html' ? siteSchema(siteUrl) : '' }))
    .replace(/<!--@header:(\w+)-->/, (_, active) => header(active, lang))
    .replace('<!--@footer-->', footer(lang));
}

function publicPost(post) {
  const { affiliateUrl, clicks, ...safe } = post;
  const info = post.linkId ? linkInfo().get(post.linkId) : null;
  return { ...safe, hasLink: Boolean(affiliateUrl), aff: info ? { id: post.linkId, ...info } : null, bestFor: Catalog.bestForOf(post), ...(Catalog.isGuide(post) ? { covers: coversOf(post) } : {}), ...(post.author === author.name ? { authorUrl: author.url } : {}) };
}

// The products a guide links to, best-rated first.
const coversOf = (post) => {
  const linked = new Set([...String(post.content || '').matchAll(/\/review\/([\w-]+)/g)].map((match) => match[1]));
  return Catalog.topRated(allPosts()).filter((item) => linked.has(item.slug)).map(({ brand, logo }) => ({ brand, logo }));
};

// Pre-renders a single review: SEO tags, structured data and the article body.
function renderReview(html, { siteUrl, post, posts = [] }) {
  if (!post) {
    return html
      .replace('<!--@head-->', head({ siteUrl, path: '/blog.html', title: 'Review not found | Plain Tool Reviews', description: defaultDescription, extra: '<meta name="robots" content="noindex" />' }))
      .replace(/<!--@header:(\w+)-->/, header('reviews'))
      .replace('<!--@footer-->', footer())
      .replace('<!--@article-->', '<div class="container rv-section"><div class="rv-empty"><h1>Review not found</h1><p>This review may have been moved or unpublished.</p><a class="rv-btn" href="/blog.html">Browse all reviews</a></div></div>');
  }
  const safe = publicPost(post);
  const lang = post.lang === 'fr' ? 'fr' : 'en';
  const strings = Reviews.t(post);
  const path = `/review/${encodeURIComponent(post.slug)}`;
  const url = `${siteUrl}${path}`;
  const image = post.image ? (post.image.startsWith('/') ? `${siteUrl}${post.image}` : post.image) : `${siteUrl}/assets/og-default.png`;
  const graph = [
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: strings.home, item: `${siteUrl}${strings.homeUrl}` },
      { '@type': 'ListItem', position: 2, name: strings.section, item: `${siteUrl}${strings.sectionUrl}` },
      { '@type': 'ListItem', position: 3, name: post.title, item: url },
    ] },
    { '@type': 'Article', headline: post.title, description: post.excerpt, image, url, inLanguage: lang,
      datePublished: post.publishedAt, dateModified: post.updatedAt || post.publishedAt,
      ...((post.sources || []).length ? { citation: post.sources.map((source) => source.url) } : {}),
      author: post.author === author.name ? { '@type': 'Person', name: author.name, url: `${siteUrl}${author.url}` } : { '@type': 'Organization', name: post.author || siteName }, publisher: { '@type': 'Organization', name: siteName, logo: { '@type': 'ImageObject', url: `${siteUrl}/assets/logo.svg` } } },
  ];
  if (post.rating && post.brand) {
    graph.push({ '@type': 'Review', name: post.title, url, datePublished: post.publishedAt,
      itemReviewed: { '@type': 'Product', name: post.brand, image: post.logo ? `${siteUrl}${post.logo}` : image, ...(post.sourceUrl ? { url: post.sourceUrl } : {}) },
      reviewRating: { '@type': 'Rating', ratingValue: post.rating, bestRating: 5, worstRating: 0 },
      author: { '@type': 'Organization', name: siteName }, reviewBody: post.excerpt,
      ...(post.pros?.length ? { positiveNotes: { '@type': 'ItemList', itemListElement: post.pros.map((name, index) => ({ '@type': 'ListItem', position: index + 1, name })) } } : {}),
      ...(post.cons?.length ? { negativeNotes: { '@type': 'ItemList', itemListElement: post.cons.map((name, index) => ({ '@type': 'ListItem', position: index + 1, name })) } } : {}) });
  }
  const extra = `<meta property="article:published_time" content="${escapeHtml(post.publishedAt)}" />
  <meta property="article:modified_time" content="${escapeHtml(post.updatedAt || post.publishedAt)}" />
  ${jsonLd({ '@context': 'https://schema.org', '@graph': graph })}
  <script>window.__REVIEW__ = ${JSON.stringify(safe).replace(/</g, '\\u003c')};</script>`;
  return html
    .replace('<html lang="en">', `<html lang="${lang}">`)
    .replace('<!--@head-->', head({ siteUrl, path, title: post.seoTitle || `${post.title} | Plain Tool Reviews`, description: post.metaDescription || post.excerpt || post.title, image: post.image, type: 'article', extra, lang }))
    .replace(/<!--@header:(\w+)-->/, header('reviews', lang))
    .replace('<!--@footer-->', footer(lang))
    .replace('<!--@article-->', () => withRelated(Reviews.article(safe), post, posts).replace('<!--@alternatives-->', () => alternativesBlock(safe, posts)));
}

// "Alternatives to X" comparison table inside a review.
function alternativesBlock(post, posts) {
  if (Catalog.isGuide(post) || (post.lang && post.lang !== 'en')) return '';
  const items = Catalog.alternativesFor(post, posts.map(publicPost));
  if (!items.length) return '';
  return `<section class="rv-alternatives" aria-labelledby="alternatives"><h2 id="alternatives">${escapeHtml(post.brand)} alternatives</h2><p class="rv-sources-note">Other top-rated options in the same category, ranked by our review score.</p>${Catalog.compareTable(items, 'alternatives_table')}</section>`;
}

// Fills the "More reviews" block on the server: same category first, then the rest.
function withRelated(markup, post, posts) {
  const others = newestFirst(posts).filter((item) => item.id !== post.id);
  const related = [...others.filter((item) => item.category === post.category), ...others.filter((item) => item.category !== post.category)].slice(0, 3);
  if (!related.length) return markup;
  const cards = Reviews.wall(related.map(publicPost));
  return markup
    .replace('<section class="rv-section rv-related" hidden>', '<section class="rv-section rv-related">')
    .replace('<div id="related-reviews"></div>', `<div id="related-reviews">${cards}</div>`);
}

function sitemap(siteUrl, posts) {
  const urls = [
    ['/', null, '1.0'], ['/blog.html', null, '0.9'], ['/best-software.html', null, '0.9'], ['/comparisons.html', null, '0.8'], ['/alternatives.html', null, '0.8'], ['/editorial-policy.html', null, '0.3'], ['/methodology.html', null, '0.4'], ['/sitemap.html', null, '0.2'], ['/products.html', null, '0.6'], ['/coupons.html', null, '0.5'], ['/about.html', null, '0.5'], ['/fr/', null, '0.7'],
    ['/affiliate-disclosure.html', null, '0.3'], ['/privacy.html', null, '0.2'], ['/terms.html', null, '0.2'],
    ...posts.map((post) => [`/review/${encodeURIComponent(post.slug)}`, post.updatedAt || post.publishedAt, '0.8']),
  ];
  const lastPost = posts.map((post) => post.updatedAt || post.publishedAt).sort().pop();
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([path, modified, priority]) => `  <url><loc>${escapeHtml(siteUrl + path)}</loc>${(modified || (path === '/' || path === '/blog.html' ? lastPost : '')) ? `<lastmod>${new Date(modified || lastPost).toISOString().slice(0, 10)}</lastmod>` : ''}<priority>${priority}</priority></url>`).join('\n')}
</urlset>
`;
}

function robots(siteUrl) {
  return `User-agent: *
Allow: /
Disallow: /admin
Disallow: /admin-blog.html
Disallow: /api/
Disallow: /go/

Sitemap: ${siteUrl}/sitemap.xml
`;
}

module.exports = { renderPage, renderReview, sitemap, robots, publicPost, setLinkInfo, setPublicConfig, setTopazLinks, setPosts };
