// Cases page: cases.html#dubai opens that case, and the language menu keeps the open case.
(() => {
  const root = document.querySelector('[data-cases]');
  if (!root) return;
  const langs = [...document.querySelectorAll('.lang__menu a')].map(a => [a, a.getAttribute('href')]);
  const keep = name => langs.forEach(([a, href]) => a.setAttribute('href', href + '#' + name));

  root.addEventListener('tabselect', e => {
    const name = e.target.dataset.case;
    history.replaceState(null, '', '#' + name);
    keep(name);
    // The panel was hidden, so its entrances have not been seen yet: let them play.
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.getElementById('case-' + name).querySelectorAll('[data-reveal], [data-inview]').forEach(n => n.classList.remove('is-in', 'is-done'));
    }
  });

  const open = () => {
    const tab = [...root.querySelectorAll('[data-case]')].find(t => '#' + t.dataset.case === location.hash);
    if (tab && tab.getAttribute('aria-selected') !== 'true') tab.click();
    else if (tab) keep(tab.dataset.case);
  };
  open();
  addEventListener('hashchange', open);
})();
