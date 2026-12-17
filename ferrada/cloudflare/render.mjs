// Server-side HTML for catalog cards and the object page. Mirrors build/pages/object.html and catalog.html,
// so the design and the front-end scripts (catalog.js, object.js) work unchanged.
import { TYPES, INVEST, FEATURES, PHOTO_TABS } from './validation.mjs';
import { word, translateHtml } from './i18n.mjs';

// Language of the page being rendered. Set by objectPage/catalogPage for the length of one synchronous render.
let LANG = 'uk';
const pre = () => (LANG === 'uk' ? '' : '/' + LANG);

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const group = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
const usd = n => '$' + group(n);
const price = (n, cls = '', tag = 'span') => `<${tag} class="${cls}" data-price-usd="${n}">${usd(n)}</${tag}>`;
const objectUrl = o => (o.untranslated ? '' : pre()) + '/object/' + encodeURIComponent(o.slug);

export function factsLine(o) {
  const parts = [];
  if (o.bedrooms != null) parts.push(`${o.bedrooms} ${word(LANG, 'bed', o.bedrooms)}`);
  if (o.bathrooms != null) parts.push(`${o.bathrooms} ${word(LANG, 'bath', o.bathrooms)}`);
  if (o.area != null) parts.push(`${group(o.area)} ${word(LANG, 'm2')}`);
  return parts;
}

// Catalog card. data-* attributes feed catalog.js filters and sorting.
export function card(o, i, { lazy = true } = {}) {
  const img = o.photos[0];
  const count = o.photos.length;
  // The country is already on the photo badge, so the caption under the title does not repeat it.
  const own = o.cardSub && o.country && o.cardSub.startsWith(o.country + ' · ') ? o.cardSub.slice(o.country.length + 3) : o.cardSub;
  const sub = own || TYPES[o.type] || '';
  const data = [`data-order="${i}"`, `data-type="${esc(o.type)}"`, `data-invest="${esc(o.invest)}"`, `data-loc="${esc(o.locs.join(' '))}"`];
  if (o.priceUsd != null) data.push(`data-price="${o.priceUsd}"`);
  if (o.bedrooms != null) data.push(`data-beds="${o.bedrooms}"`);
  if (o.area != null) data.push(`data-area="${o.area}"`);
  const href = objectUrl(o);
  return `<article class="card" data-obj ${data.join(' ')}><a class="card__photo" href="${href}">` +
    (img ? `<img src="${esc(img.src)}" alt="${esc(o.title)}" ${lazy ? 'loading="lazy" ' : ''}width="820" height="820">` : '') +
    (o.country ? `<span class="badge">${esc(o.country)}</span>` : '') +
    (count > 1 ? `<span class="card__count">1 / ${count}</span>` : '') +
    `</a><div class="card__body"><h3 class="h4">${esc(o.title)}</h3><p class="sub">${esc(sub)}</p>` +
    `<a class="link-arrow" href="${href}"><span class="link-arrow__label">Переглянути об’єкт</span><span class="link-arrow__icon"><img src="/assets/icons/link-arrow.svg" alt="" width="14" height="14"></span></a></div></article>`;
}

function similarCard(o, i) {
  const img = o.photos[0];
  return `<article class="card" data-reveal="rise" style="--i:${i}"><a class="card__photo" href="${objectUrl(o)}">` +
    (img ? `<img src="${esc(img.src)}" alt="${esc(o.title)}" loading="lazy" width="768" height="512">` : '') +
    (o.priceUsd != null ? price(o.priceUsd, 'badge') : '') +
    `</a><div class="card__body"><h3 class="h4">${esc(o.title)}</h3><p class="sub">${esc(factsLine(o).join(' · ') || o.cardSub)}</p>` +
    `<a class="link-arrow" href="${objectUrl(o)}"><span class="link-arrow__label">Переглянути об’єкт</span><span class="link-arrow__icon"><img src="/assets/icons/link-arrow.svg" alt="" width="14" height="14"></span></a></div></article>`;
}

const ICON_X = '<img src="/assets/icons/close.svg" alt="" width="20" height="20">';
const CHEV_L = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CHEV_R = CHEV_L.replace('M15 5l-7 7 7 7', 'M9 5l7 7-7 7');
const CAM = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z" fill="none" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.5" fill="none" stroke="#fff" stroke-width="1.5"/></svg>';
const LINK = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M8.5 11.5l3-3M7 9.5L5.2 11.3a2.6 2.6 0 003.6 3.6L10.5 13M13 10.5l1.8-1.8a2.6 2.6 0 00-3.6-3.6L9.5 7" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
const MAIL = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><rect x="3" y="5" width="14" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3.5 5.5l6.5 5 6.5-5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
const TG = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M17 4L3 9.5l4.5 1.6L9 16l2.6-3.2 3.4 2.6z M7.5 11.1L15 6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
const WA = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M4 16.5l1-3.3a6.6 6.6 0 112.5 2.4z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M8 7.5c0 2.3 2.2 4.5 4.5 4.5l.8-1.2-1.4-.7-.7.6c-.8-.3-1.6-1.1-1.9-1.9l.6-.7-.7-1.4z" fill="currentColor"/></svg>';
const USER = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="10" cy="7" r="3.2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M4 17c.7-3 3-4.5 6-4.5s5.3 1.5 6 4.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
const PHONE = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M6.5 3.5l2 3.5-1.5 1.5a8 8 0 004.5 4.5L13 11.5l3.5 2-.5 2.5c-6.5.5-12-5-11.5-11.5z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';

const share = id => `<div class="share" data-share><button type="button" class="btn btn--outlined share__btn" aria-expanded="false" aria-controls="${id}">Поділитися <img src="/assets/icons/share.svg" alt="" width="20" height="20"></button>` +
  `<ul class="share__menu" id="${id}" hidden><li><button type="button" data-share-copy>${LINK}<span>Копіювати посилання</span></button></li>` +
  `<li><a data-share-to="telegram" target="_blank" rel="noopener">${TG}<span>Telegram</span></a></li>` +
  `<li><a data-share-to="whatsapp" target="_blank" rel="noopener">${WA}<span>WhatsApp</span></a></li>` +
  `<li><a data-share-to="email">${MAIL}<span>Email</span></a></li></ul></div>`;

// Everything from <main> to the photos JSON in object.html. `similar` are other published objects.
export function objectMain(o, similar = [], { phone = '+41765187478' } = {}) {
  const P = o.photos, N = P.length;
  const where = [o.place, o.country].filter(Boolean).join(', ');
  const grid = P.slice(0, 5).map((p, i) => `<button type="button" class="ogal__item ogal__item--${i + 1}" data-photo="${i}" aria-label="Відкрити фото ${i + 1} з ${N}"><img src="${esc(p.src)}" alt="${esc(p.alt)}" width="1536" height="1024"${i === 0 ? ' fetchpriority="high"' : ' loading="lazy"'}></button>`).join('');
  // Until the object has 5 photos, the empty grid cells show a placeholder (not stored, not clickable):
  // uploading photos in the admin replaces them on their own.
  const placeholders = N ? Array.from({ length: Math.max(0, 5 - N) }, (_, j) => `<div class="ogal__item ogal__item--${N + j + 1} ogal__item--ph" aria-hidden="true"><img src="/assets/img/placeholder.webp" alt="" width="1536" height="1024" loading="lazy"></div>`).join('') : '';
  const slides = P.map((p, i) => `<button type="button" class="ogal__slide" data-photo="${i}" aria-label="Відкрити фото ${i + 1} з ${N}"><img src="${esc(p.src)}" alt="${esc(p.alt)}" width="1536" height="1024" loading="lazy"></button>`).join('');
  const tabs = [['all', `Усі фото (${N})`, P[0]?.src, true]];
  if (o.plan) tabs.push(['plan', 'План поверху', o.plan.src]);
  for (const [k, label] of Object.entries(PHOTO_TABS)) { const first = P.find(p => p.tab === k); if (first) tabs.push([k, label, first.src]); }
  const tabsHtml = tabs.length > 1 && N > 1 ? tabs.map(([k, label, src, icon]) => `<li><button type="button" class="mtab" data-tab="${k}"><span class="mtab__thumb">${src ? `<img src="${esc(src)}" alt="" loading="lazy" width="144" height="144">` : ''}${icon ? CAM : ''}</span><span class="mtab__label">${esc(label)}</span></button></li>`).join('') : '';
  const keyfacts = [
    o.bedrooms != null && ['bed', o.bedrooms, 'Спальні'], o.bathrooms != null && ['bath', o.bathrooms, 'Ванні кімнати'],
    o.area != null && ['area', group(o.area) + ' ' + word(LANG, 'm2'), 'Площа'], o.plot != null && ['plot', group(o.plot) + ' ' + word(LANG, 'm2'), 'Ділянка'],
  ].filter(Boolean).map(([k, v, l]) => `<li><img src="/assets/icons/key-${k}.svg" alt="" width="28" height="28"><strong>${esc(v)}</strong><span>${l}</span></li>`).join('');
  const factsM = [...factsLine(o), o.plot != null ? `${word(LANG, 'plot')} ${group(o.plot)} ${word(LANG, 'm2')}` : ''].filter(Boolean).join(' · ');
  const paras = o.description.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).map(p => `<p>${esc(p)}</p>`).join('');
  const stats = [
    o.type && ['Тип об’єкта', esc(TYPES[o.type])], o.invest && ['Інвестиції', esc(INVEST[o.invest])], o.floors != null && ['Поверхи', o.floors],
    o.year != null && ['Рік побудови', o.year], o.priceUsd != null && o.area ? ['Ціна за м²', price(Math.round(o.priceUsd / o.area))] : null,
  ].filter(Boolean).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  const feats = o.features.map(k => `<li><img src="/assets/icons/f-${k}.svg" alt="" width="20" height="20">${esc(FEATURES[k])}</li>`).join('');
  const near = o.nearby.map(n => `<li class="near"><span class="near__icon"><img src="/assets/icons/n-${n.icon}.svg" alt="" width="24" height="24"></span><span><span class="near__name">${esc(n.name)}</span><span class="near__meta">${esc(n.meta)}</span></span></li>`).join('');
  const maps = o.mapsQuery ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(o.mapsQuery) : '';
  const areaSection = o.address || o.mapImage || o.lat != null || o.areaText || near ? `
      <section class="osec" aria-labelledby="area">
        <h2 class="h3" id="area">Огляд району</h2>
        ${o.address ? `<p class="obj__addr">${esc(o.address)}</p>` : ''}
        ${maps ? `<a class="text-link" href="${esc(maps)}" target="_blank" rel="noopener">Відкрити в Google Maps<img src="/assets/icons/arrow-up-right-sm.svg" alt="" width="16" height="16"></a>` : ''}
        ${o.mapImage || o.lat != null ? `<figure class="omap"${o.lat != null && o.lng != null ? ` data-lat="${o.lat}" data-lng="${o.lng}" data-zoom="14"` : ''}>${o.mapImage ? `<img src="${esc(o.mapImage.src)}" alt="${esc(o.mapImage.alt)}" loading="lazy" width="2064" height="800">` : ''}${o.mapBadge ? `<span class="badge omap__badge">${esc(o.mapBadge)}</span>` : ''}<img class="omap__pin" src="/assets/icons/map-pin.svg" alt="" width="32" height="32"><figcaption class="omap__credit">© OpenStreetMap contributors</figcaption></figure>` : ''}
        ${o.areaText ? `<p class="body">${esc(o.areaText)}</p>` : ''}
        ${near ? `<h3 class="near__title">Поруч</h3><ul class="nearby">${near}</ul>` : ''}
        <a class="text-link" href="${pre()}/catalog.html">Інші об’єкти${o.place ? ' поруч' : ''}<img src="/assets/icons/arrow-right-sm.svg" alt="" width="16" height="16"></a>
      </section>` : '';
  const agent = o.agent.name ? `<div class="agent">${o.agent.photo ? `<img src="${esc(o.agent.photo)}" alt="" width="64" height="64">` : ''}<div><p class="agent__name">${esc(o.agent.name)}</p><p class="agent__role">${esc(o.agent.role)}</p></div></div>` : '';
  const lbThumbs = P.map((p, i) => `<button type="button" class="lb__thumb" data-go="${i}" aria-label="Фото ${i + 1}"><img src="${esc(p.src)}" alt="" loading="lazy" width="96" height="64"></button>`).join('');
  const allGrid = P.map((p, i) => `<button type="button" class="allph__item" data-photo="${i}" data-tabkey="${p.tab}" aria-label="Відкрити фото ${i + 1}"><img src="${esc(p.src)}" alt="${esc(p.alt)}" loading="lazy" width="1536" height="1024"></button>`).join('');
  // JSON inside <script>: escape "<" so text can never close the tag.
  const photosJson = JSON.stringify(P.map(p => ({ src: p.src, alt: p.alt }))).replace(/</g, '\\u003c');
  const crumbs = [o.country, o.place.split(',')[0]].filter(Boolean).map(t => `<a href="${pre()}/catalog.html">${esc(t)}</a><span aria-hidden="true">/</span>`).join('');
  const badge = o.badge ? `<span class="badge ogal__badge">${esc(o.badge)}</span>` : '';
  const tel = 'tel:' + phone;
  return `<main id="main" class="obj">
  <div class="obj__nav">
    <a class="obj__back" href="${pre()}/catalog.html"><img src="/assets/icons/arrow-back.svg" alt="" width="20" height="20">Назад до нерухомості</a>
    <nav class="crumbs" aria-label="Навігаційний ланцюжок">${crumbs}<span aria-current="page">${esc(o.title)}</span></nav>
  </div>

  <section class="ogal" aria-label="Фотографії об’єкта">
    <div class="ogal__grid">${grid}${placeholders}
      ${badge}
      ${N > 1 ? `<button type="button" class="btn btn--white ogal__all" data-all-photos>Усі фото (${N})</button>` : ''}
    </div>
    <div class="ogal__mobile">
      <div class="ogal__track" data-mtrack>${slides}</div>
      <a class="ogal__round ogal__round--back" href="${pre()}/catalog.html" aria-label="Назад до нерухомості"><img src="/assets/icons/arrow-back.svg" alt="" width="20" height="20"></a>
      <button type="button" class="ogal__round ogal__round--share" data-share-native aria-label="Поділитися"><img src="/assets/icons/share.svg" alt="" width="20" height="20"></button>
      ${o.badge ? `<span class="badge ogal__mbadge">${esc(o.badge)}</span>` : ''}
      <span class="ogal__count" data-mcount>1 / ${N}</span>
    </div>
  </section>

  <div class="obj__layout">
    <div class="obj__main">
      <header class="obj__head">
        <div class="obj__title">
          <h1 class="h2">${esc(o.title)}</h1>
          ${factsM ? `<p class="obj__facts-m">${esc(factsM)}</p>` : ''}
          ${where ? `<p class="obj__meta"><img src="/assets/icons/map-pin.svg" alt="" width="20" height="20">${esc(where)}</p>` : ''}
        </div>
        ${share('share-menu')}
      </header>

      ${keyfacts ? `<ul class="keyfacts" aria-label="Основні параметри">${keyfacts}</ul>` : ''}

      ${tabsHtml ? `<div class="mtabs"><ul class="mtabs__list" data-mtabs>${tabsHtml}</ul><button type="button" class="mtabs__next" data-mtabs-next aria-label="Більше розділів"><img src="/assets/icons/chevron-right.svg" alt="" width="24" height="24"></button></div>` : ''}

      <section class="osec" aria-labelledby="about-obj">
        <h2 class="h3" id="about-obj">Про об’єкт</h2>
        ${paras ? `<div class="clamp" data-clamp id="about-text">${paras}</div>
        <button type="button" class="more-link" data-clamp-toggle aria-controls="about-text" aria-expanded="false"><span>Читати повністю</span><img src="/assets/icons/chevron-down.svg" alt="" width="16" height="16"></button>` : ''}
        ${stats ? `<dl class="ostats">${stats}</dl>` : ''}
      </section>

      ${feats ? `<section class="osec" aria-labelledby="features"><h2 class="h3" id="features">Особливості</h2><ul class="features">${feats}</ul></section>` : ''}
${areaSection}
    </div>

    <aside class="obj__aside" aria-label="Ціна та запит консультанту">
      <div class="ocard" id="request">
        ${o.priceUsd != null ? `<div class="ocard__top">
          <span class="eyebrow ocard__eyebrow">Ціна</span>
          <div class="seg seg--sm" role="radiogroup" aria-label="Валюта" data-currency>
            <label class="seg__item"><input type="radio" name="cur" value="EUR"><span>€ EUR</span></label>
            <label class="seg__item"><input type="radio" name="cur" value="USD" checked><span>$ USD</span></label>
            <label class="seg__item"><input type="radio" name="cur" value="UAH"><span>₴ UAH</span></label>
          </div>
        </div>
        ${price(o.priceUsd, 'ocard__price', 'p')}
        <p class="ocard__note" data-rate-note hidden>Орієнтовно, за курсом на дату оновлення. Ціна угоди фіксується в доларах.</p>` : '<p class="ocard__price">Ціна за запитом</p>'}
        ${agent}
        <form class="oform" data-lead data-success="#request-sent" action="/api/enquiries" method="post" novalidate>
          <input type="hidden" name="object" value="${esc(o.slug)}">
          <input type="hidden" name="topic" value="object">
          <div class="field ifield"><label for="r-name">Ім’я</label><span class="ifield__box">${USER}<input id="r-name" name="name" autocomplete="name" placeholder="Як до вас звертатися" required maxlength="80"></span><span class="hint" hidden>Вкажіть ім’я</span></div>
          <div class="field ifield"><label for="r-phone">Телефон</label><span class="ifield__box">${PHONE}<input id="r-phone" name="phone" type="tel" autocomplete="tel" inputmode="tel" placeholder="+380 __ ___ __ __" required maxlength="24"></span><span class="hint" hidden>Вкажіть номер телефону</span></div>
          <div class="field ifield"><label for="r-email">Email</label><span class="ifield__box">${MAIL}<input id="r-email" name="email" type="email" autocomplete="email" placeholder="name@email.com" required maxlength="120"></span><span class="hint" hidden>Вкажіть email у форматі name@email.com</span></div>
          <div class="hp" aria-hidden="true"><label>Website <input name="website" tabindex="-1" autocomplete="off"></label></div>
          <button type="submit" class="btn btn--filled oform__submit">Отримати консультацію</button>
          <p class="form-status" role="status" aria-live="polite"></p>
        </form>
      </div>
    </aside>
  </div>

  ${similar.length ? `<section class="section osimilar" aria-labelledby="similar-title">
    <div class="section-head"><div class="section-head__title"><h2 class="h1" id="similar-title" data-reveal="lines">Схожі об’єкти поруч</h2></div><a class="btn btn--outlined" href="${pre()}/catalog.html">Увесь каталог</a></div>
    <div class="cards">${similar.slice(0, 4).map(similarCard).join('')}</div>
  </section>` : ''}

  <a class="btn btn--filled obj__cta-m" href="#request">Написати консультанту</a>
</main>

<dialog class="lb" data-lightbox aria-label="Галерея">
  <div class="lb__bar">
    <div class="lb__actions"><a class="btn btn--white btn--sm" href="${tel}">Подзвонити<img src="/assets/icons/phone-sm.svg" alt="" width="20" height="20"></a><button type="button" class="btn btn--white btn--sm" data-share-native>Поділитися<img src="/assets/icons/share.svg" alt="" width="20" height="20"></button></div>
    <button type="button" class="btn btn--white btn--sm" data-close>Закрити${ICON_X}</button>
  </div>
  <div class="lb__stage">
    <button type="button" class="lb__arrow lb__arrow--prev" data-prev aria-label="Попереднє фото">${CHEV_L}</button>
    <figure class="lb__fig"><img data-lb-img src="" alt=""></figure>
    <button type="button" class="lb__arrow lb__arrow--next" data-next aria-label="Наступне фото">${CHEV_R}</button>
  </div>
  <p class="lb__count" data-lb-count aria-live="polite"></p>
  <div class="lb__thumbs">${lbThumbs}</div>
</dialog>

<dialog class="allph" data-allphotos aria-labelledby="allph-title">
  <div class="lb__bar">
    <div class="lb__actions"><a class="btn btn--white btn--sm" href="${tel}">Подзвонити<img src="/assets/icons/phone-sm.svg" alt="" width="20" height="20"></a><button type="button" class="btn btn--white btn--sm" data-share-native>Поділитися<img src="/assets/icons/share.svg" alt="" width="20" height="20"></button></div>
    <h2 class="allph__title" id="allph-title" data-allph-title>Усі фото (${N})</h2>
    <button type="button" class="btn btn--white btn--sm" data-close>Закрити${ICON_X}</button>
  </div>
  <div class="allph__grid">${allGrid}</div>
  ${o.plan ? `<figure class="allph__plan" data-plan hidden><img src="${esc(o.plan.src)}" alt="${esc(o.plan.alt)}" width="576" height="576" loading="lazy"></figure>` : ''}
</dialog>

<dialog class="sent" id="request-sent" aria-labelledby="sent-title">
  <button type="button" class="sent__close" data-close aria-label="Закрити"><img src="/assets/icons/close.svg" alt="" width="24" height="24"></button>
  <img src="/assets/icons/check-circle.svg" alt="" width="32" height="32">
  <h2 class="h4" id="sent-title">Запит надіслано</h2>
  <p class="body">${o.agent.name ? esc(o.agent.name.split(' ')[0]) + ' зв’яжеться' : 'Консультант зв’яжеться'} з вами найближчим часом, щоб відповісти на запитання щодо цього об’єкта.</p>
  <p class="sent__demo" data-demo-note hidden>Демо-версія сайту: заявку насправді не надіслано. Зателефонуйте нам або напишіть у Telegram.</p>
</dialog>
<script type="application/json" id="photos-data">${photosJson}</script>`;
}

// Puts object content into the object.html shell: <main>…photos JSON, <title>, description, canonical.
export function objectPage(shell, o, similar, origin, lang = 'uk') {
  LANG = lang;
  try { return objectPageIn(shell, o, similar, origin); } finally { LANG = 'uk'; }
}
function objectPageIn(shell, o, similar, origin) {
  const start = shell.indexOf('<main id="main" class="obj">');
  const marker = shell.indexOf('id="photos-data"');
  const end = marker < 0 ? -1 : shell.indexOf('</script>', marker) + '</script>'.length;
  if (start < 0 || end < start) throw Error('object.html shell changed');
  let html = shell.slice(0, start) + objectMain(o, similar) + shell.slice(end);
  const title = (o.seoTitle || o.title) + ' — Ferrada Group';
  const description = o.seoDescription || [o.title, factsLine(o).join(', '), [o.place, o.country].filter(Boolean).join(', ')].filter(Boolean).join('. ');
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(description)}">` +
      `\n<link rel="canonical" href="${esc(origin + objectUrl(o))}">` +
      (o.photos[0] ? `\n<meta property="og:image" content="${esc(origin + o.photos[0].src)}">` : ''));
  html = absolutize(LANG === 'uk' ? html : translateHtml(html, LANG), pre() + '/');
  // Language menu: this object in each language (an untranslated language redirects to Ukrainian).
  return html.replace(/<a href="[^"]*"( lang="(uk|en|ru)" hreflang=)/g, (m, rest, l) => `<a href="${l === 'uk' ? '' : '/' + l}/object/${encodeURIComponent(o.slug)}"${rest}`);
}

// Pages served under /object/… need root-relative links. `dir` is the folder of the shell page:
// '/' for Ukrainian, '/en/' or '/ru/' (where assets are '../assets/…').
export function absolutize(html, dir = '/') {
  return html.replace(/(\s(?:src|href|poster|data-src))="(?!\/|#|https?:|mailto:|tel:|data:|javascript:)([^"]+)"/g,
    (m, attr, ref) => `${attr}="${new URL(ref, 'https://x' + dir).pathname}${ref.match(/[?#].*$/)?.[0] || ''}"`);
}

// Replaces the inner HTML of the catalog grid (<div … data-grid>…</div> up to the empty state).
export function catalogPage(shell, objects, lang = 'uk') {
  LANG = lang;
  try { return catalogPageIn(shell, objects); } finally { LANG = 'uk'; }
}
function catalogPageIn(shell, objects) {
  const open = shell.indexOf('data-grid>');
  const close = shell.indexOf('<div class="empty" data-empty');
  if (open < 0 || close < open) throw Error('catalog.html shell changed');
  const startInner = open + 'data-grid>'.length;
  const endInner = shell.lastIndexOf('</div>', close);
  let cards = objects.map((o, i) => card(o, i, { lazy: i >= 4 })).join('\n        ');
  if (LANG !== 'uk') cards = translateHtml(cards, LANG);
  const n = objects.length;
  return (shell.slice(0, startInner) + '\n        ' + cards + '\n  ' + shell.slice(endInner))
    .replace(/(<span data-apply-count>)[^<]*(<\/span>)/, `$1${n} ${word(LANG, 'obj', n)}$2`);
}
