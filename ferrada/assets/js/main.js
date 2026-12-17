// Ferrada Group — UI behaviour: header, menu, language, slider, accordion, tabs, form.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  // Header hides on scroll down, returns on scroll up.
  const header = $('.header');
  let lastY = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY;
    if (!document.body.classList.contains('menu-open')) header.classList.toggle('is-hidden', y > 200 && y > lastY);
    lastY = y;
  }, { passive: true });

  // Mobile menu
  const burger = $('.burger');
  burger?.addEventListener('click', () => {
    const open = document.body.classList.toggle('menu-open');
    burger.setAttribute('aria-expanded', open);
    document.body.style.overflow = open ? 'hidden' : '';
  });
  $$('.nav a').forEach(a => a.addEventListener('click', () => {
    document.body.classList.remove('menu-open'); burger?.setAttribute('aria-expanded', 'false'); document.body.style.overflow = '';
  }));

  // Language menu
  const langBtn = $('.lang__trigger'), langMenu = $('#lang-menu');
  langBtn?.addEventListener('click', e => {
    e.stopPropagation();
    const open = langMenu.hidden; langMenu.hidden = !open; langBtn.setAttribute('aria-expanded', open);
  });
  document.addEventListener('click', () => { if (langMenu && !langMenu.hidden) { langMenu.hidden = true; langBtn.setAttribute('aria-expanded', 'false'); } });

  // Property slider: crossfade with progress bars, autoplay pauses on hover/focus and when off-screen.
  $$('[data-slider]').forEach(root => {
    const slides = $$('.pslider__slide', root), bars = $('.progress', root);
    const ms = 6000; root.style.setProperty('--slide-ms', ms + 'ms');
    let i = 0, timer = null, visible = false;
    slides.forEach((_, n) => {
      const b = document.createElement('button');
      b.setAttribute('role', 'tab'); b.setAttribute('aria-label', `Слайд ${n + 1}`); b.innerHTML = '<span></span>';
      b.addEventListener('click', () => go(n)); bars.append(b);
    });
    const dots = $$('button', bars);
    function go(n) {
      i = (n + slides.length) % slides.length;
      slides.forEach((s, k) => { s.classList.toggle('is-active', k === i); s.setAttribute('aria-hidden', k !== i); });
      dots.forEach((d, k) => { d.classList.remove('is-active'); d.classList.toggle('is-done', k < i); d.setAttribute('aria-selected', k === i); });
      void dots[i].offsetWidth; dots[i].classList.add('is-active');
      schedule();
    }
    function schedule() { clearTimeout(timer); if (!reduced.matches && visible && !root.classList.contains('paused')) timer = setTimeout(() => go(i + 1), ms); }
    $('[data-prev]', root).addEventListener('click', () => go(i - 1));
    $('[data-next]', root).addEventListener('click', () => go(i + 1));
    ['mouseenter', 'focusin'].forEach(ev => root.addEventListener(ev, () => { root.classList.add('paused'); clearTimeout(timer); }));
    ['mouseleave', 'focusout'].forEach(ev => root.addEventListener(ev, () => { root.classList.remove('paused'); schedule(); }));
    // swipe
    let x0 = null;
    root.addEventListener('pointerdown', e => { x0 = e.clientX; });
    root.addEventListener('pointerup', e => { if (x0 !== null && Math.abs(e.clientX - x0) > 50) go(i + (e.clientX < x0 ? 1 : -1)); x0 = null; });
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; schedule(); }).observe(root);
    go(0);
  });

  // Accordion (one open at a time)
  $$('[data-accordion]').forEach(acc => {
    $$('.situation__head', acc).forEach(btn => btn.addEventListener('click', () => {
      const item = btn.closest('.situation'), open = !item.classList.contains('is-open');
      $$('.situation', acc).forEach(s => { s.classList.remove('is-open'); $('.situation__head', s).setAttribute('aria-expanded', 'false'); });
      item.classList.toggle('is-open', open); btn.setAttribute('aria-expanded', open);
    }));
  });

  // Tabs with arrow-key navigation
  $$('[data-tabs]').forEach(root => {
    const tabs = $$('[role=tab]', root);
    const select = t => {
      tabs.forEach(x => { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; $('#' + x.getAttribute('aria-controls')).hidden = !on; });
    };
    tabs.forEach((t, n) => {
      t.addEventListener('click', () => select(t));
      t.addEventListener('keydown', e => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (d) { const nx = tabs[(n + d + tabs.length) % tabs.length]; select(nx); nx.focus(); }
      });
    });
  });

  // Marquee: duplicate the track once so translateX(-50%) loops seamlessly; speed ≈ 60 px/s as in the prototype.
  $$('[data-marquee]').forEach(track => {
    track.append(...[...track.children].map(li => { const c = li.cloneNode(true); c.setAttribute('aria-hidden', 'true'); return c; }));
    const fit = () => track.style.setProperty('--marquee-s', (track.scrollWidth / 2 / 60) + 's');
    fit(); addEventListener('resize', fit);
  });

  // Lead form: client-side checks, honeypot, POST to the backend.
  const form = $('#lead-form');
  if (form) {
    const status = $('.form-status', form);
    const check = input => {
      const f = input.closest('.field'), hint = $('.hint', f);
      let ok = input.value.trim().length > 1;
      if (input.type === 'tel') ok = /^\+?[\d\s()\-]{9,20}$/.test(input.value.trim());
      f.classList.toggle('is-error', !ok); hint.hidden = ok; input.setAttribute('aria-invalid', !ok);
      return ok;
    };
    $$('input[required]', form).forEach(i => i.addEventListener('blur', () => i.value && check(i)));
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const ok = $$('input[required]', form).map(check).every(Boolean);
      if (!ok) { $('.is-error input', form)?.focus(); return; }
      const btn = $('button[type=submit]', form);
      btn.disabled = true; status.className = 'form-status'; status.textContent = 'Надсилаємо…';
      try {
        const res = await fetch(form.action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(form))) });
        if (!res.ok) throw new Error(res.status);
        form.reset(); status.classList.add('ok'); status.textContent = 'Дякуємо! Ми зв’яжемося з вами найближчим часом.';
      } catch {
        status.classList.add('err'); status.textContent = 'Не вдалося надіслати заявку. Зателефонуйте нам або напишіть у Telegram.';
      } finally { btn.disabled = false; }
    });
  }


  // Floating contact: gold button opens the list of messengers
  const fc = $('[data-float]');
  if (fc) {
    const btn = $('.float-contact__toggle', fc);
    const links = $$('.float-contact__list a', fc);
    const setOpen = (open) => {
      fc.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', String(open));
      links.forEach(a => { a.tabIndex = open ? 0 : -1; });
    };
    setOpen(false);
    btn.addEventListener('click', () => setOpen(!fc.classList.contains('is-open')));
    document.addEventListener('click', (e) => { if (!fc.contains(e.target)) setOpen(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && fc.classList.contains('is-open')) { setOpen(false); btn.focus(); } });
  }
  $$('[data-year]').forEach(n => { n.textContent = new Date().getFullYear(); });
})();
