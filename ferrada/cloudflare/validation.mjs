// Input checks for the public forms and the admin. Everything the admin saves goes through normalizeObject,
// so the renderer only ever sees known fields of known types.

export function fail(message, status = 400) { throw Object.assign(Error(message), { status }); }

export async function readJson(request, limit = 16000) {
  if (!(request.headers.get('Content-Type') || '').includes('application/json')) fail('Очікується JSON', 415);
  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > limit) fail('Запит завеликий', 413);
  const text = await request.text();
  if (text.length > limit) fail('Запит завеликий', 413);
  let body;
  try { body = JSON.parse(text); } catch { fail('Некоректний JSON'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail('Некоректний JSON');
  return body;
}

const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
export const text = (v, max = 500) => String(v ?? '').replace(CONTROL, '').trim().slice(0, max);
export const list = (v, max = 120) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]).map(x => text(x, max)).filter(Boolean);

export const PHONE = /^\+?[\d\s()\-]{9,20}$/;
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const TYPES = { apartment: 'Квартира', penthouse: 'Пентхаус', villa: 'Вілла', townhouse: 'Таунхаус', house: 'Будинок', hotel: 'Готель, апарт-готель', commercial: 'Комерційна' };
export const INVEST = { ready: 'Готовий об’єкт', offplan: 'На етапі будівництва', share: 'Дольова участь', business: 'Орендний бізнес' };
export const FEATURES = { garden: 'Сад', pool: 'Басейн', terrace: 'Тераса', garage: 'Гараж', sea: 'Перша лінія моря', ocean: 'Перша лінія океану', beach: 'Біля пляжу', view: 'Вид на океан', tennis: 'Тенісний корт' };
export const NEAR_ICONS = ['airport', 'marina', 'bus'];
export const PHOTO_TABS = { ext: 'Екстер’єр', living: 'Вітальня', bedrooms: 'Спальні', other: 'Інше' };
export const LOCATIONS = { uae: 'ОАЕ', spain: 'Іспанія', 'spain-costa-blanca': 'Коста-Бланка', 'spain-marbella': 'Марбелья', 'spain-malaga': 'Малага', france: 'Франція', 'france-paris': 'Париж', 'france-azur': 'Лазурне узбережжя', bali: 'Балі', cyprus: 'Кіпр', greece: 'Греція', switzerland: 'Швейцарія', 'italy-milan': 'Мілан', 'czech-prague': 'Прага', 'germany-berlin': 'Берлін', 'poland-warsaw': 'Варшава', georgia: 'Грузія', bulgaria: 'Болгарія' };
export const NEAR_LABELS = { airport: 'Аеропорт', marina: 'Порт / марина', bus: 'Транспорт' };

// Images: files of the site (/assets/img/…) or uploads in R2 (/media/<uuid>.<ext>).
export function safeImage(value) {
  return typeof value === 'string' && (/^\/media\/[a-f0-9-]{36}\.(?:jpg|png|webp)$/.test(value) || /^\/assets\/img\/[a-z0-9-]+\.(?:webp|jpg|png)$/.test(value));
}
const image = (v, alt = true) => {
  const src = text(v?.src, 200);
  if (!src) return null;
  if (!safeImage(src)) fail('Неприпустиме посилання на зображення: ' + src);
  return alt ? { src, alt: text(v.alt, 200) } : { src };
};
const int = (v, max = 1e9) => {
  if (v === '' || v == null) return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > max) fail('Некоректне число: ' + v);
  return n;
};

// Map point: a number within ±max, rounded to 6 decimals (~10 cm); empty -> null.
function coord(v, max) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(',', '.'));
  if (!Number.isFinite(n) || Math.abs(n) > max) fail('Координати: широта від −90 до 90, довгота від −180 до 180');
  return Math.round(n * 1e6) / 1e6;
}

export function normalizeObject(input) {
  if (!input || typeof input !== 'object') fail('Немає даних об’єкта');
  const slug = text(input.slug, 80).toLowerCase();
  if (!SLUG.test(slug)) fail('Адреса сторінки: лише латинські літери, цифри та дефіси');
  const title = text(input.title, 160);
  if (title.length < 2) fail('Вкажіть назву об’єкта');
  const type = text(input.type, 20);
  if (type && !TYPES[type]) fail('Невідомий тип об’єкта');
  const invest = text(input.invest, 20);
  if (invest && !INVEST[invest]) fail('Невідомий тип інвестицій');
  const locs = list(input.locs, 40).filter(k => LOCATIONS[k]);
  const features = list(input.features, 20).filter(k => FEATURES[k]);
  const photos = (Array.isArray(input.photos) ? input.photos : []).slice(0, 60).map(p => {
    const img = image(p);
    if (!img) return null;
    const tab = text(p.tab, 20);
    return { ...img, tab: PHOTO_TABS[tab] ? tab : 'other' };
  }).filter(Boolean);
  const nearby = (Array.isArray(input.nearby) ? input.nearby : []).slice(0, 8).map(n => ({
    icon: NEAR_ICONS.includes(n?.icon) ? n.icon : 'bus', name: text(n?.name, 120), meta: text(n?.meta, 120),
  })).filter(n => n.name);
  const agent = input.agent && typeof input.agent === 'object'
    ? { name: text(input.agent.name, 80), role: text(input.agent.role, 160), photo: image({ src: input.agent.photo }, false)?.src || '' }
    : { name: '', role: '', photo: '' };
  return {
    slug, title,
    country: text(input.country, 60),
    place: text(input.place, 160),
    locs, type, invest,
    badge: text(input.badge, 60),
    cardSub: text(input.cardSub, 120),
    priceUsd: int(input.priceUsd),
    bedrooms: int(input.bedrooms, 100),
    bathrooms: int(input.bathrooms, 100),
    area: int(input.area, 1e6),
    plot: int(input.plot, 1e8),
    floors: int(input.floors, 200),
    year: int(input.year, 2100),
    description: text(input.description, 8000),
    features,
    address: text(input.address, 300),
    mapsQuery: text(input.mapsQuery, 200),
    mapImage: image(input.mapImage),
    mapBadge: text(input.mapBadge, 80),
    lat: coord(input.lat, 90),
    lng: coord(input.lng, 180),
    areaText: text(input.areaText, 3000),
    nearby,
    photos,
    plan: image(input.plan),
    agent,
    seoTitle: text(input.seoTitle, 160),
    seoDescription: text(input.seoDescription, 300),
    i18n: translations(input.i18n, nearby.length, [...photos.map(p => p.src), image(input.plan)?.src, image(input.mapImage)?.src].filter(Boolean)),
  };
}

// EN and RU versions of the text fields. A language goes live only with status 'published'
// (machine translations are saved as 'draft' until someone has read them).
export const TEXT_LIMITS = { title: 160, country: 60, place: 160, badge: 60, cardSub: 120, description: 8000, mapBadge: 80, areaText: 3000, seoTitle: 160, seoDescription: 300 };
function translations(input, nearCount, imageSrcs) {
  const out = {};
  for (const lang of ['en', 'ru']) {
    const t = input && typeof input === 'object' ? input[lang] : null;
    if (!t || typeof t !== 'object') continue;
    const v = { status: t.status === 'published' ? 'published' : 'draft', machine: t.machine === true };
    for (const [k, max] of Object.entries(TEXT_LIMITS)) v[k] = text(t[k], max);
    v.agentRole = text(t.agentRole, 160);
    v.nearby = (Array.isArray(t.nearby) ? t.nearby : []).slice(0, nearCount).map(n => ({ name: text(n?.name, 120), meta: text(n?.meta, 120) }));
    // Photo captions (alt), keyed by the image address so reordering photos keeps them matched.
    const alts = t.alts && typeof t.alts === 'object' ? t.alts : {};
    v.alts = Object.fromEntries(imageSrcs.map(src => [src, text(alts[src], 200)]).filter(([, a]) => a));
    if (v.status === 'published' && !v.title) fail(lang.toUpperCase() + ': щоб опублікувати переклад, заповніть назву');
    out[lang] = v;
  }
  return out;
}
