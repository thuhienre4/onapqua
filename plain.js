// Plain Tool Reviews interactions: eyes that follow the pointer, the night on the home page and the compare list.
(() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const french = document.documentElement.lang === 'fr';

  // Eyes. Only drawings on screen are aimed, and only when the target moves.
  const seen = new Set();
  const watch = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting }) => {
    if (isIntersecting) seen.add(target); else seen.delete(target);
    aim();
  }), { rootMargin: '60px' });
  let look = [innerWidth * 0.5, innerHeight * 0.6];
  let queued = false;
  function aim(point) {
    if (point) look = point;
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const boxes = [...seen].map((svg) => [svg, svg.getBoundingClientRect(), svg.viewBox.baseVal]);
      boxes.forEach(([svg, rect, view]) => {
        const scale = rect.width / view.width;
        if (!scale) return;
        svg.querySelectorAll('.pu').forEach((pupil) => {
          const [x, y, reach] = pupil.dataset.e.split(',').map(Number);
          const dx = look[0] - (rect.left + (x - view.x) * scale);
          const dy = look[1] - (rect.top + (y - view.y) * scale);
          const far = Math.hypot(dx, dy) || 1;
          const move = (reach * Math.min(1, far / 90)) / far;
          pupil.style.transform = `translate(${(dx * move).toFixed(2)}px, ${(dy * move).toFixed(2)}px)`;
        });
      });
    });
  }
  const adopt = (root) => root.querySelectorAll('.cr, .lurk, .wm svg').forEach((svg) => watch.observe(svg));
  addEventListener('pointermove', (event) => aim([event.clientX, event.clientY]), { passive: true });
  addEventListener('pointerdown', (event) => aim([event.clientX, event.clientY]), { passive: true });
  let lastY = 0;
  addEventListener('scroll', () => {
    // On touch screens there is no pointer, so they look where the page is going.
    if (matchMedia('(hover: none)').matches) look = [innerWidth / 2, scrollY > lastY ? innerHeight : 0];
    lastY = scrollY;
    aim();
  }, { passive: true });
  setInterval(() => {
    if (calm.matches || document.hidden || !seen.size) return;
    const svg = [...seen][Math.floor(Math.random() * seen.size)];
    svg.classList.add('blink');
    setTimeout(() => svg.classList.remove('blink'), 220);
  }, 700);

  // Night and day on the home page. The page itself starts the night (see index.html).
  function setupWild(wild) {
    const { body } = document;
    const toggle = document.querySelector('.day-toggle');
    const night = wild.querySelector('.night');
    let sweep = 0; let dawn = 0;
    const torch = (x, y) => { night.style.setProperty('--tx', `${x}px`); night.style.setProperty('--ty', `${y}px`); };
    const label = () => { toggle.querySelector('span').textContent = body.classList.contains('is-night') ? 'Bring the sun up' : 'Turn off the light'; };
    const set = (dark) => { body.classList.toggle('is-night', dark); clearTimeout(dawn); cancelAnimationFrame(sweep); label(); };
    toggle.hidden = !night;
    if (!night) return;
    label();
    toggle.addEventListener('click', () => set(!body.classList.contains('is-night')));
    wild.addEventListener('pointermove', (event) => {
      if (!body.classList.contains('is-night')) return;
      const box = wild.getBoundingClientRect();
      cancelAnimationFrame(sweep);
      torch(event.clientX - box.left, event.clientY - box.top);
    }, { passive: true });
    if (!body.classList.contains('is-night')) return;
    // Nobody holds the torch yet: walk it through the wood, then let the sun rise.
    const started = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - started) / 2600);
      const x = wild.clientWidth * (0.08 + 0.8 * k);
      const y = wild.querySelector('.scene').clientHeight * (0.58 + 0.16 * Math.sin(k * 7));
      torch(x, y);
      aim([x, y]);
      if (k < 1) sweep = requestAnimationFrame(step);
    };
    sweep = requestAnimationFrame(step);
    dawn = setTimeout(() => set(false), 3300);
    addEventListener('scroll', () => set(false), { passive: true, once: true });
  }

  // Compare list: up to three products, kept in this tab only.
  const KEY = 'plaintool-compare';
  let list = [];
  try { list = JSON.parse(sessionStorage.getItem(KEY)) || []; } catch { /* storage may be blocked */ }
  if (!Array.isArray(list)) list = [];
  const bar = document.createElement('div');
  bar.className = 'compare-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Products to compare');
  bar.innerHTML = '<span class="logos" aria-hidden="true"></span><span role="status"></span><a class="rv-btn" href="/comparisons.html">Compare</a><button type="button" aria-label="Empty the compare list">&#10005;</button>';
  const status = bar.querySelector('[role="status"]');

  function paintButtons() {
    document.querySelectorAll('[data-compare]').forEach((button) => {
      const on = list.some((item) => item.slug === button.dataset.compare);
      if (button.getAttribute('aria-pressed') === String(on)) return;
      button.setAttribute('aria-pressed', String(on));
      if (!button.classList.contains('pick')) button.textContent = on ? 'Remove from compare' : 'Add to compare';
    });
  }
  function update(message) {
    try { sessionStorage.setItem(KEY, JSON.stringify(list)); } catch { /* storage may be blocked */ }
    bar.hidden = french || !list.length || location.pathname === '/comparisons.html';
    status.textContent = message || (list.length === 1 ? `${list[0].name}, pick one more` : list.map((item) => item.name).join(', '));
    const logos = bar.querySelector('.logos');
    logos.textContent = '';
    list.filter((item) => String(item.logo || '').startsWith('/assets/')).forEach((item) => {
      const plate = document.createElement('span');
      const image = document.createElement('img');
      plate.className = 'rv-logo rv-logo-sm';
      image.src = item.logo;
      image.alt = '';
      plate.append(image);
      logos.append(plate);
    });
    bar.querySelector('a').href = `/comparisons.html?p=${list.map((item) => encodeURIComponent(item.slug)).join(',')}`;
    paintButtons();
  }
  window.compareList = { set(posts) { list = posts.map((post) => ({ slug: post.slug, name: post.brand, logo: post.logo })); update(); } };

  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-compare]');
    if (button) {
      const { compare: slug, name, logo } = button.dataset;
      if (list.some((item) => item.slug === slug)) list = list.filter((item) => item.slug !== slug);
      else if (list.length >= 3) return update('Three at most. Remove one first.');
      else list.push({ slug, name, logo });
      return update();
    }
  });
  document.addEventListener('DOMContentLoaded', () => {
    const wild = document.querySelector('.wild');
    if (wild) setupWild(wild);
    document.body.append(bar);
    bar.querySelector('button').addEventListener('click', () => { list = []; update(); });
    update();
    adopt(document);
    // Lists re-render when they are filtered: new eyes and buttons need their state.
    const main = document.querySelector('#main');
    if (main) new MutationObserver(() => { paintButtons(); adopt(main); }).observe(main, { childList: true, subtree: true });
  });
})();
