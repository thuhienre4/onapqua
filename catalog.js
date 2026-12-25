// Software catalog shared by the server (pre-rendering) and the browser: category hubs,
// "best for" summaries, product cards, comparison tables and alternatives.
(function (factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = factory(isNode ? require('./reviews.js') : window.Reviews);
  if (isNode) module.exports = api;
  else window.Catalog = api;
})((Reviews) => {
  const { escapeHtml, reviewUrl, goUrl, affAttrs, stars, mark, isTool, wall } = Reviews;

  const HUBS = [
    { key: 'wordpress', label: 'WordPress Plugins', short: 'WordPress', blurb: 'Build, protect and grow WordPress sites' },
    { key: 'seo', label: 'SEO Tools', short: 'SEO', blurb: 'Rank higher and track keywords' },
    { key: 'marketing', label: 'Marketing Software', short: 'Marketing', blurb: 'Email, affiliates, chat and social proof' },
    { key: 'hosting', label: 'Hosting & Domains', short: 'Hosting', blurb: 'VPS, dedicated and offshore servers' },
    { key: 'proxy', label: 'Proxy & VPN', short: 'Proxy & VPN', blurb: 'Private proxies and online privacy' },
    { key: 'productivity', label: 'Productivity Tools', short: 'Productivity', blurb: 'Automation, scheduling and AI tools' },
    { key: 'business', label: 'Business Software', short: 'Business', blurb: 'Support, payments, booking and community' },
  ];

  // Homepage "Start here" paths: what a small online business is trying to get done.
  const GOALS = [
    { hub: 'wordpress', title: 'Improve your WordPress site', blurb: 'Backups, tables, forms and store add-ons' },
    { hub: 'hosting', title: 'Find reliable hosting', blurb: 'VPS and dedicated servers at a fair price' },
    { hub: 'marketing', title: 'Win more customers', blurb: 'Email, live chat, social proof and affiliates' },
    { hub: 'business', title: 'Run your business smoothly', blurb: 'Support desks, bookings, payments and communities' },
  ];

  // Defaults for reviews published before hubs and "best for" were editable in the admin.
  const DEFAULTS = {
    'make-review': [['productivity', 'marketing'], 'Automating workflows without code'],
    'cherry-servers-review': [['hosting'], 'Dedicated bare metal with flexible billing'],
    'time4vps-review': [['hosting'], 'Cheap, reliable VPS in Europe'],
    'wp-fusion-review': [['wordpress', 'marketing'], 'Syncing WordPress with your CRM'],
    'wpvivid-review': [['wordpress'], 'WordPress backups and migrations'],
    'easy-affiliate-review': [['wordpress', 'marketing'], 'Running your own affiliate program'],
    'smartsupp-review': [['marketing', 'business'], 'Live chat for online stores'],
    'myprivateproxy-review': [['proxy'], 'Affordable dedicated datacenter proxies'],
    'hostatom-review': [['hosting'], 'Websites targeting Thailand'],
    'shinjiru-review': [['hosting'], 'Privacy-focused offshore hosting'],
    'bitlaunch-review': [['hosting'], 'Paying for a VPS with crypto'],
    'monovm-review': [['hosting'], 'Choosing from 30+ server locations'],
    'musement-review': [[], 'Booking tours and attractions abroad'],
    'barn2-review': [['wordpress', 'business'], 'WooCommerce product tables and B2B stores'],
    'fluentcrm-review': [['wordpress', 'marketing'], 'Email marketing without per-contact fees'],
    'fluentbooking-review': [['wordpress', 'productivity', 'business'], 'Appointment scheduling on WordPress'],
    'ninja-tables-review': [['wordpress', 'productivity'], 'Responsive data and pricing tables'],
    'fluent-support-review': [['wordpress', 'business'], 'An in-house support helpdesk'],
    'wp-social-ninja-review': [['wordpress', 'marketing'], 'Social feeds and Google reviews'],
    'paymattic-review': [['wordpress', 'business'], 'Payment and donation forms'],
    'azonpress-review': [['wordpress', 'marketing'], 'Amazon affiliate product boxes'],
    'fluentcommunity-review': [['wordpress', 'business'], 'Communities and online courses'],
  };
  const CATEGORY_HUBS = { WordPress: ['wordpress'], 'Hosting & Servers': ['hosting'], 'Proxies & Privacy': ['proxy'], Automation: ['productivity'], 'AI Tools': ['productivity'], 'Customer Support': ['business'] };

  const isGuide = (post) => post.category === 'Best Of';
  const hubsOf = (post) => (Array.isArray(post.hubs) && post.hubs.length ? post.hubs : DEFAULTS[post.slug]?.[0] || CATEGORY_HUBS[post.category] || []);
  const bestForOf = (post) => post.bestFor || DEFAULTS[post.slug]?.[1] || '';
  const products = (posts) => posts.filter((post) => !isGuide(post) && post.brand);
  const topRated = (posts) => [...products(posts)].sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
  const inHub = (posts, key) => topRated(posts).filter((post) => hubsOf(post).includes(key));
  const hubBy = (key) => HUBS.find((hub) => hub.key === key);
  const visit = (post, label = 'Visit website', extra = '', cta = 'unknown') => post.hasLink
    ? `<a class="rv-btn ${extra}" href="${goUrl(post, cta)}" ${affAttrs(post, cta)} target="_blank" rel="sponsored nofollow noopener">${escapeHtml(label)} <span aria-hidden="true">&#8599;</span></a>` : '';

  const hubCards = (posts) => HUBS.map((hub) => [hub, inHub(posts, hub.key)]).filter(([, items]) => items.length).map(([hub, items]) => `
    <a class="hub" href="/best-software.html#${hub.key}"><strong>${escapeHtml(hub.label)}</strong><span>${escapeHtml(hub.blurb)}</span><em>${items.length} review${items.length === 1 ? '' : 's'} &rarr;</em></a>`).join('');

  // One strip per goal, with the three best-rated tools for it.
  const goalCards = (posts) => GOALS.map((goal) => {
    const items = inHub(posts, goal.hub);
    return items.length ? `
    <a class="goal" href="/best-software.html#${goal.hub}"><strong>${escapeHtml(goal.title)}</strong><span>${escapeHtml(goal.blurb)}</span><ol>${items.slice(0, 3).map((post) => `<li>${mark(post, 'rv-logo rv-logo-sm')}<span>${escapeHtml(post.brand)}</span><b>${(Number(post.rating) || 0).toFixed(1)}</b></li>`).join('')}</ol><em>Compare ${items.length} tool${items.length === 1 ? '' : 's'} &rarr;</em></a>` : '';
  }).join('');

  // Homepage wall: the best-rated products, tracked as product_card.
  const topWall = (posts, limit = 12) => wall(topRated(posts).filter(isTool).slice(0, limit), 'product_card', 'wall-top');

  // A grove: one tree per product, as tall as its score, always measured from 0 to 5.
  // [width, height, logo centre] on a scale where a score of 5 is 330 high.
  const CROWNS = [
    [112, 232, 158, 'M56 0 88 74H74L102 146H86L112 218Q112 232 98 232H14Q0 232 0 218L26 146H10L38 74H24Z'],
    [104, 108, 52, 'M52 0C82 0 104 24 104 54S82 108 52 108 0 84 0 54 22 0 52 0Z'],
    [76, 214, 128, 'M38 0C62 34 76 84 76 132 76 184 60 214 38 214S0 184 0 132C0 84 14 34 38 0Z'],
    [128, 112, 62, 'M64 0C84 0 98 14 100 32 118 36 128 52 128 72 128 96 112 112 90 112H38C16 112 0 96 0 72 0 52 10 36 28 32 30 14 44 0 64 0Z'],
    [116, 206, 140, 'M50 8Q58-6 66 8L114 190Q118 206 102 206H14Q-2 206 2 190Z'],
    [94, 160, 92, 'M47 0C52 22 94 52 94 102 94 136 74 160 47 160S0 136 0 102C0 52 42 22 47 0Z'],
  ];
  const TONES = ['#1b7a43', '#4aa757', '#0f633a', '#2f9152', '#136b3f', '#66b45c', '#23864a'];
  // Shapes take turns; a short tree skips the ones taller than itself.
  const shapeFor = (index, score) => {
    let shape = index;
    while (CROWNS[shape % CROWNS.length][1] > score * 66 - 24 && shape < index + CROWNS.length) shape += 1;
    return CROWNS[shape % CROWNS.length];
  };
  const crown = ([w, h, , d], index) => {
    return `<svg class="crown" viewBox="0 0 ${w} ${h}" aria-hidden="true" focusable="false"><path d="${d}" fill="${TONES[index % TONES.length]}"/><path d="${d}" fill="#04281b" opacity=".16" style="clip-path:inset(0 0 0 50%)"/></svg>`;
  };
  const grove = (items, className = '') => `<div class="grove-wrap ${className}"><ol class="grove" style="--n:${items.length}">${items.map((post, index) => {
    const score = (Number(post.rating) || 0).toFixed(1);
    const shape = shapeFor(index, Number(score));
    return `<li style="--s:${score};--w:${shape[0]};--y:${shape[2]}"><a href="${reviewUrl(post)}">${crown(shape, index)}${mark(post)}<b>${score}</b><span class="tree-name">${escapeHtml(post.brand)}</span></a></li>`;
  }).join('')}</ol></div>`;

  // What the three promises look like in a real review (the top-rated one).
  const exhibit = (posts, kind) => {
    const post = topRated(posts).find((item) => (item.sources || []).length && (item.cons || []).length);
    if (!post) return '';
    const host = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
    if (kind === 'sources') return `<figure class="exhibit"><figcaption>From our <a href="${reviewUrl(post)}">${escapeHtml(post.brand)} review</a></figcaption><ul class="exhibit-sources">${post.sources.slice(0, 3).map((source) => `<li><b>${escapeHtml(host(source.url))}</b><span>${escapeHtml(source.label || '')}</span></li>`).join('')}</ul></figure>`;
    return `<figure class="exhibit"><figcaption>From our <a href="${reviewUrl(post)}">${escapeHtml(post.brand)} review</a></figcaption><ul class="tile-points">${post.pros.slice(0, 1).map((item) => `<li class="is-pros">${escapeHtml(item)}</li>`).join('')}${post.cons.slice(0, 2).map((item) => `<li class="is-cons">${escapeHtml(item)}</li>`).join('')}</ul></figure>`;
  };

  // Comparison table: rank, product, rating, price, key features, best for, CTA.
  const compareTable = (items, cta = 'comparison_table') => `
    <div class="rv-table-wrap rv-compare"><table>
      <thead><tr><th>#</th><th>Product</th><th>Rating</th><th>Pricing</th><th>Key features</th><th>Best for</th><th><span class="rv-sr">Links</span></th></tr></thead>
      <tbody>${items.map((post, index) => `<tr>
        <td class="rv-rank" data-label="Rank">${index + 1}</td>
        <td class="rv-prod-cell" data-label="Product"><div class="rv-prod">${mark(post, 'rv-logo rv-logo-sm')}<span><a href="${reviewUrl(post)}">${escapeHtml(post.brand)}</a><small>${escapeHtml(post.category || '')}</small></span></div></td>
        <td data-label="Rating">${stars(post.rating)}</td>
        <td data-label="Pricing">${escapeHtml(post.price || 'See website')}</td>
        <td data-label="Key features"><ul>${(post.pros || []).slice(0, 2).map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul></td>
        <td data-label="Best for">${escapeHtml(bestForOf(post))}</td>
        <td class="rv-cta-cell">${visit(post, 'Visit', 'rv-btn-sm', cta)}<a class="rv-read" href="${reviewUrl(post)}">Review</a></td>
      </tr>`).join('')}</tbody>
    </table></div>`;

  const activeHubs = (posts) => HUBS.filter((hub) => inHub(posts, hub.key).length);

  const bestSections = (posts) => activeHubs(posts).map((hub) => {
    const items = inHub(posts, hub.key);
    return `<section class="rv-best" id="${hub.key}" aria-labelledby="h-${hub.key}">
      <div class="rv-best-head"><h2 id="h-${hub.key}">Best ${escapeHtml(hub.label)} in ${new Date().getUTCFullYear()}</h2><p>${escapeHtml(hub.blurb)}. Ranked by our review score.</p></div>
      ${items.length > 2 ? grove(items) : ''}
      ${compareTable(items)}
    </section>`;
  }).join('');

  const alternativesFor = (post, posts, limit = 3) => {
    const hubs = hubsOf(post);
    return topRated(posts).filter((item) => item.id !== post.id && hubsOf(item).some((key) => hubs.includes(key))).slice(0, limit);
  };

  const alternativesDirectory = (posts) => topRated(posts).map((post) => {
    const alternatives = alternativesFor(post, posts);
    if (!alternatives.length) return '';
    return `<section class="rv-alt" id="alt-${escapeHtml(post.slug)}" data-search="${escapeHtml([post.brand, post.category, ...alternatives.map((item) => item.brand)].join(' ').toLowerCase())}">
      <div class="rv-alt-head">${mark(post, 'rv-logo rv-logo-sm')}<h2>${escapeHtml(post.brand)} alternatives</h2><a class="rv-read" href="${reviewUrl(post)}">Read ${escapeHtml(post.brand)} review &rarr;</a></div>
      <div class="rv-alt-list">${alternatives.map((item) => `<a class="rv-alt-item" href="${reviewUrl(item)}">${mark(item, 'rv-logo rv-logo-sm')}<span><b>${escapeHtml(item.brand)}</b><small>${escapeHtml(bestForOf(item))}</small></span>${stars(item.rating)}</a>`).join('')}</div>
    </section>`;
  }).join('');

  const guideCards = (posts) => wall(posts.filter(isGuide));

  return { HUBS, hubsOf, bestForOf, products, topRated, inHub, hubCards, goalCards, topWall, grove, exhibit, compareTable, bestSections, alternativesFor, alternativesDirectory, guideCards, isGuide };
});
