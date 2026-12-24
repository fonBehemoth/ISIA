// Ferrada Group — object page: gallery + lightbox, all photos, media tabs, share, currency switch, text clamp.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const photos = JSON.parse($('#photos-data')?.textContent || '[]');
  if (!photos.length) return;

  // --- lightbox -------------------------------------------------------------------------------------------
  const lb = $('[data-lightbox]'), img = $('[data-lb-img]'), count = $('[data-lb-count]');
  const thumbs = $$('.lb__thumb', lb);
  let cur = 0;
  const show = i => {
    cur = (i + photos.length) % photos.length;
    img.src = photos[cur].src; img.alt = photos[cur].alt;
    count.textContent = `${cur + 1} / ${photos.length}`;
    thumbs.forEach((t, n) => t.setAttribute('aria-current', n === cur));
    thumbs[cur].scrollIntoView({ block: 'nearest', inline: 'center' });
  };
  const openLb = i => { if (allph.open) allph.close(); show(i); lb.showModal(); document.body.style.overflow = 'hidden'; };
  $$('[data-photo]').forEach(b => b.addEventListener('click', () => openLb(+b.dataset.photo)));
  $('[data-prev]', lb).addEventListener('click', () => show(cur - 1));
  $('[data-next]', lb).addEventListener('click', () => show(cur + 1));
  thumbs.forEach(t => t.addEventListener('click', () => show(+t.dataset.go)));
  lb.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') show(cur - 1); if (e.key === 'ArrowRight') show(cur + 1); });
  let x0 = null;
  lb.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', e => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 40) show(cur + (dx < 0 ? 1 : -1));
  });

  // --- all photos / tabs ----------------------------------------------------------------------------------
  const allph = $('[data-allphotos]');
  const openAll = (tab = 'all', label = '') => {
    const plan = tab === 'plan';
    $('[data-plan]', allph).hidden = !plan;
    $$('.allph__item', allph).forEach(it => { it.hidden = plan || (tab !== 'all' && it.dataset.tabkey !== tab); });
    $('[data-allph-title]', allph).textContent = label || T('Усі фото ({n})', { n: photos.length });
    allph.showModal(); allph.scrollTop = 0; document.body.style.overflow = 'hidden';
  };
  $('[data-all-photos]')?.addEventListener('click', () => openAll());
  $$('[data-tab]').forEach(b => b.addEventListener('click', () => openAll(b.dataset.tab, $('.mtab__label', b).textContent)));
  [lb, allph].forEach(d => d.addEventListener('close', () => { if (!lb.open && !allph.open) document.body.style.overflow = ''; }));

  const strip = $('[data-mtabs]'), next = $('[data-mtabs-next]');
  if (strip && next) {
    const upd = () => { next.hidden = strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 4; };
    next.addEventListener('click', () => strip.scrollBy({ left: strip.clientWidth * 0.8, behavior: 'smooth' }));
    strip.addEventListener('scroll', upd, { passive: true }); addEventListener('resize', upd); upd();
  }

  // mobile slider counter
  const track = $('[data-mtrack]'), mcount = $('[data-mcount]');
  track?.addEventListener('scroll', () => {
    mcount.textContent = `${Math.round(track.scrollLeft / track.clientWidth) + 1} / ${photos.length}`;
  }, { passive: true });

  // --- share ----------------------------------------------------------------------------------------------
  const url = location.href.split('#')[0], title = document.title;
  const links = {
    telegram: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(title + ' ' + url)}`,
    email: `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(url)}`,
  };
  $$('[data-share-to]').forEach(a => { a.href = links[a.dataset.shareTo]; });
  const toast = msg => {
    let t = $('.toast');
    if (!t) { t = document.createElement('p'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
    const host = $('dialog[open]') || document.body; host.append(t);
    t.textContent = msg; t.classList.add('is-on');
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('is-on'), 2200);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); toast(T('Посилання скопійовано')); }
    catch { toast(T('Не вдалося скопіювати посилання')); }
  };
  $$('[data-share]').forEach(root => {
    const btn = $('.share__btn', root), menu = $('.share__menu', root);
    const set = open => { menu.hidden = !open; btn.setAttribute('aria-expanded', open); };
    btn.addEventListener('click', e => { e.stopPropagation(); set(menu.hidden); });
    document.addEventListener('click', e => { if (!root.contains(e.target)) set(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { set(false); btn.focus(); } });
    $('[data-share-copy]', root).addEventListener('click', () => { copy(); set(false); });
  });
  $$('[data-share-native]').forEach(b => b.addEventListener('click', async () => {
    if (navigator.share) { try { await navigator.share({ title, url }); } catch { /* cancelled */ } }
    else copy();
  }));

  // --- currency -------------------------------------------------------------------------------------------
  // Demo rates; on the real site the CMS stores the price and the rate date.
  const RATE = { USD: 1, EUR: 0.86, UAH: 41.8 }, SIGN = { USD: '$', EUR: '€', UAH: '₴' };
  const fmt = (n, c) => {
    const v = Math.round(n * RATE[c]);
    const s = (c === 'USD' || v < 1e5 ? v : Math.round(v / 1000) * 1000).toLocaleString('uk-UA').replace(/\s/g, '\u00a0');
    return (c === 'USD' ? '' : '≈ ') + (c === 'UAH' ? `${s} ₴` : MONEY(SIGN[c], s));
  };
  $$('[data-currency] input').forEach(i => i.addEventListener('change', () => {
    $$('[data-price-usd]').forEach(el => { el.textContent = fmt(+el.dataset.priceUsd, i.value); });
    $('[data-rate-note]').hidden = i.value === 'USD';
  }));

  // --- read more ------------------------------------------------------------------------------------------
  const clamp = $('[data-clamp]'), tog = $('[data-clamp-toggle]');
  if (clamp && tog) {
    const fits = () => { if (!clamp.classList.contains('is-open')) tog.hidden = clamp.scrollHeight <= clamp.clientHeight + 2; };
    tog.addEventListener('click', () => {
      const open = clamp.classList.toggle('is-open');
      tog.setAttribute('aria-expanded', open);
      $('span', tog).textContent = open ? T('Згорнути') : T('Читати повністю');
    });
    addEventListener('resize', fits); fits();
  }
})();

// --- interactive map ------------------------------------------------------------------------------------
// The static map picture shows first. When the map comes near the screen, Leaflet (self-hosted) and the
// OpenStreetMap tiles load and replace it. Wheel zoom stays off until the map is clicked, so the page scrolls.
(() => {
  const fig = document.querySelector('.omap[data-lat][data-lng]');
  if (!fig) return;
  const base = new URL('../vendor/leaflet/', document.currentScript.src);
  const load = () => new Promise((ok, fail) => {
    const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: base + 'leaflet.css' });
    const js = Object.assign(document.createElement('script'), { src: base + 'leaflet.js', onload: ok, onerror: fail });
    document.head.append(css, js);
  });
  const start = async () => {
    await load();
    const L = window.L, at = [+fig.dataset.lat, +fig.dataset.lng];
    const box = document.createElement('div');
    box.className = 'omap__live';
    fig.append(box);
    const map = L.map(box, { center: at, zoom: +fig.dataset.zoom || 14, scrollWheelZoom: false, attributionControl: true });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(map);
    const pin = fig.querySelector('.omap__pin')?.getAttribute('src');
    const marker = L.marker(at, { icon: L.divIcon({ className: 'omap__marker', html: pin ? `<img src="${pin}" alt="" width="32" height="32">` : '', iconSize: [32, 32], iconAnchor: [16, 30] }) }).addTo(map);
    const label = fig.querySelector('.omap__badge')?.textContent;
    if (label) marker.bindTooltip(label, { permanent: true, direction: 'top', offset: [0, -30], className: 'omap__tip' });
    map.once('click', () => map.scrollWheelZoom.enable());
    map.whenReady(() => fig.classList.add('is-live'));
  };
  new IntersectionObserver((entries, io) => {
    if (entries.some(e => e.isIntersecting)) { io.disconnect(); start().catch(() => {}); }
  }, { rootMargin: '400px 0px' }).observe(fig);
})();
