// Ferrada Group — business sale page: hero slider (crossfade, arrows, dots, autoplay paused on hover/focus).
(() => {
  const root = document.querySelector('[data-bslider]');
  if (!root) return;
  const slides = [...root.querySelectorAll('.bslider__slide')], dots = [...root.querySelectorAll('.bslider__dot')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let i = 0, timer = null;
  const go = n => {
    i = (n + slides.length) % slides.length;
    slides.forEach((s, k) => { s.classList.toggle('is-active', k === i); s.setAttribute('aria-hidden', k !== i); });
    dots.forEach((d, k) => d.setAttribute('aria-current', k === i));
  };
  const play = () => { if (!reduced) { clearInterval(timer); timer = setInterval(() => go(i + 1), 6000); } };
  const stop = () => clearInterval(timer);
  root.querySelectorAll('[data-dir]').forEach(b => b.addEventListener('click', () => { go(i + +b.dataset.dir); play(); }));
  dots.forEach((d, k) => d.addEventListener('click', () => { go(k); play(); }));
  root.addEventListener('mouseenter', stop); root.addEventListener('mouseleave', play);
  root.addEventListener('focusin', stop); root.addEventListener('focusout', play);
  play();
  // First photo zooms out on load too (CSS holds it at 1.12 until the slider is ready).
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('is-ready')));
})();
