// Supermarket interactions: the 3D product box, the compare list and the box-to-page transition.
(() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const french = document.documentElement.lang === 'fr';

  // 3D box: drag to turn, or use the buttons. Frames run only while it moves.
  function setupPack(wrap) {
    const pack = wrap.querySelector('.pack');
    const stage = wrap.querySelector('.stage');
    let ry = -28; let rx = -10; let goal = null; let last = 0; let from = null;
    const paint = () => { pack.style.setProperty('--ry', `${ry}deg`); pack.style.setProperty('--rx', `${rx}deg`); };
    const step = (now) => {
      if (goal === null) return;
      const elapsed = Math.min(100, now - last);
      last = now;
      ry += (goal - ry) * (calm.matches ? 1 : 1 - Math.exp(-elapsed / 130));
      if (Math.abs(goal - ry) < 0.2) { ry = goal; goal = null; }
      paint();
      requestAnimationFrame(step);
    };
    wrap.addEventListener('click', (event) => {
      const button = event.target.closest('[data-turn]');
      if (!button) return;
      const angle = Number(button.dataset.turn);
      const idle = goal === null;
      goal = angle + Math.round((ry - angle) / 360) * 360;
      rx = -10;
      if (idle) { last = performance.now(); requestAnimationFrame(step); }
    });
    stage.addEventListener('pointerdown', (event) => { from = [event.clientX, event.clientY]; goal = null; stage.setPointerCapture(event.pointerId); });
    stage.addEventListener('pointermove', (event) => {
      if (!from) return;
      ry += (event.clientX - from[0]) * 0.6;
      rx = Math.max(-40, Math.min(30, rx - (event.clientY - from[1]) * 0.3));
      from = [event.clientX, event.clientY];
      paint();
    });
    ['pointerup', 'pointercancel'].forEach((name) => stage.addEventListener(name, () => { from = null; }));
  }

  // Compare list: up to three products, kept in this tab only.
  const KEY = 'shelf-compare';
  let list = [];
  try { list = JSON.parse(sessionStorage.getItem(KEY)) || []; } catch { /* storage may be blocked */ }
  if (!Array.isArray(list)) list = [];
  const bar = document.createElement('div');
  bar.className = 'compare-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Products to compare');
  bar.innerHTML = '<span role="status"></span><a class="rv-btn" href="/comparisons.html">Compare</a><button type="button" aria-label="Empty the compare list">&#10005;</button>';
  const status = bar.querySelector('span');

  function paintButtons() {
    document.querySelectorAll('[data-compare]').forEach((button) => {
      const on = list.some((item) => item.slug === button.dataset.compare);
      if (button.getAttribute('aria-pressed') === String(on)) return;
      button.setAttribute('aria-pressed', String(on));
      button.textContent = button.classList.contains('box-add') ? (on ? '\u2713' : '+') : (on ? 'Remove from compare' : 'Add to compare');
    });
  }
  function update(message) {
    try { sessionStorage.setItem(KEY, JSON.stringify(list)); } catch { /* storage may be blocked */ }
    bar.hidden = french || !list.length || location.pathname === '/comparisons.html';
    status.textContent = message || (list.length === 1 ? `${list[0].name}, pick one more` : list.map((item) => item.name).join(', '));
    bar.querySelector('a').href = `/comparisons.html?p=${list.map((item) => encodeURIComponent(item.slug)).join(',')}`;
    paintButtons();
  }
  window.compareList = { set(posts) { list = posts.map((post) => ({ slug: post.slug, name: post.brand })); update(); } };

  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-compare]');
    if (button) {
      const { compare: slug, name } = button.dataset;
      if (list.some((item) => item.slug === slug)) list = list.filter((item) => item.slug !== slug);
      else if (list.length >= 3) return update('Three at most. Remove one first.');
      else list.push({ slug, name });
      return update();
    }
    // The clicked box becomes the 3D box on the next page, where the browser supports it.
    const link = event.target.closest('[data-box]');
    if (link && !event.metaKey && !event.ctrlKey && !event.shiftKey && !calm.matches) {
      document.querySelectorAll('.stage, .cover, [data-box]').forEach((item) => { item.style.viewTransitionName = 'none'; });
      link.style.viewTransitionName = 'pick';
    }
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) document.querySelectorAll('.stage, .cover, [data-box]').forEach((item) => { item.style.viewTransitionName = ''; });
  });

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.pack-wrap').forEach(setupPack);
    document.body.append(bar);
    bar.querySelector('button').addEventListener('click', () => { list = []; update(); });
    update();
    // Lists re-render when they are filtered, so new buttons need their state.
    const main = document.querySelector('#main');
    if (main) new MutationObserver(paintButtons).observe(main, { childList: true, subtree: true });
  });
})();
