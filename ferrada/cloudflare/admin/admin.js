// Ferrada admin: objects, leads, media, audit. Plain DOM, no inline handlers (strict CSP).
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const view = $('#view'), title = $('#view-title'), actions = $('#view-actions'), status = $('#status');
  let me = null;

  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.flat().filter(x => x != null && x !== false));
    return n;
  };
  const say = (msg, kind = '') => { status.textContent = msg; status.className = 'status ' + kind; if (kind === 'ok') setTimeout(() => { if (status.textContent === msg) status.textContent = ''; }, 4000); };
  const when = iso => iso ? new Date(iso).toLocaleString('uk-UA', { dateStyle: 'short', timeStyle: 'short' }) : '';
  const money = n => n == null ? '—' : '$' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');

  async function api(path, { method = 'GET', body, raw, headers = {} } = {}) {
    const opts = { method, headers: { Accept: 'application/json', ...headers }, credentials: 'same-origin' };
    if (body !== undefined) { opts.body = JSON.stringify(body); opts.headers['Content-Type'] = 'application/json'; }
    if (raw) opts.body = raw;
    const res = await fetch(path, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || 'Помилка ' + res.status), { status: res.status });
    return data;
  }

  // ---------- objects list ----------
  const STATUS = { draft: 'Чернетка', published: 'Опубліковано', hidden: 'Приховано' };
  async function objects() {
    title.textContent = 'Об’єкти';
    actions.replaceChildren(el('a', { class: 'btn btn--primary', href: '#object/new' }, 'Додати об’єкт'));
    const list = await api('/api/admin/objects');
    const rows = list.map((o, i) => el('tr', {},
      el('td', { class: 'thumb' }, o.photo ? el('img', { src: o.photo, alt: '', width: 72, height: 48, loading: 'lazy' }) : ''),
      el('td', {}, el('a', { href: '#object/' + o.id, class: 'strong' }, o.title), el('div', { class: 'muted' }, '/object/' + o.slug)),
      el('td', {}, o.country || '—'),
      el('td', {}, money(o.priceUsd)),
      el('td', {}, el('span', { class: 'tag tag--' + o.status }, STATUS[o.status])),
      el('td', { class: 'muted' }, when(o.updatedAt), el('br'), o.updatedBy),
      el('td', { class: 'order' },
        el('button', { type: 'button', class: 'icon', 'aria-label': 'Вище', disabled: i === 0, onclick: () => move(i, -1) }, '↑'),
        el('button', { type: 'button', class: 'icon', 'aria-label': 'Нижче', disabled: i === list.length - 1, onclick: () => move(i, 1) }, '↓'))));
    async function move(i, d) {
      const ids = list.map(o => o.id); [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
      try { await api('/api/admin/objects/order', { method: 'PUT', body: { ids } }); say('Порядок збережено', 'ok'); route(); } catch (e) { say(e.message, 'err'); }
    }
    view.replaceChildren(list.length ? el('table', { class: 'table' },
      el('thead', {}, el('tr', {}, ['', 'Назва', 'Країна', 'Ціна', 'Статус', 'Змінено', 'Порядок'].map(h => el('th', {}, h)))),
      el('tbody', {}, rows)) : el('p', { class: 'muted' }, 'Об’єктів ще немає.'));
  }

  // ---------- object editor ----------
  const EMPTY = { slug: '', title: '', country: '', place: '', locs: [], type: '', invest: '', badge: '', cardSub: '', priceUsd: null, bedrooms: null, bathrooms: null,
    area: null, plot: null, floors: null, year: null, description: '', features: [], address: '', mapsQuery: '', lat: null, lng: null, mapImage: null, mapBadge: '', areaText: '',
    nearby: [], photos: [], plan: null, agent: { name: '', role: '', photo: '' }, seoTitle: '', seoDescription: '' };
  const translit = s => s.toLowerCase().replace(/[’'ʼ]/g, '').split('').map(c => ({ а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia', ы: 'y', э: 'e', ё: 'e', ъ: '' }[c] ?? c)).join('').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

  async function editor(id) {
    const isNew = id === 'new';
    let rec = isNew ? { status: 'draft', revision: 0, data: structuredClone(EMPTY) } : await api('/api/admin/objects/' + id);
    const d = { ...structuredClone(EMPTY), ...rec.data, agent: { ...EMPTY.agent, ...(rec.data.agent || {}) } };
    title.textContent = isNew ? 'Новий об’єкт' : d.title;
    actions.replaceChildren();
    const form = $('#t-object').content.firstElementChild.cloneNode(true);
    const opts = me.options;
    $$('select[data-options]', form).forEach(s => s.append(el('option', { value: '' }, '—'), ...Object.entries(opts[s.dataset.options]).map(([k, v]) => el('option', { value: k }, v))));
    const field = name => form.elements.namedItem(name);
    for (const k of ['title', 'slug', 'country', 'place', 'type', 'invest', 'badge', 'cardSub', 'priceUsd', 'bedrooms', 'bathrooms', 'area', 'plot', 'floors', 'year', 'description', 'address', 'mapsQuery', 'lat', 'lng', 'mapBadge', 'areaText', 'seoTitle', 'seoDescription']) {
      field(k).value = d[k] ?? '';
    }
    field('lat').value = d.lat ?? ''; field('lng').value = d.lng ?? '';
    field('agent.name').value = d.agent.name; field('agent.role').value = d.agent.role;
    field('status').value = rec.status;
    const slugOut = $('[data-slug-preview]', form);
    let slugTouched = !isNew;
    field('slug').addEventListener('input', () => { slugTouched = true; slugOut.textContent = field('slug').value; });
    field('title').addEventListener('input', () => { if (!slugTouched) field('slug').value = translit(field('title').value); slugOut.textContent = field('slug').value; });
    slugOut.textContent = d.slug;
    const preview = $('[data-preview]', form);
    const setPreview = () => { preview.href = '/admin/preview/' + (field('slug').value || d.slug); preview.hidden = isNew; };
    setPreview();
    $('[data-meta]', form).textContent = isNew ? '' : `Версія ${rec.revision} · змінено ${when(rec.updatedAt)} · ${rec.updatedBy}`;

    // checkboxes
    for (const box of $$('[data-checks]', form)) {
      const key = box.dataset.checks, set = new Set(d[key]);
      box.append(...Object.entries(opts[key === 'locs' ? 'locs' : 'features']).map(([k, v]) => el('label', { class: 'check' },
        el('input', { type: 'checkbox', value: k, checked: set.has(k), onchange: e => { e.target.checked ? set.add(k) : set.delete(k); d[key] = [...set]; } }), v)));
    }

    // photos
    const photoList = $('[data-photos]', form);
    let redrawLangs = () => {}; // set once the translation panels exist
    const drawPhotos = () => photoList.replaceChildren(...d.photos.map((p, i) => el('li', { class: 'photo' },
      el('img', { src: p.src, alt: '', width: 160, height: 107, loading: 'lazy' }),
      el('input', { value: p.alt, placeholder: 'Опис фото (для незрячих і Google)', maxlength: 200, oninput: e => { p.alt = e.target.value; } }),
      el('select', { onchange: e => { p.tab = e.target.value; } }, Object.entries(opts.tabs).map(([k, v]) => el('option', { value: k, selected: p.tab === k }, v))),
      el('div', { class: 'photo__tools' },
        el('button', { type: 'button', class: 'icon', 'aria-label': 'Вище', disabled: i === 0, onclick: () => { [d.photos[i - 1], d.photos[i]] = [d.photos[i], d.photos[i - 1]]; drawPhotos(); } }, '↑'),
        el('button', { type: 'button', class: 'icon', 'aria-label': 'Нижче', disabled: i === d.photos.length - 1, onclick: () => { [d.photos[i + 1], d.photos[i]] = [d.photos[i], d.photos[i + 1]]; drawPhotos(); } }, '↓'),
        el('button', { type: 'button', class: 'icon icon--danger', 'aria-label': 'Прибрати фото', onclick: () => { d.photos.splice(i, 1); drawPhotos(); redrawLangs(); } }, '×')))));
    drawPhotos();
    const addPhotos = srcs => { d.photos.push(...srcs.map(src => ({ src, alt: '', tab: 'ext' }))); drawPhotos(); redrawLangs(); };
    $('[data-upload=photos]', form).addEventListener('change', async e => { addPhotos(await uploadFiles(e.target.files)); e.target.value = ''; });
    $('[data-pick=photos]', form).addEventListener('click', async () => { const src = await pick(); if (src) addPhotos([src]); });

    // single images: plan, map, agent photo
    for (const box of $$('[data-single]', form)) {
      const key = box.dataset.single;
      const get = () => key === 'agent.photo' ? (d.agent.photo ? { src: d.agent.photo } : null) : d[key];
      const set = v => { if (key === 'agent.photo') d.agent.photo = v ? v.src : ''; else d[key] = v; draw(); redrawLangs(); };
      const draw = () => {
        const v = get();
        box.replaceChildren(el('span', { class: 'single__title' }, box.firstElementChild?.textContent || ''),
          v ? el('img', { src: v.src, alt: '', width: 160, height: 107 }) : el('p', { class: 'muted' }, 'Не вибрано'),
          v && key !== 'agent.photo' ? el('input', { value: v.alt || '', placeholder: 'Опис зображення', maxlength: 200, oninput: e => { v.alt = e.target.value; } }) : null,
          el('div', { class: 'row' },
            el('label', { class: 'btn btn--ghost upload' }, 'Завантажити', el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true,
              onchange: async e => { const [src] = await uploadFiles(e.target.files); if (src) set({ src, alt: '' }); } })),
            el('button', { type: 'button', class: 'btn btn--ghost', onclick: async () => { const src = await pick(); if (src) set({ src, alt: '' }); } }, 'З медіатеки'),
            v ? el('button', { type: 'button', class: 'btn btn--ghost', onclick: () => set(null) }, 'Прибрати') : null));
      };
      draw();
      box.addEventListener('redraw', draw);
    }

    // nearby
    const near = $('[data-nearby]', form);
    const drawNear = () => near.replaceChildren(...d.nearby.map((n, i) => el('div', { class: 'near-row' },
      el('select', { onchange: e => { n.icon = e.target.value; } }, Object.entries(opts.near).map(([k, v]) => el('option', { value: k, selected: n.icon === k }, v))),
      el('input', { value: n.name, placeholder: 'Назва місця', maxlength: 120, oninput: e => { n.name = e.target.value; } }),
      el('input', { value: n.meta, placeholder: 'Аеропорт · 40 хв', maxlength: 120, oninput: e => { n.meta = e.target.value; } }),
      el('button', { type: 'button', class: 'icon icon--danger', 'aria-label': 'Прибрати', onclick: () => { d.nearby.splice(i, 1); for (const l of ['en', 'ru']) d.i18n?.[l]?.nearby?.splice(i, 1); drawNear(); drawLangs(); } }, '×'))));
    drawNear();
    $('[data-add-near]', form).addEventListener('click', () => { d.nearby.push({ icon: 'bus', name: '', meta: '' }); drawNear(); });

    // translations (EN, RU) + DeepL
    const LANG_FIELDS = [['title', 'Назва', 160], ['country', 'Країна', 60], ['place', 'Місто, район', 160], ['badge', 'Бейдж на фото', 60],
      ['cardSub', 'Підпис у картці каталогу', 120], ['description', 'Про об’єкт', 8000, 8], ['mapBadge', 'Мітка на карті', 80],
      ['areaText', 'Опис району', 3000, 4], ['seoTitle', 'Заголовок сторінки', 160], ['seoDescription', 'Опис для Google', 300, 3]];
    const LANG_NAME = { uk: 'українська', en: 'англійська', ru: 'російська' };
    d.i18n = d.i18n || {};
    for (const l of ['en', 'ru']) d.i18n[l] = { status: 'draft', machine: false, agentRole: '', nearby: [], alts: {}, ...Object.fromEntries(LANG_FIELDS.map(([k]) => [k, ''])), ...(d.i18n[l] || {}) };
    // Images with captions, keyed for the API as alt.<i>, alt.plan, alt.map; translations are stored by src.
    const images = () => [...d.photos.map((p, i) => [`alt.${i}`, p]), ['alt.plan', d.plan], ['alt.map', d.mapImage]].filter(([, v]) => v?.src);
    const drawLang = l => {
      const t = d.i18n[l];
      t.alts = t.alts || {};
      const touched = () => { t.machine = false; dirty = true; note.hidden = true; };
      const note = el('p', { class: 'warn', hidden: !t.machine }, 'Машинний переклад DeepL. Прочитайте й виправте, потім поставте «Опубліковано».');
      $(`[data-lang-panel=${l}]`, form).replaceChildren(note,
        el('label', {}, 'Статус перекладу', el('select', { onchange: e => { t.status = e.target.value; dirty = true; } },
          el('option', { value: 'draft', selected: t.status !== 'published' }, 'Чернетка: на сайті не показується'),
          el('option', { value: 'published', selected: t.status === 'published' }, 'Опубліковано'))),
        ...LANG_FIELDS.map(([k, label, max, rows]) => el('label', {}, label, rows
          ? el('textarea', { rows, maxlength: max, oninput: e => { t[k] = e.target.value; touched(); } }, t[k])
          : el('input', { value: t[k], maxlength: max, oninput: e => { t[k] = e.target.value; touched(); } }))),
        el('label', {}, 'Посада консультанта', el('input', { value: t.agentRole, maxlength: 160, oninput: e => { t.agentRole = e.target.value; touched(); } })),
        ...d.nearby.map((n, i) => { t.nearby[i] = t.nearby[i] || { name: '', meta: '' }; const r = t.nearby[i];
          return el('div', { class: 'near-row' }, el('span', { class: 'muted' }, n.name || '—'),
            el('input', { value: r.name, placeholder: 'Назва місця', maxlength: 120, oninput: e => { r.name = e.target.value; touched(); } }),
            el('input', { value: r.meta, placeholder: 'Деталі', maxlength: 120, oninput: e => { r.meta = e.target.value; touched(); } })); }),
        images().length ? el('p', { class: 'single__title' }, 'Підписи до фото') : null,
        ...images().map(([, img]) => el('div', { class: 'alt-row' },
          el('img', { src: img.src, alt: '', width: 96, height: 64, loading: 'lazy' }),
          el('span', { class: 'muted' }, img.alt || '—'),
          el('input', { value: t.alts[img.src] || '', placeholder: 'Опис фото', maxlength: 200, oninput: e => { t.alts[img.src] = e.target.value; touched(); } }))));
    };
    const drawLangs = () => { drawLang('en'); drawLang('ru'); };
    drawLangs();
    redrawLangs = drawLangs;
    $$('[data-lang-tab]', form).forEach(tab => tab.addEventListener('click', () => {
      $$('[data-lang-tab]', form).forEach(x => x.setAttribute('aria-selected', String(x === tab)));
      $$('[data-lang-panel]', form).forEach(p => { p.hidden = p.dataset.langPanel !== tab.dataset.langTab; });
    }));
    $('[data-deepl-off]', form).hidden = !!me.deepl;
    if (!me.deepl) $$('[data-translate-from]', form).forEach(b => { b.disabled = true; });
    // Source texts of one language, keyed for the API: field names, agentRole, near.<i>.name / near.<i>.meta.
    const textsOf = l => {
      const out = {};
      if (l === 'uk') {
        for (const [k] of LANG_FIELDS) out[k] = field(k).value;
        out.agentRole = field('agent.role').value;
        d.nearby.forEach((n, i) => { out[`near.${i}.name`] = n.name; out[`near.${i}.meta`] = n.meta; });
        for (const [k, img] of images()) out[k] = img.alt || '';
      } else {
        const t = d.i18n[l];
        for (const [k] of LANG_FIELDS) out[k] = t[k];
        out.agentRole = t.agentRole;
        t.nearby.forEach((n, i) => { out[`near.${i}.name`] = n.name; out[`near.${i}.meta`] = n.meta; });
        for (const [k, img] of images()) out[k] = t.alts?.[img.src] || '';
      }
      return out;
    };
    const apply = (l, texts) => {
      if (l === 'uk') {
        for (const [k] of LANG_FIELDS) if (k in texts) field(k).value = texts[k];
        if ('agentRole' in texts) field('agent.role').value = texts.agentRole;
        d.nearby.forEach((n, i) => { n.name = texts[`near.${i}.name`] ?? n.name; n.meta = texts[`near.${i}.meta`] ?? n.meta; });
        for (const [k, img] of images()) if (k in texts) img.alt = texts[k];
        drawNear(); drawPhotos(); $$('[data-single]', form).forEach(b => b.dispatchEvent(new Event('redraw')));
      } else {
        const t = d.i18n[l];
        for (const [k] of LANG_FIELDS) if (k in texts) t[k] = texts[k];
        if ('agentRole' in texts) t.agentRole = texts.agentRole;
        d.nearby.forEach((_, i) => { t.nearby[i] = { name: texts[`near.${i}.name`] ?? '', meta: texts[`near.${i}.meta`] ?? '' }; });
        t.alts = Object.fromEntries(images().map(([k, img]) => [img.src, texts[k] ?? '']).filter(([, a]) => a));
        t.status = 'draft'; t.machine = true;
      }
    };
    $$('[data-translate-from]', form).forEach(btn => btn.addEventListener('click', async () => {
      const from = btn.dataset.translateFrom, targets = from === 'uk' ? ['en', 'ru'] : ['uk', 'en'];
      const src = textsOf(from);
      if (!Object.values(src).some(v => v.trim())) { say(`Спочатку заповніть текст (${LANG_NAME[from]})`, 'err'); return; }
      const filled = targets.filter(l => Object.values(textsOf(l)).some(v => v.trim()));
      if (filled.length && !confirm(`Переклад замінить уже заповнений текст (${filled.map(l => LANG_NAME[l]).join(', ')}). Продовжити?`)) return;
      $$('[data-translate-from]', form).forEach(b => { b.disabled = true; });
      try {
        for (const to of targets) {
          say(`DeepL перекладає: ${LANG_NAME[from]} → ${LANG_NAME[to]}…`);
          apply(to, (await api('/api/admin/translate', { method: 'POST', body: { from, to, texts: src } })).texts);
        }
        drawLangs(); dirty = true;
        say('Переклад готовий. Перевірте його й збережіть об’єкт', 'ok');
      } catch (err) { say(err.message, 'err'); } finally { $$('[data-translate-from]', form).forEach(b => { b.disabled = false; }); }
    }));
    // A new "місце поруч" row gets matching empty rows in the translations.
    $('[data-add-near]', form).addEventListener('click', drawLangs);

    // dirty guard
    let dirty = false;
    form.addEventListener('input', () => { dirty = true; });
    form.addEventListener('change', () => { dirty = true; });
    window.onbeforeunload = () => (dirty ? true : undefined);

    form.addEventListener('submit', async e => {
      e.preventDefault();
      const num = k => (field(k).value === '' ? null : Number(field(k).value));
      const data = { ...d };
      for (const k of ['title', 'slug', 'country', 'place', 'type', 'invest', 'badge', 'cardSub', 'description', 'address', 'mapsQuery', 'mapBadge', 'areaText', 'seoTitle', 'seoDescription']) data[k] = field(k).value;
      for (const k of ['priceUsd', 'bedrooms', 'bathrooms', 'area', 'plot', 'floors', 'year']) data[k] = num(k);
      for (const k of ['lat', 'lng']) data[k] = field(k).value.trim() === '' ? null : field(k).value.trim().replace(',', '.');
      data.agent = { ...d.agent, name: field('agent.name').value, role: field('agent.role').value };
      data.i18n = d.i18n;
      const st = field('status').value;
      if (st === 'published' && !data.photos.length) { say('Додайте хоча б одне фото перед публікацією', 'err'); return; }
      const btn = $('button[type=submit]', form); btn.disabled = true; say('Зберігаємо…');
      try {
        if (isNew) {
          const r = await api('/api/admin/objects', { method: 'POST', body: { status: st, data } });
          dirty = false; window.onbeforeunload = null; say('Об’єкт створено', 'ok'); location.hash = '#object/' + r.id;
        } else {
          const r = await api('/api/admin/objects/' + id, { method: 'PUT', body: { status: st, revision: rec.revision, data } });
          rec.revision = r.revision; dirty = false; say(st === 'published' ? 'Збережено й опубліковано' : 'Збережено', 'ok');
          $('[data-meta]', form).textContent = `Версія ${rec.revision} · щойно збережено`;
          title.textContent = data.title; setPreview();
        }
      } catch (err) { say(err.message, 'err'); } finally { btn.disabled = false; }
    });
    view.replaceChildren(form);
  }

  // ---------- media ----------
  async function uploadFiles(files) {
    const out = [];
    for (const f of files) {
      say(`Завантажуємо ${f.name}…`);
      try {
        const r = await api('/api/admin/media', { method: 'POST', raw: f, headers: { 'Content-Type': f.type, 'X-Filename': encodeURIComponent(f.name) } });
        out.push(r.src);
      } catch (e) { say(`${f.name}: ${e.message}`, 'err'); return out; }
    }
    if (out.length) say(`Завантажено: ${out.length}`, 'ok');
    return out;
  }
  const picker = $('#picker');
  function pick() {
    return new Promise(async resolve => {
      const grid = $('[data-picker-grid]', picker);
      grid.replaceChildren(el('p', { class: 'muted' }, 'Завантаження…'));
      picker.showModal();
      let chosen = null;
      picker.addEventListener('close', () => resolve(chosen), { once: true });
      try {
        const items = await api('/api/admin/media');
        grid.replaceChildren(...(items.length ? items.map(m => el('button', { type: 'button', class: 'media-item', onclick: () => { chosen = m.src; picker.close(); } },
          el('img', { src: m.src, alt: '', loading: 'lazy', width: 160, height: 107 }), el('span', {}, m.filename))) : [el('p', { class: 'muted' }, 'Медіатека порожня. Завантажте фото в редакторі об’єкта.')]));
      } catch (e) { grid.replaceChildren(el('p', { class: 'err' }, e.message)); }
    });
  }
  async function media() {
    title.textContent = 'Медіатека';
    const input = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', multiple: true, hidden: true, onchange: async e => { await uploadFiles(e.target.files); route(); } });
    actions.replaceChildren(el('label', { class: 'btn btn--primary upload' }, 'Завантажити', input));
    const items = await api('/api/admin/media');
    view.replaceChildren(items.length ? el('div', { class: 'media-grid' }, items.map(m => el('figure', { class: 'media-item' },
      el('img', { src: m.src, alt: '', loading: 'lazy', width: 160, height: 107 }),
      el('figcaption', {}, m.filename, el('br'), el('span', { class: 'muted' }, `${Math.round(m.bytes / 1024)} КБ · ${when(m.created_at)}`))))) : el('p', { class: 'muted' }, 'Файлів ще немає.'));
  }

  // ---------- leads ----------
  const LEAD = { new: 'Нова', active: 'В роботі', closed: 'Закрита' };
  const KIND = { contact: 'Консультація', object: 'Запит по об’єкту', business: 'Продаж бізнесу' };
  const FIELD = { topic: 'Тема', goal: 'Мета', type: 'Тип', business: 'Бізнес', sale: 'Що продає', message: 'Повідомлення', status: 'Статус', company: 'Компанія', city: 'Місто',
    site: 'Сайт', social: 'Соцмережі', license: 'Ліцензія', contact: 'Спосіб зв’язку', langs: 'Мови', countries: 'Країни', regions: 'Регіони', types: 'Типи об’єктів',
    market: 'Ринок', count: 'Кількість об’єктів', range: 'Ціновий діапазон' };
  async function leads(kind) {
    title.textContent = kind === 'enquiries' ? 'Заявки' : 'Анкети партнерів';
    const filter = new URLSearchParams(location.hash.split('?')[1] || '').get('status') || '';
    actions.replaceChildren(el('div', { class: 'seg' }, [['', 'Усі'], ...Object.entries(LEAD)].map(([k, v]) =>
      el('a', { href: `#${kind}${k ? '?status=' + k : ''}`, class: filter === k ? 'is-on' : '' }, v))));
    const rows = await api(`/api/admin/${kind}${filter ? '?status=' + filter : ''}`);
    view.replaceChildren(rows.length ? el('div', { class: 'leads' }, rows.map(r => {
      const notes = el('textarea', { rows: 2, maxlength: 10000, placeholder: 'Нотатки менеджера' }); notes.value = r.notes;
      const st = el('select', {}, Object.entries(LEAD).map(([k, v]) => el('option', { value: k, selected: r.status === k }, v)));
      const save = el('button', { type: 'button', class: 'btn btn--ghost', onclick: async () => {
        try { const x = await api(`/api/admin/${kind}/${r.id}`, { method: 'PUT', body: { status: st.value, notes: notes.value, revision: r.revision } }); r.revision = x.revision; r.status = st.value; card.className = 'lead lead--' + r.status; say('Збережено', 'ok'); counts(); }
        catch (e) { say(e.message, 'err'); }
      } }, 'Зберегти');
      const card = el('article', { class: 'lead lead--' + r.status },
        el('header', {}, el('strong', {}, r.name), el('span', { class: 'muted' }, when(r.created_at)), r.kind ? el('span', { class: 'tag' }, KIND[r.kind] || r.kind) : null),
        el('p', {}, el('a', { href: 'tel:' + r.phone.replace(/[^\d+]/g, '') }, r.phone), r.email ? ' · ' : '', r.email ? el('a', { href: 'mailto:' + r.email }, r.email) : ''),
        r.object ? el('p', {}, 'Об’єкт: ', el('a', { href: '/object/' + r.object, target: '_blank', rel: 'noopener' }, r.object)) : null,
        el('dl', {}, Object.entries(r.data).map(([k, v]) => [el('dt', {}, FIELD[k] || k), el('dd', {}, v)])),
        el('div', { class: 'row' }, st, notes, save));
      return card;
    })) : el('p', { class: 'muted' }, 'Поки порожньо.'));
  }
  async function counts() {
    for (const kind of ['enquiries', 'partners']) {
      try { const n = (await api(`/api/admin/${kind}?status=new`)).length; const pill = $(`[data-count=${kind}]`); pill.textContent = n; pill.hidden = !n; } catch {}
    }
  }

  // ---------- audit ----------
  const ACTION = { 'object.create': 'Створив об’єкт', 'object.save': 'Зберіг об’єкт', 'object.publish': 'Опублікував об’єкт', 'object.reorder': 'Змінив порядок', 'media.upload': 'Завантажив файл', 'enquiries.update': 'Оновив заявку', 'partners.update': 'Оновив анкету' };
  async function auditView() {
    title.textContent = 'Журнал дій'; actions.replaceChildren();
    const rows = await api('/api/admin/audit');
    view.replaceChildren(el('table', { class: 'table' }, el('thead', {}, el('tr', {}, ['Коли', 'Хто', 'Дія', 'Що'].map(h => el('th', {}, h)))),
      el('tbody', {}, rows.map(r => el('tr', {}, el('td', {}, when(r.at)), el('td', {}, r.user), el('td', {}, ACTION[r.action] || r.action), el('td', { class: 'muted' }, r.target))))));
  }

  // ---------- router ----------
  async function route() {
    const hash = location.hash.slice(1) || 'objects';
    const [name, arg] = hash.split('?')[0].split('/');
    $$('[data-view]').forEach(a => a.toggleAttribute('aria-current', a.dataset.view === name || (name === 'object' && a.dataset.view === 'objects')));
    window.onbeforeunload = null;
    view.setAttribute('aria-busy', 'true');
    try {
      if (name === 'object' && arg) await editor(arg);
      else if (name === 'enquiries' || name === 'partners') await leads(name);
      else if (name === 'media') await media();
      else if (name === 'audit') await auditView();
      else await objects();
    } catch (e) { view.replaceChildren(el('p', { class: 'err' }, e.message)); }
    view.setAttribute('aria-busy', 'false');
  }
  window.addEventListener('hashchange', route);

  (async () => {
    try {
      me = await api('/api/admin/me');
      $('#identity').textContent = me.user;
      const warn = [!me.turnstile && 'Turnstile не налаштовано: форми на сайті не приймають заявки', !me.telegram && 'Telegram не налаштовано: сповіщень про заявки не буде', !me.media && 'R2 не підключено: фото не завантажуються'].filter(Boolean);
      $('#health').textContent = warn.join('. ');
      counts();
      route();
    } catch (e) { view.replaceChildren(el('p', { class: 'err' }, e.message)); view.setAttribute('aria-busy', 'false'); }
  })();
})();
