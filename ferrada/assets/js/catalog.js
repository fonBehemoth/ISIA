// Ferrada Group — catalog: filter bar popovers, all-filters drawer, tags, sorting, paging.
// Filtering runs on the cards in the page. Price, bedrooms and the drawer's extra sections have no data on the
// demo cards yet, so they show as tags but don't hide cards; the CMS will supply those fields.
(() => {
  const form = document.querySelector('[data-filters]');
  if (!form) return;
  form.addEventListener('submit', e => e.preventDefault()); // filters apply live; Enter must not reload the page
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const grid = $('[data-grid]'), cards = $$('[data-obj]', grid);
  const PAGE = 12;

  const LOC = Object.fromEntries($$('#loc-list li').map(li => [li.dataset.loc, $('.loc__name', li).textContent]));
  const TYPE = Object.fromEntries($$('input[name=type]').map(i => [i.value, i.closest('label').textContent.trim()]));
  const INVEST = Object.fromEntries($$('input[name=invest]').map(i => [i.value, i.closest('label').textContent.trim()]));
  const BEDS = ['', '1+', '2+', '3+', '4+', '5+'];
  const CUR = { EUR: '€', USD: '$', UAH: '₴' };
  const RATE = { USD: 1, EUR: 0.86, UAH: 41.8 }; // demo rates, same as the object page

  const empty = () => ({ loc: new Set(), type: new Set(), invest: new Set(), beds: 0, price: { cur: 'EUR', min: null, max: null }, extra: new Map() });
  let state = empty(), sort = 'new', shown = PAGE, page = 1;

  const plural = window.PLURAL;
  const objects = n => `${n} ${plural(n, 'об’єкт', 'об’єкти', 'об’єктів')}`;
  const money = n => n >= 1e6 ? T('{n} млн', { n: String(+(n / 1e6).toFixed(1)).replace('.', window.LANG === 'en' ? '.' : ',') }) : n >= 1e3 ? T('{n} тис.', { n: +(n / 1e3).toFixed(0) }) : String(n);
  const num = v => { const n = parseInt(String(v).replace(/\D/g, ''), 10); return Number.isFinite(n) ? n : null; };
  const bedsLabel = b => `${BEDS[b]} ${plural(b, 'спальня', 'спальні', 'спалень')}`;
  const priceLabel = p => {
    const c = CUR[p.cur];
    if (p.min != null && p.max != null) return MONEY(c, `${money(p.min)} – ${money(p.max)}`);
    if (p.max != null) return T('до {v}', { v: MONEY(c, money(p.max)) });
    if (p.min != null) return T('від {v}', { v: MONEY(c, money(p.min)) });
    return '';
  };

  // --- matching -------------------------------------------------------------------------------------------
  const matches = (card, s) => {
    const locs = card.dataset.loc.split(' ');
    if (s.loc.size && ![...s.loc].some(k => locs.includes(k))) return false;
    if (s.type.size && !s.type.has(card.dataset.type)) return false;
    if (s.invest.size && !s.invest.has(card.dataset.invest)) return false;
    // Price (stored in USD) and bedrooms filter only cards that carry the data; cards without it stay visible.
    const usd = +card.dataset.price;
    if (usd && (s.price.min != null || s.price.max != null)) {
      const v = usd * (RATE[s.price.cur] || 1);
      if (s.price.min != null && v < s.price.min) return false;
      if (s.price.max != null && v > s.price.max) return false;
    }
    if (s.beds && card.dataset.beds && +card.dataset.beds < s.beds) return false;
    return true;
  };
  const count = s => cards.filter(c => matches(c, s)).length;

  // --- tags -----------------------------------------------------------------------------------------------
  const tags = () => {
    const t = [];
    state.loc.forEach(k => t.push([LOC[k], () => state.loc.delete(k)]));
    const pl = priceLabel(state.price); if (pl) t.push([pl, () => { state.price.min = state.price.max = null; }]);
    state.type.forEach(k => t.push([TYPE[k], () => state.type.delete(k)]));
    if (state.beds) t.push([bedsLabel(state.beds), () => { state.beds = 0; }]);
    state.invest.forEach(k => t.push([INVEST[k], () => state.invest.delete(k)]));
    state.extra.forEach((set, name) => set.forEach(v => t.push([v, () => set.delete(v)])));
    return t;
  };
  const X = '<svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  // --- render ---------------------------------------------------------------------------------------------
  const setTrigger = (key, label) => {
    const btn = $(`.ftrig[data-key=${key}] .ftrig__btn`);
    $('[data-label]', btn).textContent = label || btn.dataset.default;
    btn.classList.toggle('is-set', !!label);
  };
  const several = (set, map, def) => set.size === 1 ? map[[...set][0]] : set.size ? `${def} · ${set.size}` : '';

  const render = () => {
    // controls mirror state
    $$('input[name=type]').forEach(i => { i.checked = state.type.has(i.value); });
    $$('input[name=invest]').forEach(i => { i.checked = state.invest.has(i.value); });
    $$('input[name=beds]').forEach(i => { i.checked = +i.value === state.beds; });
    setTrigger('price', priceLabel(state.price));
    setTrigger('type', several(state.type, TYPE, T('Тип об’єкта')));
    setTrigger('beds', state.beds ? bedsLabel(state.beds) : '');
    setTrigger('invest', several(state.invest, INVEST, T('Тип інвестицій')));
    $$('#loc-list li').forEach(li => li.setAttribute('aria-selected', state.loc.has(li.dataset.loc)));
    syncLocInput();

    const t = tags(), box = $('[data-tags]');
    box.replaceChildren(...t.map(([label, remove]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ftag'; b.innerHTML = `<span></span>${X}`;
      b.firstChild.textContent = label; b.setAttribute('aria-label', T('Прибрати фільтр: {v}', { v: label }));
      b.addEventListener('click', () => { remove(); update(); });
      return b;
    }));
    if (t.length) {
      const c = document.createElement('button');
      c.type = 'button'; c.className = 'ftags__clear'; c.textContent = T('Очистити все');
      c.addEventListener('click', resetAll); box.append(c);
    }
    box.hidden = !t.length;
    $('[data-fcount]').textContent = t.length ? ` (${t.length})` : '';

    // cards
    const hit = cards.filter(c => matches(c, state));
    const order = { new: (a, b) => a.dataset.order - b.dataset.order,
      cheap: (a, b) => (a.dataset.price || 0) - (b.dataset.price || 0), expensive: (a, b) => (b.dataset.price || 0) - (a.dataset.price || 0),
      'area-desc': (a, b) => (b.dataset.area || 0) - (a.dataset.area || 0), 'area-asc': (a, b) => (a.dataset.area || 0) - (b.dataset.area || 0) }[sort];
    hit.sort((a, b) => order(a, b) || a.dataset.order - b.dataset.order);
    const mobile = matchMedia('(max-width: 720px)').matches;
    const pages = Math.max(1, Math.ceil(hit.length / PAGE));
    page = Math.min(page, pages);
    const visible = mobile ? hit.slice(0, shown) : hit.slice((page - 1) * PAGE, page * PAGE);
    cards.forEach(c => { c.hidden = !visible.includes(c); });
    visible.forEach(c => grid.append(c));
    $$('[data-found]').forEach(p => { p.textContent = T('Знайдено {v}', { v: objects(hit.length) }); });

    const none = !hit.length;
    $('[data-empty]').hidden = !none; grid.hidden = none;
    // Nothing in the chosen places at all (whatever the other filters): offer a selection instead of "nothing found".
    const noPlace = none && state.loc.size > 0 && !count({ ...empty(), loc: state.loc });
    $('[data-empty-loc]').hidden = !noPlace; $('[data-empty-any]').hidden = noPlace;
    if (noPlace) {
      const names = [...state.loc].map(k => LOC[k]).join(', ');
      $('[data-empty-loc-title]').textContent = T('{loc}: підберемо об’єкт під ваш запит', { loc: names });
      $('[data-empty-loc-value]').defaultValue = names; // defaultValue: form.reset() after sending keeps it
    }
    if (none && !$('[data-suggest]').children.length) {
      $('[data-suggest]').append(...cards.slice(0, 4).map(c => { const n = c.cloneNode(true); n.hidden = false; n.removeAttribute('data-obj'); return n; }));
    }
    pager(pages, none || mobile);
    const more = $('[data-more]');
    more.hidden = !mobile || none || shown >= hit.length;
    $('[data-more-label]').textContent = T('Показано {a} з {b}', { a: Math.min(shown, hit.length), b: hit.length });
  };

  const pager = (pages, hide) => {
    const nav = $('[data-pager]');
    nav.hidden = hide || pages < 2;
    if (nav.hidden) return;
    const link = (n, label = n, cls = '') => {
      const a = document.createElement('a');
      a.href = `#page-${n}`; a.textContent = label; if (cls) a.className = cls;
      if (n === page && !cls) a.setAttribute('aria-current', 'page');
      a.addEventListener('click', e => { e.preventDefault(); page = n; render(); form.scrollIntoView({ behavior: 'smooth' }); });
      return a;
    };
    const arrow = (n, d, cls) => {
      const a = link(n, '', cls);
      a.setAttribute('aria-label', String(n));
      a.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="${d}" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
      return a;
    };
    const items = [];
    if (page > 1) items.push(arrow(page - 1, 'M15 6l-6 6 6 6', 'pager__prev'));
    for (let n = 1; n <= pages; n++) {
      if (n === 1 || n === pages || Math.abs(n - page) <= 2) items.push(link(n));
      else if (items.at(-1)?.tagName !== 'SPAN') { const s = document.createElement('span'); s.textContent = '…'; items.push(s); }
    }
    if (page < pages) items.push(arrow(page + 1, 'M9 6l6 6-6 6', 'pager__next'));
    nav.replaceChildren(...items);
  };

  const update = () => { page = 1; shown = PAGE; render(); };
  function resetAll() { state = empty(); closeAll(); if (drawer.open) drawer.close(); update(); }
  $$('[data-reset-all]').forEach(b => { if (!b.closest('[data-drawer]')) b.addEventListener('click', resetAll); });

  // --- popovers -------------------------------------------------------------------------------------------
  const closeAll = except => $$('[data-pop-root]').forEach(root => {
    if (root === except) return;
    $('[data-pop]', root).hidden = true;
    $('[aria-expanded]', root)?.setAttribute('aria-expanded', 'false');
  });
  const openPop = root => { closeAll(root); $('[data-pop]', root).hidden = false; $('[aria-expanded]', root).setAttribute('aria-expanded', 'true'); };
  $$('.ftrig, .fsort').forEach(root => {
    const btn = $('button', root);
    btn.addEventListener('click', () => ($('[data-pop]', root).hidden ? openPop(root) : closeAll()));
  });
  document.addEventListener('click', e => { if (!e.target.closest('[data-pop-root]')) closeAll(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { const open = $$('[data-pop-root]').find(r => !$('[data-pop]', r).hidden); if (open) { closeAll(); $('button, input', open).focus(); } } });

  $$('.ftrig [data-reset]').forEach(b => b.addEventListener('click', () => {
    const key = b.closest('.ftrig').dataset.key;
    if (key === 'price') { state.price.min = state.price.max = null; $$('[name="p-min"],[name="p-max"]').forEach(i => { i.value = ''; }); }
    if (key === 'type') state.type.clear();
    if (key === 'invest') state.invest.clear();
    if (key === 'beds') state.beds = 0;
    update();
  }));
  $$('input[name=type], input[name=invest]').forEach(i => i.addEventListener('change', () => {
    state[i.name][i.checked ? 'add' : 'delete'](i.value); update();
  }));
  $$('input[name=beds]').forEach(i => i.addEventListener('change', () => { state.beds = +i.value; update(); }));
  $$('input[name=p-cur]').forEach(i => i.addEventListener('change', () => { state.price.cur = i.value; update(); }));
  $$('[name="p-min"],[name="p-max"]').forEach(i => {
    i.addEventListener('input', () => { const n = num(i.value); i.value = n == null ? '' : n.toLocaleString('uk-UA'); });
    i.addEventListener('change', () => { state.price[i.name.slice(2)] = num(i.value); update(); });
  });

  // sort
  $$('[data-sort]').forEach(li => li.addEventListener('click', () => {
    sort = li.dataset.sort;
    $$('[data-sort]').forEach(o => o.setAttribute('aria-selected', o === li));
    $('[data-sort-label]').textContent = li.textContent.trim().toLowerCase();
    closeAll(); update();
  }));

  // --- location search ------------------------------------------------------------------------------------
  const locRoot = $('.fsearch'), locInput = $('[data-loc-input]'), locClear = $('[data-loc-clear]');
  const locItems = $$('#loc-list li');
  let active = -1;
  function syncLocInput() {
    if (document.activeElement !== locInput) locInput.value = [...state.loc].map(k => LOC[k]).join(', ');
    locClear.hidden = !locInput.value;
  }
  const filterLoc = q => {
    q = q.trim().toLowerCase();
    let any = false;
    locItems.forEach(li => { const show = !q || li.textContent.toLowerCase().includes(q); li.hidden = !show; any ||= show; });
    $('.loc__empty').hidden = any; active = -1; highlight();
  };
  const highlight = () => {
    const vis = locItems.filter(li => !li.hidden);
    locItems.forEach(li => li.classList.remove('is-active'));
    const cur = vis[active];
    if (cur) { cur.classList.add('is-active'); cur.scrollIntoView({ block: 'nearest' }); locInput.setAttribute('aria-activedescendant', cur.id); }
    else locInput.removeAttribute('aria-activedescendant');
  };
  const openLoc = () => { openPop(locRoot); locInput.setAttribute('aria-expanded', 'true'); };
  locInput.addEventListener('focus', () => { locInput.value = ''; filterLoc(''); openLoc(); });
  locInput.addEventListener('blur', () => setTimeout(() => { if (!locRoot.contains(document.activeElement)) syncLocInput(); }, 150));
  locInput.addEventListener('input', () => { filterLoc(locInput.value); openLoc(); locClear.hidden = !locInput.value; });
  locInput.addEventListener('keydown', e => {
    const vis = locItems.filter(li => !li.hidden);
    if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(active + 1, vis.length - 1); highlight(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(active - 1, 0); highlight(); }
    else if (e.key === 'Enter') { e.preventDefault(); const li = vis[Math.max(active, 0)]; if (li) toggleLoc(li); }
  });
  const toggleLoc = li => {
    const k = li.dataset.loc;
    state.loc.has(k) ? state.loc.delete(k) : state.loc.add(k);
    locInput.value = ''; filterLoc(''); update(); locInput.focus();
  };
  locItems.forEach(li => li.addEventListener('mousedown', e => { e.preventDefault(); toggleLoc(li); }));
  locClear.addEventListener('click', () => { state.loc.clear(); locInput.value = ''; update(); locInput.blur(); closeAll(); });

  // --- drawer ---------------------------------------------------------------------------------------------
  const drawer = $('[data-drawer]');
  let wiped = false;
  const readDrawer = () => {
    const s = empty();
    $$('input[name=d-loc]:checked', drawer).forEach(i => s.loc.add(i.value));
    // keep places chosen in search that the drawer doesn't list (it shows countries), unless "reset all" was pressed
    if (!wiped) state.loc.forEach(k => { if (!$(`input[name=d-loc][value="${k}"]`, drawer)) s.loc.add(k); });
    $$('input[name=d-type]:checked', drawer).forEach(i => s.type.add(i.value));
    $$('input[name=d-invest]:checked', drawer).forEach(i => s.invest.add(i.value));
    s.beds = +($('input[name=d-beds]:checked', drawer)?.value || 0);
    s.price = { cur: $('input[name="d-p-cur"]:checked', drawer).value, min: num($('[name="d-p-min"]', drawer).value), max: num($('[name="d-p-max"]', drawer).value) };
    $$('input[name^="x-"]:checked', drawer).forEach(i => { if (!s.extra.has(i.name)) s.extra.set(i.name, new Set()); s.extra.get(i.name).add(i.value); });
    return s;
  };
  const writeDrawer = s => {
    $$('input[name=d-loc]', drawer).forEach(i => { i.checked = s.loc.has(i.value); });
    $$('input[name=d-type]', drawer).forEach(i => { i.checked = s.type.has(i.value); });
    $$('input[name=d-invest]', drawer).forEach(i => { i.checked = s.invest.has(i.value); });
    $$('input[name=d-beds]', drawer).forEach(i => { i.checked = +i.value === s.beds; });
    $$('input[name="d-p-cur"]', drawer).forEach(i => { i.checked = i.value === s.price.cur; });
    $('[name="d-p-min"]', drawer).value = s.price.min != null ? s.price.min.toLocaleString('uk-UA') : '';
    $('[name="d-p-max"]', drawer).value = s.price.max != null ? s.price.max.toLocaleString('uk-UA') : '';
    $$('input[name^="x-"]', drawer).forEach(i => { i.checked = !!s.extra.get(i.name)?.has(i.value); });
  };
  const drawerCount = () => { $('[data-apply-count]').textContent = objects(count(readDrawer())); };
  $('[data-drawer-open]').addEventListener('click', () => { closeAll(); wiped = false; writeDrawer(state); drawerCount(); drawer.showModal(); document.body.style.overflow = 'hidden'; });
  drawer.addEventListener('close', () => { document.body.style.overflow = ''; });
  $('[data-drawer-close]').addEventListener('click', () => drawer.close());
  drawer.addEventListener('click', e => { if (e.target === drawer) drawer.close(); });
  drawer.addEventListener('change', drawerCount);
  $$('[name="d-p-min"],[name="d-p-max"]', drawer).forEach(i => i.addEventListener('input', () => {
    const n = num(i.value); i.value = n == null ? '' : n.toLocaleString('uk-UA'); drawerCount();
  }));
  $('[data-reset-all]', drawer).addEventListener('click', () => { wiped = true; writeDrawer(empty()); drawerCount(); });
  $('[data-drawer-apply]').addEventListener('click', () => {
    state = readDrawer();
    $('[name="p-min"]').value = state.price.min != null ? state.price.min.toLocaleString('uk-UA') : '';
    $('[name="p-max"]').value = state.price.max != null ? state.price.max.toLocaleString('uk-UA') : '';
    $$('input[name=p-cur]').forEach(i => { i.checked = i.value === state.price.cur; });
    drawer.close(); update();
  });

  // mobile "show more"
  $('[data-more-btn]').addEventListener('click', () => { shown += PAGE; render(); });
  matchMedia('(max-width: 720px)').addEventListener('change', render);

  // Footer location links open the catalog already filtered: catalog.html?loc=spain-marbella
  new URLSearchParams(location.search).get('loc')?.split(',').forEach(k => { if (LOC[k]) state.loc.add(k); });
  render();
})();
