// Ferrada Group — partner registration: section nav with progress, validation, demo/success dialog.
(() => {
  const form = document.querySelector('[data-partner]');
  if (!form) return;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const demo = document.documentElement.hasAttribute('data-demo');
  const sections = $$('.pcard', form), links = $$('[data-pnav]');
  let tried = false;

  const validInput = i => {
    const v = i.value.trim();
    if (i.type === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
    if (i.type === 'tel') return /^\+?[\d\s()\-]{8,20}$/.test(v);
    return v.length > 1;
  };
  const checkInput = i => {
    const ok = validInput(i), f = i.closest('.field');
    f.classList.toggle('is-error', !ok); $('.hint', f).hidden = ok; i.setAttribute('aria-invalid', !ok);
    return ok;
  };
  const checkGroup = g => {
    const ok = $$('input', g).some(i => i.checked);
    g.classList.toggle('is-error', !ok); $('.hint', g).hidden = ok;
    return ok;
  };
  const checkConsents = c => {
    const boxes = $$('input', c), ok = boxes.every(i => i.checked);
    boxes.forEach(i => i.closest('.consent').classList.toggle('is-error', !i.checked));
    $('.hint', c).hidden = ok;
    return ok;
  };
  const sectionOk = (s, show) => {
    const res = [
      ...$$('input[required]:not([type=checkbox])', s).map(i => show ? checkInput(i) : validInput(i)),
      ...$$('.pgroup[data-required]', s).map(g => show ? checkGroup(g) : $$('input', g).some(i => i.checked)),
      ...$$('.consents', s).map(c => show ? checkConsents(c) : $$('input', c).every(i => i.checked)),
    ];
    return res.every(Boolean);
  };
  const paint = () => sections.forEach(s => {
    const a = $(`[data-pnav="${s.id}"]`), ok = sectionOk(s, false);
    a.classList.toggle('is-done', ok);
    a.classList.toggle('is-error', tried && !ok);
  });

  form.addEventListener('input', e => {
    const t = e.target;
    if (tried || t.closest('.is-error')) {
      if (t.matches('input[required]:not([type=checkbox])')) checkInput(t);
      const g = t.closest('.pgroup[data-required]'); if (g) checkGroup(g);
      const c = t.closest('.consents'); if (c) checkConsents(c);
    }
    paint();
  });
  $$('input[required]:not([type=checkbox])', form).forEach(i => i.addEventListener('blur', () => { if (i.value) checkInput(i); }));

  // current section highlight
  const io = new IntersectionObserver(entries => entries.forEach(en => {
    if (en.isIntersecting) links.forEach(a => a.toggleAttribute('aria-current', a.dataset.pnav === en.target.id));
  }), { rootMargin: '-40% 0px -55% 0px' });
  sections.forEach(s => io.observe(s));

  form.addEventListener('submit', async e => {
    e.preventDefault();
    tried = true;
    const ok = sections.map(s => sectionOk(s, true)).every(Boolean);
    paint();
    const status = $('.form-status', form);
    status.textContent = ''; status.className = 'form-status';
    if (!ok) {
      const bad = $('[aria-invalid=true], .pgroup.is-error input, .consent.is-error input', form);
      bad?.closest('.pcard').scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => bad?.focus({ preventScroll: true }), 400);
      return;
    }
    const done = () => {
      const d = $('#partner-sent');
      $$('[data-demo-note]', d).forEach(n => { n.hidden = !demo; });
      form.reset(); tried = false; paint(); d.showModal();
    };
    if (demo) { done(); return; }
    const btn = $('button[type=submit]', form);
    btn.disabled = true; btn.setAttribute('aria-busy', 'true'); status.textContent = T('Надсилаємо…');
    try {
      const data = new FormData(form), body = {};
      for (const [k, v] of data) body[k] = k in body ? [].concat(body[k], v) : v;
      const res = await fetch(form.action, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error(res.status);
      status.textContent = ''; done();
    } catch {
      status.classList.add('err'); status.textContent = T('Не вдалося надіслати заявку. Спробуйте ще раз або напишіть нам у Telegram.');
    } finally { btn.disabled = false; btn.removeAttribute('aria-busy'); document.dispatchEvent(new Event('ferrada:sent')); }
  });
  paint();
})();
