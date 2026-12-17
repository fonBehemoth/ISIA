// Ferrada Group on Cloudflare: one Worker in front of the static site (same shape as WHISKY ACADEMY).
//   public:  static pages, /catalog.html and /object/<slug> from D1, /media/* from R2,
//            POST /api/enquiries and /api/partners (Turnstile, honeypot, daily limit, Telegram notice)
//   admin:   /admin and /api/admin/* behind Cloudflare Access (verified here as well), audit log
import seed from './seed.mjs';
import { authenticate, sameOrigin } from './auth.mjs';
import { fail, readJson, normalizeObject, text, list, PHONE, EMAIL, TYPES, INVEST, FEATURES, LOCATIONS, PHOTO_TABS, NEAR_LABELS } from './validation.mjs';
import { objectPage, catalogPage } from './render.mjs';
import { localize } from './i18n.mjs';

// ---------- security headers (KAYO SecurityHeaders set) ----------
// The one inline script on every page adds the "js" class; it is allowed by hash, nothing else inline.
const JS_CLASS_HASH = "'sha256-Du+OJKJSbdUgz5nrHeWWINvez6XKDDU/tyj/5c2uvwo='";
const CSP_SITE = ["default-src 'self'", `script-src 'self' ${JS_CLASS_HASH} https://challenges.cloudflare.com`, "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://tile.openstreetmap.org", "font-src 'self'", "media-src 'self'", "connect-src 'self' https://challenges.cloudflare.com",
  'frame-src https://challenges.cloudflare.com', "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'", 'upgrade-insecure-requests'].join('; ');
const CSP_ADMIN = ["default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data: blob:", "font-src 'self'", "media-src 'self'",
  "connect-src 'self'", "frame-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'self'"].join('; ');
const BASE_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

function secure(response, { admin = false, cache } = {}) {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(BASE_HEADERS)) headers.set(k, v);
  const type = headers.get('Content-Type') || '';
  if (type.includes('text/html')) {
    headers.set('Content-Security-Policy', admin ? CSP_ADMIN : CSP_SITE);
    headers.set('X-Frame-Options', admin ? 'SAMEORIGIN' : 'DENY');
  }
  if (admin) { headers.set('Cache-Control', 'no-store'); headers.set('X-Robots-Tag', 'noindex, nofollow'); }
  else if (cache) headers.set('Cache-Control', cache);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const html = (body, status = 200) => new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });

// ---------- data ----------
const now = () => new Date().toISOString();
const parseRow = row => ({ ...JSON.parse(row.data), id: row.id, status: row.status, sort: row.sort, revision: row.revision, updatedAt: row.updated_at, updatedBy: row.updated_by });

async function ensureSeed(env) {
  if (!env.DB) return;
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM objects').first();
  if (row && row.n > 0) return;
  const time = now();
  await env.DB.batch(seed.objects.map((o, i) => env.DB.prepare(
    'INSERT OR IGNORE INTO objects(id,slug,status,sort,data,revision,created_at,updated_at,updated_by) VALUES(?,?,?,?,?,0,?,?,?)',
  ).bind(crypto.randomUUID(), o.slug, 'published', i, JSON.stringify(normalizeObject(o)), time, time, 'seed')));
}

async function published(env) {
  if (!env.DB) return null;
  await ensureSeed(env);
  const rows = (await env.DB.prepare("SELECT * FROM objects WHERE status='published' ORDER BY sort, created_at").all()).results;
  return rows.map(parseRow);
}

async function audit(env, user, action, target = '') {
  await env.DB.prepare('INSERT INTO audit(at,user,action,target) VALUES(?,?,?,?)').bind(now(), user, action, String(target).slice(0, 200)).run();
}

// ---------- public forms ----------
async function ipHash(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const data = new TextEncoder().encode((env.IP_SALT || 'ferrada') + '|' + ip);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function turnstile(request, env, token, action) {
  if (!env.TURNSTILE_SECRET) fail('Надсилання заявок ще не підключено', 503);
  if (typeof token !== 'string' || !token || token.length > 2048) fail('Перевірка не пройдена. Спробуйте ще раз.', 403);
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: request.headers.get('CF-Connecting-IP') || '' }),
  });
  const result = await r.json().catch(() => ({}));
  if (!result.success || result.hostname !== new URL(request.url).hostname || result.action !== action) fail('Перевірка не пройдена. Спробуйте ще раз.', 403);
}

const DAILY_LIMIT = 10; // per visitor and form, like KAYO's daily form limits
async function underLimit(env, table, hash) {
  const since = new Date(Date.now() - 864e5).toISOString();
  const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ip_hash=? AND created_at>?`).bind(hash, since).first();
  if ((row?.n || 0) >= DAILY_LIMIT) fail('Забагато заявок за добу. Зателефонуйте нам або напишіть у Telegram.', 429);
}

async function notify(env, title, rows) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return;
  const e = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const lines = rows.filter(([, v]) => v).map(([k, v]) => `<b>${e(k)}:</b> ${e(v)}`);
  const body = `<b>${e(title)}</b>\n\n${lines.join('\n')}${env.SITE_ORIGIN ? `\n\n${e(env.SITE_ORIGIN)}/admin/` : ''}`.slice(0, 4000);
  try {
    const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: body, parse_mode: 'HTML', disable_web_page_preview: true }),
    });
    if (!r.ok) console.error('telegram', r.status);
  } catch (err) { console.error('telegram', err?.message); }
}

const ENQUIRY_FIELDS = { topic: 'Тема', goal: 'Мета', type: 'Тип', business: 'Бізнес', sale: 'Що продає', message: 'Повідомлення' };
async function enquiry(request, env, ctx) {
  sameOrigin(request);
  if (!env.DB) fail('Надсилання заявок ще не підключено', 503);
  const body = await readJson(request);
  if (text(body.website)) return json({ ok: true }); // honeypot
  const name = text(body.name, 100), phone = text(body.phone, 30), email = text(body.email, 200), object = text(body.object, 80);
  if (name.length < 2 || !PHONE.test(phone) || (email && !EMAIL.test(email))) fail('Перевірте ім’я, телефон та email', 422);
  await turnstile(request, env, body['cf-turnstile-response'], 'enquiry');
  const hash = await ipHash(request, env);
  await underLimit(env, 'enquiries', hash);
  const extra = Object.fromEntries(Object.keys(ENQUIRY_FIELDS).map(k => [k, list(body[k], 300).join(', ')]).filter(([, v]) => v));
  const kind = object ? 'object' : extra.topic === 'business' || extra.business || extra.sale ? 'business' : 'contact';
  const id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO enquiries(id,created_at,kind,name,phone,email,object,data,ip_hash) VALUES(?,?,?,?,?,?,?,?,?)')
    .bind(id, now(), kind, name, phone, email, object, JSON.stringify(extra), hash).run();
  const work = notify(env, 'Нова заявка з сайту', [["Ім'я", name], ['Телефон', phone], ['Email', email], ['Об’єкт', object],
    ...Object.entries(extra).map(([k, v]) => [ENQUIRY_FIELDS[k], v])]);
  ctx?.waitUntil ? ctx.waitUntil(work) : await work;
  return json({ ok: true }, 201);
}

const PARTNER_FIELDS = { status: 'Статус', company: 'Компанія', city: 'Місто', site: 'Сайт', social: 'Соцмережі', license: 'Ліцензія', contact: 'Спосіб зв’язку',
  langs: 'Мови', countries: 'Країни', regions: 'Регіони', types: 'Типи об’єктів', market: 'Ринок', count: 'Кількість об’єктів', range: 'Ціновий діапазон' };
async function partner(request, env, ctx) {
  sameOrigin(request);
  if (!env.DB) fail('Надсилання анкет ще не підключено', 503);
  const body = await readJson(request, 24000);
  if (text(body.website)) return json({ ok: true });
  const name = text(body.name, 100), phone = text(body.phone, 30), email = text(body.email, 200);
  if (name.length < 2 || !PHONE.test(phone) || !EMAIL.test(email)) fail('Перевірте ім’я, телефон та email', 422);
  await turnstile(request, env, body['cf-turnstile-response'], 'partner');
  const hash = await ipHash(request, env);
  await underLimit(env, 'partners', hash);
  const extra = Object.fromEntries(Object.keys(PARTNER_FIELDS).map(k => [k, list(body[k], 300).join(', ')]).filter(([, v]) => v));
  await env.DB.prepare('INSERT INTO partners(id,created_at,name,phone,email,data,ip_hash) VALUES(?,?,?,?,?,?,?)')
    .bind(crypto.randomUUID(), now(), name, phone, email, JSON.stringify(extra), hash).run();
  const work = notify(env, 'Нова анкета партнера', [["Ім'я", name], ['Телефон', phone], ['Email', email], ...Object.entries(extra).map(([k, v]) => [PARTNER_FIELDS[k], v])]);
  ctx?.waitUntil ? ctx.waitUntil(work) : await work;
  return json({ ok: true }, 201);
}

// ---------- admin API ----------
const LEAD_TABLES = { enquiries: 'enquiries', partners: 'partners' };

async function upload(request, env, user) {
  sameOrigin(request);
  if (!env.MEDIA) fail('Сховище R2 не підключено', 503);
  const length = Number(request.headers.get('Content-Length'));
  if (!length || length > 12e6) fail('Файл має бути меншим за 12 МБ', 413);
  const mime = request.headers.get('Content-Type');
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[mime];
  if (!ext) fail('Підтримуються JPEG, PNG і WebP', 415);
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > 12e6) fail('Файл завеликий', 413);
  const sig = String.fromCharCode(...bytes.slice(0, 12));
  const valid = ext === 'jpg' ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    : ext === 'png' ? sig.startsWith('\x89PNG\r\n\x1a\n') : sig.startsWith('RIFF') && sig.slice(8, 12) === 'WEBP';
  if (!valid) fail('Вміст файлу не відповідає формату');
  const id = crypto.randomUUID(), key = id + '.' + ext;
  let filename = 'image';
  try { filename = decodeURIComponent(request.headers.get('X-Filename') || 'image').slice(0, 200); } catch {}
  await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: mime, cacheControl: 'public, max-age=31536000, immutable' } });
  try {
    await env.DB.prepare('INSERT INTO media(id,object_key,filename,mime,bytes,created_at,created_by) VALUES(?,?,?,?,?,?,?)').bind(id, key, filename, mime, bytes.length, now(), user).run();
  } catch (err) { await env.MEDIA.delete(key); throw err; }
  await audit(env, user, 'media.upload', key);
  return json({ id, src: '/media/' + key, filename, bytes: bytes.length }, 201);
}

// DeepL: { from: 'uk'|'ru', to: 'en'|'ru'|'uk', texts: { field: text } } -> { texts }. Only text goes out;
// numbers are separate fields and are never sent. The key is a Worker secret (DEEPL_API_KEY).
const DEEPL_LANG = { uk: 'UK', ru: 'RU', en: 'EN-GB' };
async function translate(env, body, user) {
  if (!env.DEEPL_API_KEY) fail('DeepL не підключено: додайте ключ DEEPL_API_KEY (див. README)', 503);
  const from = body?.from, to = body?.to;
  if (!['uk', 'ru'].includes(from) || !DEEPL_LANG[to] || from === to) fail('Невірна пара мов');
  const entries = Object.entries(body.texts && typeof body.texts === 'object' ? body.texts : {})
    .filter(([k, v]) => /^[a-zA-Z0-9.]{1,40}$/.test(k) && typeof v === 'string' && v.trim()).slice(0, 120);
  if (!entries.length) return { texts: {} };
  if (entries.reduce((n, [, v]) => n + v.length, 0) > 40000) fail('Забагато тексту для одного перекладу');
  const host = env.DEEPL_API_KEY.endsWith(':fx') ? 'https://api-free.deepl.com' : 'https://api.deepl.com';
  const res = await fetch(host + '/v2/translate', {
    method: 'POST',
    headers: { Authorization: 'DeepL-Auth-Key ' + env.DEEPL_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: entries.map(([, v]) => v), source_lang: DEEPL_LANG[from], target_lang: DEEPL_LANG[to], preserve_formatting: true }),
  });
  if (res.status === 456) fail('DeepL: вичерпано ліміт символів на місяць', 502);
  if (res.status === 403) fail('DeepL: ключ не прийнято', 502);
  if (!res.ok) fail('DeepL не відповів (' + res.status + '). Спробуйте пізніше', 502);
  const data = await res.json();
  const out = {};
  entries.forEach(([k], i) => { out[k] = String(data.translations?.[i]?.text ?? ''); });
  await audit(env, user, 'translate', `${from}→${to}, ${entries.length} полів`);
  return { texts: out };
}

async function admin(request, env, path, user) {
  if (!env.DB) fail('База D1 не підключена', 503);
  await ensureSeed(env);
  const method = request.method;
  if (method !== 'GET') sameOrigin(request);
  const id = path.split('/')[4];

  if (path === '/api/admin/me' && method === 'GET') return json({ user, telegram: !!env.TELEGRAM_BOT_TOKEN, turnstile: !!env.TURNSTILE_SECRET, media: !!env.MEDIA, deepl: !!env.DEEPL_API_KEY,
      options: { types: TYPES, invest: INVEST, features: FEATURES, locs: LOCATIONS, tabs: PHOTO_TABS, near: NEAR_LABELS } });

  if (path === '/api/admin/translate' && method === 'POST') return json(await translate(env, await readJson(request, 60000), user));

  if (path === '/api/admin/objects' && method === 'GET') {
    const rows = (await env.DB.prepare('SELECT * FROM objects ORDER BY sort, created_at').all()).results.map(parseRow);
    return json(rows.map(o => ({ id: o.id, slug: o.slug, title: o.title, country: o.country, status: o.status, sort: o.sort, photo: o.photos[0]?.src || '', priceUsd: o.priceUsd, updatedAt: o.updatedAt, updatedBy: o.updatedBy })));
  }
  if (path === '/api/admin/objects' && method === 'POST') {
    const body = await readJson(request, 200000);
    const data = normalizeObject(body.data);
    const status = ['draft', 'published', 'hidden'].includes(body.status) ? body.status : 'draft';
    const max = await env.DB.prepare('SELECT COALESCE(MAX(sort),-1)+1 AS n FROM objects').first();
    const newId = crypto.randomUUID(), time = now();
    try {
      await env.DB.prepare('INSERT INTO objects(id,slug,status,sort,data,revision,created_at,updated_at,updated_by) VALUES(?,?,?,?,?,0,?,?,?)')
        .bind(newId, data.slug, status, max.n, JSON.stringify(data), time, time, user).run();
    } catch (err) {
      if (/UNIQUE/i.test(String(err?.message))) fail('Об’єкт з такою адресою сторінки вже існує', 409);
      throw err;
    }
    await audit(env, user, 'object.create', data.slug);
    return json({ id: newId, revision: 0 }, 201);
  }
  if (path === '/api/admin/objects/order' && method === 'PUT') {
    const body = await readJson(request, 40000);
    if (!Array.isArray(body.ids) || body.ids.length > 1000 || body.ids.some(x => typeof x !== 'string')) fail('Некоректний порядок');
    await env.DB.batch(body.ids.map((x, i) => env.DB.prepare('UPDATE objects SET sort=? WHERE id=?').bind(i, x)));
    await audit(env, user, 'object.reorder', body.ids.length + ' items');
    return json({ ok: true });
  }
  if (/^\/api\/admin\/objects\/[a-f0-9-]{36}$/.test(path)) {
    if (method === 'GET') {
      const row = await env.DB.prepare('SELECT * FROM objects WHERE id=?').bind(id).first();
      if (!row) fail('Об’єкт не знайдено', 404);
      const o = parseRow(row);
      return json({ id: o.id, status: o.status, revision: o.revision, updatedAt: o.updatedAt, updatedBy: o.updatedBy, data: JSON.parse(row.data) });
    }
    if (method === 'PUT') {
      const body = await readJson(request, 200000);
      if (!Number.isInteger(body.revision)) fail('Потрібна версія запису');
      const data = normalizeObject(body.data);
      const status = ['draft', 'published', 'hidden'].includes(body.status) ? body.status : 'draft';
      let result;
      try {
        result = await env.DB.prepare('UPDATE objects SET slug=?,status=?,data=?,revision=revision+1,updated_at=?,updated_by=? WHERE id=? AND revision=?')
          .bind(data.slug, status, JSON.stringify(data), now(), user, id, body.revision).run();
      } catch (err) {
        if (/UNIQUE/i.test(String(err?.message))) fail('Об’єкт з такою адресою сторінки вже існує', 409);
        throw err;
      }
      if (!result.meta.changes) fail('Об’єкт уже змінено в іншій вкладці. Оновіть сторінку.', 409);
      await audit(env, user, 'object.' + (status === 'published' ? 'publish' : 'save'), data.slug);
      return json({ revision: body.revision + 1 });
    }
  }
  if (path === '/api/admin/media' && method === 'POST') return upload(request, env, user);
  if (path === '/api/admin/media' && method === 'GET') {
    const rows = (await env.DB.prepare('SELECT id,object_key,filename,bytes,created_at,created_by FROM media ORDER BY created_at DESC LIMIT 500').all()).results;
    return json(rows.map(r => ({ ...r, src: '/media/' + r.object_key })));
  }
  const lead = path.match(/^\/api\/admin\/(enquiries|partners)(?:\/([a-f0-9-]{36}))?$/);
  if (lead) {
    const table = LEAD_TABLES[lead[1]];
    if (!lead[2] && method === 'GET') {
      const url = new URL(request.url), status = url.searchParams.get('status') || '';
      if (status && !['new', 'active', 'closed'].includes(status)) fail('Невідомий статус');
      const rows = (await env.DB.prepare(`SELECT id,created_at,${table === 'enquiries' ? 'kind,object,' : ''}name,phone,email,data,status,notes,revision FROM ${table} WHERE (?='' OR status=?) ORDER BY created_at DESC LIMIT 200`).bind(status, status).all()).results;
      return json(rows.map(r => ({ ...r, data: JSON.parse(r.data || '{}') })));
    }
    if (lead[2] && method === 'PUT') {
      const body = await readJson(request, 24000);
      if (!['new', 'active', 'closed'].includes(body.status) || typeof body.notes !== 'string' || body.notes.length > 10000 || !Number.isInteger(body.revision)) fail('Некоректні дані');
      const r = await env.DB.prepare(`UPDATE ${table} SET status=?,notes=?,revision=revision+1 WHERE id=? AND revision=?`).bind(body.status, body.notes, lead[2], body.revision).run();
      if (!r.meta.changes) fail('Запис уже змінено. Оновіть список.', 409);
      await audit(env, user, table + '.update', lead[2] + ' ' + body.status);
      return json({ revision: body.revision + 1 });
    }
  }
  if (path === '/api/admin/audit' && method === 'GET') {
    return json((await env.DB.prepare('SELECT at,user,action,target FROM audit ORDER BY id DESC LIMIT 200').all()).results);
  }
  fail('Маршрут не знайдено', 404);
}

// ---------- pages ----------
async function asset(env, request, path) {
  return env.ASSETS.fetch(new Request(new URL(path, request.url), { method: 'GET', headers: request.headers }));
}

async function renderObject(request, env, slug, { preview = false, lang = 'uk' } = {}) {
  const objects = await published(env);
  let o = objects?.find(x => x.slug === slug);
  if (!o && preview) {
    const row = await env.DB.prepare('SELECT * FROM objects WHERE slug=?').bind(slug).first();
    if (row) o = parseRow(row);
  }
  if (!o) return null;
  const local = localize(o, lang);
  if (!local) return 'untranslated';
  o = local;
  const shellRes = await asset(env, request, (lang === 'uk' ? '' : '/' + lang) + '/object.html');
  if (!shellRes.ok) return null;
  const others = objects.filter(x => x.slug !== o.slug).map(x => localize(x, lang)).filter(Boolean);
  const similar = [...others.filter(x => x.country === o.country), ...others.filter(x => x.country !== o.country)].slice(0, 4);
  const origin = env.SITE_ORIGIN || new URL(request.url).origin;
  let body = objectPage(await shellRes.text(), o, similar, origin, lang);
  if (preview) body = body.replace('<html lang="uk"', '<html lang="uk" data-preview').replace('<main id="main"', '<p class="preview-banner">Попередній перегляд: ' + (o.status === 'published' ? 'опубліковано' : 'не опубліковано') + '</p>\n<main id="main"');
  return html(body);
}

async function notFound(env, request) {
  const res = await asset(env, request, '/404.html');
  return res.ok ? new Response(res.body, { status: 404, headers: res.headers }) : html('<!DOCTYPE html><title>Сторінку не знайдено</title><p>Сторінку не знайдено. <a href="/">На головну</a></p>', 404);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    let path;
    try { path = decodeURIComponent(url.pathname); } catch { return json({ error: 'Некоректна адреса' }, 400); }
    const isAdmin = path === '/admin' || path.startsWith('/admin/') || path.startsWith('/api/admin/');
    try {
      if (url.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(url.hostname)) { url.protocol = 'https:'; return Response.redirect(url, 308); }

      if (path === '/api/config' && request.method === 'GET') return json({ siteKey: env.TURNSTILE_SECRET ? env.TURNSTILE_SITE_KEY || '' : '' });
      if (path === '/api/enquiries') { if (request.method !== 'POST') fail('Метод не дозволено', 405); return await enquiry(request, env, ctx); }
      if (path === '/api/partners') { if (request.method !== 'POST') fail('Метод не дозволено', 405); return await partner(request, env, ctx); }

      if (isAdmin) {
        const user = await authenticate(request, env);
        if (path.startsWith('/api/')) return secure(await admin(request, env, path, user), { admin: true });
        const preview = path.match(/^\/admin\/preview\/([a-z0-9-]+)$/);
        if (preview) {
          // Rendered like the public page (site CSP), but never cached or indexed.
          const res = secure((await renderObject(request, env, preview[1], { preview: true })) || await notFound(env, request), { cache: 'no-store' });
          res.headers.set('X-Robots-Tag', 'noindex, nofollow');
          return res;
        }
        const res = await asset(env, request, path === '/admin' ? '/admin/' : path);
        return secure(res, { admin: true });
      }
      if (path.startsWith('/api/')) fail('Маршрут не знайдено', 404);
      if (!['GET', 'HEAD'].includes(request.method)) fail('Метод не дозволено', 405);

      if (/^\/media\/[a-f0-9-]{36}\.(?:jpg|png|webp)$/.test(path)) {
        const object = env.MEDIA && await env.MEDIA.get(path.slice(7));
        if (!object) return secure(await notFound(env, request));
        const headers = new Headers({ 'X-Content-Type-Options': 'nosniff' });
        object.writeHttpMetadata(headers); headers.set('ETag', object.httpEtag);
        return secure(new Response(request.method === 'HEAD' ? null : object.body, { headers }));
      }

      const objectMatch = path.match(/^(?:\/(en|ru))?\/object\/([a-z0-9-]+)\/?$/);
      if (objectMatch) {
        const lang = objectMatch[1] || 'uk';
        const res = env.DB && await renderObject(request, env, objectMatch[2], { lang });
        if (res === 'untranslated') return Response.redirect(new URL('/object/' + objectMatch[2], url), 302);
        return secure(res || await notFound(env, request), { cache: 'public, max-age=0, must-revalidate' });
      }

      const catalogMatch = path.match(/^(?:\/(en|ru))?\/catalog(?:\.html)?$/);
      if (catalogMatch && env.DB) {
        const lang = catalogMatch[1] || 'uk';
        // Objects without a published translation stay in the list in Ukrainian and link to the Ukrainian page.
        const objects = (await published(env))?.map(o => localize(o, lang) || { ...o, untranslated: true });
        const res = await asset(env, request, (lang === 'uk' ? '' : '/' + lang) + '/catalog.html');
        if (res.ok && objects?.length) return secure(html(catalogPage(await res.text(), objects, lang)), { cache: 'public, max-age=0, must-revalidate' });
        return secure(res);
      }

      const res = await env.ASSETS.fetch(request);
      if (res.status === 404) return secure(await notFound(env, request));
      const cache = /\.(?:woff2)$/.test(path) ? 'public, max-age=31536000, immutable'
        : /^\/assets\/(?:img|icons|video)\//.test(path) ? 'public, max-age=2592000'
        : /^\/assets\/(?:css|js)\//.test(path) ? 'public, max-age=3600' : undefined;
      return secure(res, { cache });
    } catch (err) {
      if (!err.status) console.error(err?.stack || err);
      const res = json({ error: err.status ? err.message : 'Помилка сервера' }, err.status || 500);
      return secure(res, { admin: isAdmin });
    }
  },
};
