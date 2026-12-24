// Ferrada Group — UI behaviour: header, menu, language, slider, accordion, tabs, form.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  // A photo that fails to load hides itself; its frame shows brand green with the logo instead of a broken-image icon.
  // One dropped request must not leave it that way, so it is asked for again after 1 s and 4 s, and shown once it arrives.
  const retries = new WeakMap();
  const markBroken = (img, on) => { img.classList.toggle('is-broken', on); img.parentElement?.classList.toggle('no-photo', on); };
  const broken = img => {
    markBroken(img, true);
    const n = retries.get(img) || 0;
    if (n > 1) return;
    retries.set(img, n + 1);
    setTimeout(() => { img.loading = 'eager'; img.src = img.src; }, n ? 4000 : 1000);
  };
  addEventListener('error', e => { if (e.target.tagName === 'IMG') broken(e.target); }, true);
  document.addEventListener('load', e => { if (e.target.tagName === 'IMG' && e.target.classList.contains('is-broken')) markBroken(e.target, false); }, true);
  $$('img').forEach(img => { if (img.complete && img.getAttribute('src') && !img.naturalWidth) broken(img); });

  // Header stays in place (sticky); the client did not want it to slide away on scroll.
  const headerEl = $('.header');
  if (headerEl) {
    const glass = () => headerEl.classList.toggle('is-scrolled', scrollY > 40);
    addEventListener('scroll', glass, { passive: true }); glass();
  }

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
    const ms = 3600; // 40% faster than the first 6 s, client's request root.style.setProperty('--slide-ms', ms + 'ms');
    let i = 0, visible = false;
    slides.forEach((_, n) => {
      const b = document.createElement('button');
      b.setAttribute('role', 'tab'); b.setAttribute('aria-label', T('Слайд {n}', { n: n + 1 })); b.innerHTML = '<span></span>';
      b.addEventListener('click', () => go(n)); bars.append(b);
    });
    const dots = $$('button', bars);
    function go(n) {
      i = (n + slides.length) % slides.length;
      slides.forEach((s, k) => { s.classList.toggle('is-active', k === i); s.setAttribute('aria-hidden', k !== i); });
      dots.forEach((d, k) => { d.classList.remove('is-active'); d.classList.toggle('is-done', k < i); d.setAttribute('aria-selected', k === i); });
      void dots[i].offsetWidth; dots[i].classList.add('is-active');
      // Load the next photo now, so the change never waits for the network.
      slides[(i + 1) % slides.length].querySelectorAll('img[loading=lazy]').forEach(img => { img.loading = 'eager'; });
    }
    // The gold bar drives the change: when its fill animation ends, the next slide comes. Pausing the bar
    // (hover, focus, slider off screen) pauses the slider at the same point, so the two never drift apart.
    bars.addEventListener('animationend', e => { if (e.target.parentElement === dots[i]) go(i + 1); });
    const schedule = () => root.classList.toggle('offscreen', !visible);
    $('[data-prev]', root).addEventListener('click', () => go(i - 1));
    $('[data-next]', root).addEventListener('click', () => go(i + 1));
    // The slider keeps playing at all times (no pause on hover or focus).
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
      t.dispatchEvent(new CustomEvent('tabselect', { bubbles: true }));
    };
    tabs.forEach((t, n) => {
      t.addEventListener('click', () => select(t));
      t.addEventListener('keydown', e => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (d) { const nx = tabs[(n + d + tabs.length) % tabs.length]; select(nx); nx.focus(); }
      });
    });
  });

  // Footer locations: phones show a short list, the button opens the rest.
  $('[data-loc-more]')?.addEventListener('click', e => { e.currentTarget.closest('.footer__group').classList.add('is-open'); });

  // Marquee: duplicate the track once so translateX(-50%) loops seamlessly; speed ≈ 60 px/s as in the prototype.
  $$('[data-marquee]').forEach(track => {
    track.append(...[...track.children].map(li => { const c = li.cloneNode(true); c.setAttribute('aria-hidden', 'true'); return c; }));
    const fit = () => track.style.setProperty('--marquee-s', (track.scrollWidth / 2 / 60) + 's');
    fit(); addEventListener('resize', fit);
  });

  // Lead forms: client-side checks, honeypot, POST to the backend.
  // Preview builds set <html data-demo>: nothing is sent anywhere, the visitor sees a demo notice.
  const demo = document.documentElement.hasAttribute('data-demo');
  $$('form[data-lead]').forEach(form => {
    const status = $('.form-status', form);
    // data-success="#dialog-id": show that dialog instead of the inline message (the demo note inside shows on previews)
    const success = () => {
      const d = form.dataset.success && $(form.dataset.success);
      if (!d?.showModal) return false;
      $$('[data-demo-note]', d).forEach(n => { n.hidden = !demo; });
      status.textContent = ''; d.showModal(); return true;
    };
    const check = input => {
      const f = input.closest('.field'), hint = f && $('.hint', f);
      let ok = input.type === 'checkbox' ? input.checked : input.value.trim().length > 1;
      if (input.type === 'tel') ok = /^\+?[\d\s()\-]{9,20}$/.test(input.value.trim());
      if (input.type === 'email') ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.value.trim());
      if (f) f.classList.toggle('is-error', !ok);
      if (hint) hint.hidden = ok;
      input.setAttribute('aria-invalid', !ok);
      return ok;
    };
    $$('[required]', form).forEach(i => i.addEventListener('blur', () => i.value && check(i)));
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const ok = $$('[required]', form).map(check).every(Boolean);
      if (!ok) { $('[aria-invalid=true]', form)?.focus(); return; }
      const btn = $('button[type=submit]', form);
      status.className = 'form-status';
      if (demo) {
        form.reset();
        if (success()) return;
        status.classList.add('ok');
        status.textContent = T('Демо-версія сайту: заявки поки не надсилаються. Зателефонуйте нам або напишіть у Telegram.');
        return;
      }
      btn.disabled = true; btn.setAttribute('aria-busy', 'true'); status.textContent = T('Надсилаємо…');
      try {
        const res = await fetch(form.action, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(form))) });
        if (!res.ok) throw new Error(res.status);
        form.reset(); if (success()) return; status.classList.add('ok'); status.textContent = T('Дякуємо! Ми зв’яжемося з вами найближчим часом.');
      } catch {
        status.classList.add('err'); status.textContent = T('Не вдалося надіслати заявку. Зателефонуйте нам або напишіть у Telegram.');
      } finally { btn.disabled = false; btn.removeAttribute('aria-busy'); document.dispatchEvent(new Event('ferrada:sent')); }
    });
  });

  // Cloudflare Turnstile: the server says whether it is on (/api/config). The widget puts a hidden
  // cf-turnstile-response input into the form, so the existing submit code sends the token as is.
  const forms = $$('form[data-lead], form[data-partner]');
  if (!demo && forms.length && location.protocol === 'https:') {
    fetch('/api/config', { headers: { Accept: 'application/json' } })
      .then(r => (r.ok ? r.json() : null))
      .then(cfg => {
        if (!cfg || !cfg.siteKey) return;
        window.ferradaTurnstile = () => forms.forEach(form => {
          const slot = document.createElement('div');
          slot.className = 'ts-slot';
          const submit = $('button[type=submit]', form);
          (submit ? submit.parentElement === form ? submit : submit.parentElement : form).before(slot);
          window.turnstile.render(slot, { sitekey: cfg.siteKey, action: form.matches('[data-partner]') ? 'partner' : 'enquiry', appearance: 'interaction-only', language: window.LANG === 'uk' ? 'uk' : window.LANG });
        });
        const s = document.createElement('script');
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=ferradaTurnstile';
        s.async = true; document.head.append(s);
      })
      .catch(() => {});
  }
  // After a successful send the token is used up: get a fresh one for the next submit.
  document.addEventListener('ferrada:sent', () => window.turnstile && $$('.ts-slot').forEach(s => window.turnstile.reset(s)));

  // Phone links on a computer: tel: would ask Windows/macOS for a calling app (Phone Link, Skype, FaceTime…).
  // There we copy the number and say so; phones and tablets still dial.
  const canDial = matchMedia('(hover: none) and (pointer: coarse)').matches;
  if (!canDial) {
    let toast, hideT;
    const show = msg => {
      if (!toast) { toast = document.createElement('div'); toast.className = 'toast'; toast.setAttribute('role', 'status'); document.body.append(toast); }
      toast.textContent = msg; toast.classList.add('is-on');
      clearTimeout(hideT); hideT = setTimeout(() => toast.classList.remove('is-on'), 3500);
    };
    const pretty = n => n.replace(/^\+41(\d{2})(\d{3})(\d{2})(\d{2})$/, '+41 $1 $2 $3 $4').replace(/^\+380(\d{2})(\d{3})(\d{2})(\d{2})$/, '+380 $1 $2 $3 $4');
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href^="tel:"]');
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      const num = pretty(a.getAttribute('href').slice(4));
      const done = () => show(T('Номер {num} скопійовано', { num }));
      (navigator.clipboard ? navigator.clipboard.writeText(num) : Promise.reject()).then(done, () => show(T('Наш номер: {num}', { num })));
    });
  }

  // Home page: "Кейси" and "Блог" point to sections; mark the link while its section is on screen.
  const spy = $$('.nav a[href*="#"]').map(a => [a, document.getElementById(a.getAttribute('href').split('#')[1])])
    .filter(([a, s]) => s && a.pathname.replace(/index\.html$/, '') === location.pathname.replace(/index\.html$/, ''));
  if (spy.length) {
    let raf = 0;
    const mark = () => {
      raf = 0;
      // Lit from the moment the section reaches 60% of the screen until less than 120px of it is left under the header.
      const head = $('.header')?.getBoundingClientRect().bottom || 0;
      const cur = spy.find(([, s]) => { const r = s.getBoundingClientRect(); return r.top <= innerHeight * 0.6 && r.bottom > head + 120; });
      spy.forEach(([a]) => (cur && a === cur[0] ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    };
    addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(mark); }, { passive: true });
    addEventListener('resize', mark); mark();
  }

  // Any other dialog: [data-close] buttons and a click on the backdrop close it.
  $$('dialog:not(#contacts)').forEach(d => {
    $$('[data-close]', d).forEach(b => b.addEventListener('click', () => d.close()));
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
  });

  // Contact popup: any [data-contact] link opens it; Esc and the close button close it.
  const dlg = $('#contacts');
  if (dlg && dlg.showModal) {
    $$('[data-contact]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      document.body.classList.remove('menu-open');
      dlg.showModal();
    }));
    $('[data-close]', dlg).addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    if (location.hash === '#contacts') dlg.showModal();
  }

  // Privacy policy popup, opened from the footer link.
  const pdlg = $('#privacy');
  if (pdlg && pdlg.showModal) {
    $$('[data-privacy]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); pdlg.showModal(); }));
    $('[data-close]', pdlg).addEventListener('click', () => pdlg.close());
    pdlg.addEventListener('click', e => { if (e.target === pdlg) pdlg.close(); });
    if (location.hash === '#privacy') pdlg.showModal();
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
