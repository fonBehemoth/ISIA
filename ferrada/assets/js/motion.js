// Scroll-driven entrances. Original code; the feel (line-by-line headings, horizontal photo wipes)
// follows the reference the client chose. Body text is intentionally NOT animated.
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1. Split headings into visual lines, so each line slides up from its own mask.
  // Words inside <em class="accent"> keep their accent styling after the split.
  function splitLines(el) {
    const text = el.textContent.trim().replace(/\s+/g, ' ');
    const words = [...el.childNodes].flatMap(n => {
      if (n.nodeName === 'BR') return [{ t: ' ', br: true }]; // a forced line break in the source
      const cls = n.nodeType === 1 && n.matches('.accent') ? 'accent' : '';
      return (n.textContent.match(/\s+|\S+/g) || []).map(t => ({ t: t.trim() ? t : ' ', cls }));
    });
    const piece = w => { const s = document.createElement('span'); s.textContent = w.t; if (w.cls) s.className = w.cls; return s; };
    el.textContent = '';
    const spans = words.map(w => { const s = w.br ? document.createElement('br') : piece(w); el.append(s); return s; });
    const lines = [];
    let bottom = null;
    spans.forEach((s, i) => {
      if (words[i].br) { bottom = null; return; }
      if (words[i].t === ' ') { lines.at(-1)?.push(words[i]); return; }
      const r = s.getBoundingClientRect();
      if (bottom === null || r.top > bottom - r.height / 3) { lines.push([]); bottom = r.bottom; }
      lines.at(-1).push(words[i]);
    });
    el.textContent = '';
    lines.forEach((ws, i) => {
      while (ws.at(-1)?.t === ' ') ws.pop();
      const outer = document.createElement('span'); outer.className = 'reveal-line'; outer.style.setProperty('--i', i);
      const inner = document.createElement('span'); inner.append(...ws.map(w => w.cls ? piece(w) : w.t));
      outer.append(inner); el.append(outer);
    });
    el.setAttribute('aria-label', text);
    addMarks(el);
  }
  // A quoted heading opens with a gold direct-speech dash inside its first line, so it rides with the line reveal (client chose the dash over quote marks).
  function addMarks(el) {
    if (!el.classList.contains('quote') || el.querySelector('.qm')) return;
    const mk = (c, t) => Object.assign(document.createElement('span'), { className: 'qm qm--' + c, textContent: t, ariaHidden: 'true' });
    const first = el.querySelector('.reveal-line > span') || el;
    first.prepend(mk('dash', '—'));
  }
  const headings = [...document.querySelectorAll('[data-reveal=lines]')];
  const sources = new Map();
  const resplit = () => headings.forEach(h => { if (!sources.has(h)) sources.set(h, h.innerHTML); else h.innerHTML = sources.get(h); splitLines(h); if (h.dataset.done) h.classList.add('is-in'); });
  if (reduced) headings.forEach(addMarks);
  if (!reduced) {
    (document.fonts?.ready || Promise.resolve()).then(resplit);
    if (document.querySelector('.quote, .accent') && document.fonts?.load) document.fonts.load('italic 500 1em Literata').then(resplit, () => {});
    let w = innerWidth; addEventListener('resize', () => { if (Math.abs(innerWidth - w) > 40) { w = innerWidth; resplit(); } });
  }


  // Logo tile video: plays once and rests on its last frame. The Earth slows down in the file itself, so nothing is
  // paused or seeked here (that made the picture jump back). Reduced motion shows the last frame at once.
  document.querySelectorAll('video[data-rest-end]').forEach(v => {
    if (reduced) {
      v.removeAttribute('autoplay'); v.pause();
      const rest = () => { v.currentTime = Math.max(0, v.duration - .04); };
      v.readyState ? rest() : v.addEventListener('loadedmetadata', rest, { once: true });
    }
    v.closest('.tile--logo')?.addEventListener('click', () => { if (!reduced) { v.currentTime = 0; v.play(); } });
  });

  // Logo tile: tap/click replays the key animation.
  document.querySelectorAll('.tile--logo').forEach(t => t.addEventListener('click', () => {
    t.classList.remove('is-in'); void t.offsetWidth; requestAnimationFrame(() => t.classList.add('is-in'));
  }));



  // Hero videos stay on the first frame when the visitor asked for less motion.
  if (reduced) document.querySelectorAll('video.hero__media').forEach(v => { v.removeAttribute('autoplay'); v.pause(); });

  // Home hero: darken the pinned video a little as the page slides over it.
  const heroEl = document.querySelector('.hero');
  if (heroEl && !reduced) {
    let rafH = 0;
    const dim = () => { rafH = 0; heroEl.style.setProperty('--dim', Math.min(.55, Math.max(0, scrollY / heroEl.offsetHeight) * .6).toFixed(3)); };
    addEventListener('scroll', () => { if (!rafH) rafH = requestAnimationFrame(dim); }, { passive: true }); dim();
  }

  // 2. One observer for everything that enters once.
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting && e.boundingClientRect.bottom > 0) return;
    if (e.target.classList.contains('is-in')) return;
    e.target.classList.add('is-in'); e.target.dataset.done = 1; if (e.target.matches('[data-count]')) io.unobserve(e.target);
    // Drop the clip-path once the reveal is over: a leftover clip makes Firefox shake the hover zoom.
    if (e.target.matches('[data-reveal=image]')) setTimeout(() => e.target.classList.add('is-done'), 1000);
    if (e.target.matches('[data-count]')) countUp(e.target);
  }), { rootMargin: '0px 0px -2% 0px', threshold: 0 });

  const targets = '[data-reveal], [data-inview], .road, .road__step, [data-count]';
  if (reduced) document.querySelectorAll(targets).forEach(n => n.classList.add('is-in'));
  else document.querySelectorAll(targets).forEach(n => io.observe(n));
  // Replay: once an element is back below the viewport (user scrolled up past it), reset it so it animates again on the next pass.
  if (!reduced) {
    const reset = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting || e.boundingClientRect.top < innerHeight || e.target.matches('[data-count]')) return;
      e.target.classList.remove('is-in', 'is-done');
    }), { rootMargin: '25% 0px 25% 0px', threshold: 0 });
    document.querySelectorAll(targets).forEach(n => reset.observe(n));
  }

  // Safety net: after scrolling stops (and on load / tab return), anything on screen that missed its entrance is shown,
  // so a lost observer callback can never leave a photo or heading invisible.
  if (!reduced) {
    let tSafe = 0;
    const sweep = () => document.querySelectorAll(targets).forEach(n => {
      if (n.classList.contains('is-in') || n.matches('[data-count]')) return;
      const r = n.getBoundingClientRect();
      if (r.bottom > 0 && r.top < innerHeight) { n.classList.add('is-in'); n.dataset.done = 1; if (n.matches('[data-reveal=image]')) setTimeout(() => n.classList.add('is-done'), 1000); }
    });
    addEventListener('scroll', () => { clearTimeout(tSafe); tSafe = setTimeout(sweep, 250); }, { passive: true });
    addEventListener('load', () => setTimeout(sweep, 300));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(sweep, 100); });
  }

  // Lazy photos start loading well before they scroll in (Firefox's own margin is tiny, so photos used to pop in late).
  if ('IntersectionObserver' in window) {
    const pre = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.loading = 'eager'; pre.unobserve(e.target); } }), { rootMargin: '1500px 0px' });
    document.querySelectorAll('img[loading=lazy]').forEach(img => pre.observe(img));
  }

  // 3. Number count-up (30+ years).
  function countUp(el) {
    const end = +el.dataset.count, t0 = performance.now(), d = 1400;
    const tick = t => { const p = Math.min(1, (t - t0) / d); el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }



  // 3c. Road on the home page: the gold line fills with scroll, dots pop when the line reaches them.
  const roadEl = document.querySelector('.road');
  if (roadEl) {
    const stepsR = [...roadEl.querySelectorAll('.road__step')];
    if (reduced) { stepsR.forEach(s => s.classList.add('is-lit')); roadEl.style.setProperty('--p', 1); }
    else {
      let rafR = 0;
      const upd = () => {
        rafR = 0;
        const r = roadEl.querySelector('.road__line').getBoundingClientRect(), y = innerHeight * 0.6;
        roadEl.style.setProperty('--p', Math.max(0, Math.min(1, (y - r.top) / Math.max(1, r.height))).toFixed(4));
        stepsR.forEach(s => { const t = s.querySelector('.road__axis').getBoundingClientRect().top, on = s.classList.contains('is-lit'); if (!on && t < y) s.classList.add('is-lit'); else if (on && t > y + 60) s.classList.remove('is-lit'); });
      };
      addEventListener('scroll', () => { if (!rafR) rafR = requestAnimationFrame(upd); }, { passive: true });
      addEventListener('resize', upd); upd();
    }
  }

  // 4. Gentle parallax on large photos (only on devices with a fine pointer).
  if (!reduced && matchMedia('(pointer: fine)').matches) {
    const items = [...document.querySelectorAll('.tile--work > img, .road__photo img')];
    let raf = 0;
    const update = () => {
      raf = 0;
      const vh = innerHeight;
      items.forEach(img => {
        const r = img.parentElement.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) return;
        const p = (r.top + r.height / 2 - vh / 2) / vh; // -1..1
        img.style.translate = `0 ${(-p * 18).toFixed(1)}px`;
      });
    };
    addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
    update();
  }
})();
