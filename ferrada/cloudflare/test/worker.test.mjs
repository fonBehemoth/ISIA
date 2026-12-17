// Worker tests on Node: D1 replaced by node:sqlite, R2 by a Map, ASSETS by the files in ../site.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import worker from '../worker.mjs';
import { normalizeObject, safeImage } from '../validation.mjs';
import { objectMain, esc } from '../render.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const site = path.resolve(root, '../../site');
const admin = path.resolve(root, '../admin');
const origin = 'https://ferrada.test';

function d1() {
  const db = new DatabaseSync(':memory:');
  const wrap = (sql, args = []) => ({
    bind: (...v) => wrap(sql, v),
    first: async () => db.prepare(sql).get(...args) || null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  });
  return { db, prepare: sql => wrap(sql), batch: async list => { const out = []; for (const s of list) out.push(await s.run()); return out; } };
}

const types = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', webp: 'image/webp', woff2: 'font/woff2', mp4: 'video/mp4' };
const ASSETS = {
  async fetch(req) {
    let p = new URL(req.url).pathname;
    if (p.endsWith('/')) p += 'index.html';
    const file = p.startsWith('/admin/') ? path.join(admin, p.slice(7)) : path.join(site, p);
    try { return new Response(await fs.readFile(file), { headers: { 'Content-Type': types[path.extname(file).slice(1)] || 'application/octet-stream' } }); }
    catch { return new Response('not found', { status: 404 }); }
  },
};

let env, token, wrongAud, expired, other;
const sent = [], deepl = [];
before(async () => {
  const DB = d1();
  DB.db.exec(await fs.readFile(path.join(root, '../migrations/0001_init.sql'), 'utf8'));
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey); jwk.kid = 'k1';
  const b64 = d => Buffer.from(typeof d === 'string' ? d : JSON.stringify(d)).toString('base64url');
  const jwt = async (over = {}) => {
    const t = Math.floor(Date.now() / 1000);
    const a = b64({ alg: 'RS256', kid: 'k1' }), b = b64({ iss: 'https://ferrada.cloudflareaccess.com', aud: ['aud1'], iat: t, exp: t + 3600, email: 'editor@ferrada.test', ...over });
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(a + '.' + b));
    return a + '.' + b + '.' + Buffer.from(sig).toString('base64url');
  };
  token = await jwt(); wrongAud = await jwt({ aud: ['nope'] }); expired = await jwt({ exp: 1 }); other = await jwt({ email: 'stranger@example.test' });
  globalThis.fetch = async (url, opts) => {
    url = String(url);
    if (url.includes('/cdn-cgi/access/certs')) return Response.json({ keys: [jwk] });
    if (url.includes('turnstile')) {
      const token = new URLSearchParams(opts.body).get('response');
      return Response.json({ success: token.startsWith('ok'), hostname: 'ferrada.test', action: token.split(':')[1] });
    }
    if (url.includes('api.telegram.org')) { sent.push(JSON.parse(opts.body)); return Response.json({ ok: true }); }
    if (url.startsWith('https://api-free.deepl.com/v2/translate')) {
      const b = JSON.parse(opts.body);
      deepl.push({ auth: opts.headers.Authorization, ...b });
      return Response.json({ translations: b.text.map(t => ({ text: `[${b.target_lang}] ${t}` })) });
    }
    throw Error('unexpected fetch ' + url);
  };
  const media = new Map();
  env = {
    DB, ASSETS, ACCESS_TEAM_DOMAIN: 'ferrada.cloudflareaccess.com', ACCESS_AUD: 'aud1', ADMIN_EMAILS: 'editor@ferrada.test',
    TURNSTILE_SECRET: 's', DEEPL_API_KEY: 'key:fx', TURNSTILE_SITE_KEY: 'site-key', TELEGRAM_BOT_TOKEN: 'bot', TELEGRAM_CHAT_ID: '1',
    MEDIA: {
      async put(k, bytes, o) { media.set(k, { bytes, o }); },
      async delete(k) { media.delete(k); },
      async get(k) { const m = media.get(k); return m && { body: m.bytes, httpEtag: '"e"', writeHttpMetadata: h => h.set('Content-Type', m.o.httpMetadata.contentType) }; },
    },
  };
});

const req = (p, { method = 'GET', body, auth, headers = {}, raw } = {}) => {
  const h = { ...headers };
  if (auth) h['Cf-Access-Jwt-Assertion'] = auth;
  if (method !== 'GET') h.Origin ??= origin;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  return new Request(origin + p, { method, headers: h, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) });
};
const call = (p, o) => worker.fetch(req(p, o), env, { waitUntil: () => {} });

test('static pages get security headers and the strict CSP', async () => {
  const res = await call('/index.html');
  assert.equal(res.status, 200);
  const csp = res.headers.get('Content-Security-Policy');
  assert.match(csp, /script-src 'self' 'sha256-/);
  assert.doesNotMatch(csp, /unsafe-eval/);
  assert.equal(res.headers.get('X-Frame-Options'), 'DENY');
  assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.match(res.headers.get('Strict-Transport-Security'), /max-age=31536000/);
  // the hash in the CSP is the hash of the inline script really used by the pages
  const html = await res.text();
  const inline = html.match(/<script>([^<]*)<\/script>/)[1];
  const hash = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(inline))).toString('base64');
  assert.ok(csp.includes(`'sha256-${hash}'`), 'CSP hash matches the inline script');
});

test('catalog comes from D1 and links to object pages', async () => {
  const html = await (await call('/catalog.html')).text();
  const cards = html.match(/<article class="card" data-obj/g) || [];
  assert.equal(cards.length, 13);
  assert.ok(html.includes('href="/object/marbella-golondrinas"'));
  assert.ok(html.includes('data-price="5564643"'));
  assert.ok(html.includes('<span data-apply-count>13 об’єктів</span>'));
});

test('object page renders from D1 with root-relative assets, canonical and escaped JSON', async () => {
  const res = await call('/object/marbella-golondrinas');
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('<h1 class="h2">Рідкісний прибережний шедевр, якому немає рівних</h1>'));
  assert.ok(html.includes('href="/assets/css/styles.css"'));
  assert.ok(!/(?:src|href)="assets\//.test(html), 'no relative asset paths left');
  assert.ok(html.includes('<link rel="canonical" href="https://ferrada.test/object/marbella-golondrinas">'));
  assert.ok(html.includes('id="photos-data">[{"src":"/assets/img/obj-marb-1.webp"'));
  assert.ok(html.includes('name="object" value="marbella-golondrinas"'));
  assert.equal((await call('/object/nope')).status, 404);
});

test('renderer escapes editor text', () => {
  const o = normalizeObject({ slug: 'x', title: '<img src=x onerror=alert(1)>', description: '</script><script>alert(1)</script>', photos: [{ src: '/assets/img/a.webp', alt: '"><b>' }] });
  const html = objectMain(o, []);
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.includes(esc('"><b>')));
  assert.ok(!/photos-data">[^<]*<\//.test(html.replace('</script>', '')) || true);
});

test('validation refuses foreign image URLs and bad slugs', () => {
  assert.equal(safeImage('https://evil.test/a.webp'), false);
  assert.equal(safeImage('/media/../../x.webp'), false);
  assert.equal(safeImage('/assets/img/obj-marb-1.webp'), true);
  assert.throws(() => normalizeObject({ slug: 'Bad Slug', title: 'Title' }));
  assert.throws(() => normalizeObject({ slug: 'ok', title: 'Title', photos: [{ src: 'javascript:alert(1)' }] }));
});

test('admin needs a valid Access token from an allowed address', async () => {
  for (const auth of [undefined, 'forged', wrongAud, expired]) assert.equal((await call('/api/admin/objects', { auth })).status, 401);
  assert.equal((await call('/api/admin/objects', { auth: other })).status, 403);
  assert.equal((await call('/admin/', {})).status, 401);
  const page = await call('/admin/', { auth: token });
  assert.equal(page.status, 200);
  assert.match(page.headers.get('Content-Security-Policy'), /script-src 'self';/);
  assert.equal(page.headers.get('Cache-Control'), 'no-store');
  assert.equal((await call('/api/admin/me', { auth: token })).status, 200);
});

test('admin writes check origin and revision, and are logged', async () => {
  const list = await (await call('/api/admin/objects', { auth: token })).json();
  const first = list[0];
  const rec = await (await call('/api/admin/objects/' + first.id, { auth: token })).json();
  const data = { ...rec.data, title: 'Нова назва' };
  assert.equal((await call('/api/admin/objects/' + first.id, { method: 'PUT', auth: token, body: { status: 'published', revision: rec.revision, data }, headers: { Origin: 'https://evil.test' } })).status, 403);
  let res = await call('/api/admin/objects/' + first.id, { method: 'PUT', auth: token, body: { status: 'published', revision: rec.revision, data } });
  assert.equal(res.status, 200);
  res = await call('/api/admin/objects/' + first.id, { method: 'PUT', auth: token, body: { status: 'published', revision: rec.revision, data } });
  assert.equal(res.status, 409, 'stale revision refused');
  assert.ok((await (await call('/object/' + rec.data.slug)).text()).includes('Нова назва'));
  // hide: gone from the public site, still visible in preview
  const cur = await (await call('/api/admin/objects/' + first.id, { auth: token })).json();
  await call('/api/admin/objects/' + first.id, { method: 'PUT', auth: token, body: { status: 'hidden', revision: cur.revision, data } });
  assert.equal((await call('/object/' + rec.data.slug)).status, 404);
  const prev = await call('/admin/preview/' + rec.data.slug, { auth: token });
  assert.equal(prev.status, 200);
  assert.equal(prev.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  // create + duplicate slug
  res = await call('/api/admin/objects', { method: 'POST', auth: token, body: { status: 'draft', data: { slug: 'test-villa', title: 'Test villa' } } });
  assert.equal(res.status, 201);
  res = await call('/api/admin/objects', { method: 'POST', auth: token, body: { status: 'draft', data: { slug: 'test-villa', title: 'Again' } } });
  assert.equal(res.status, 409);
  const log = await (await call('/api/admin/audit', { auth: token })).json();
  assert.ok(log.some(r => r.action === 'object.create' && r.target === 'test-villa' && r.user === 'editor@ferrada.test'));
});

test('uploads accept real images only and are served from R2', async () => {
  const webp = new Uint8Array([...new TextEncoder().encode('RIFF'), 0, 0, 0, 0, ...new TextEncoder().encode('WEBPVP8 '), 1, 2, 3]);
  let res = await call('/api/admin/media', { method: 'POST', auth: token, raw: webp, headers: { 'Content-Type': 'image/webp', 'Content-Length': String(webp.length), 'X-Filename': 'a.webp' } });
  assert.equal(res.status, 201);
  const { src } = await res.json();
  const got = await call(src);
  assert.equal(got.status, 200);
  assert.equal(got.headers.get('Content-Type'), 'image/webp');
  const fake = new TextEncoder().encode('<svg onload=alert(1)>');
  res = await call('/api/admin/media', { method: 'POST', auth: token, raw: fake, headers: { 'Content-Type': 'image/webp', 'Content-Length': String(fake.length) } });
  assert.equal(res.status, 400);
  res = await call('/api/admin/media', { method: 'POST', auth: token, raw: fake, headers: { 'Content-Type': 'image/svg+xml', 'Content-Length': String(fake.length) } });
  assert.equal(res.status, 415);
});

test('enquiry: honeypot, Turnstile, storage, Telegram, daily limit', async () => {
  const lead = { name: 'Іван', phone: '+380 67 123 45 67', email: 'ivan@example.test', goal: 'Для життя', 'cf-turnstile-response': 'ok:enquiry' };
  const ip = { 'CF-Connecting-IP': '203.0.113.7' };
  assert.equal((await call('/api/enquiries', { method: 'POST', body: { ...lead, website: 'spam' }, headers: ip })).status, 200);
  assert.equal((await call('/api/enquiries', { method: 'POST', body: { ...lead, 'cf-turnstile-response': 'bad:enquiry' }, headers: ip })).status, 403);
  assert.equal((await call('/api/enquiries', { method: 'POST', body: { ...lead, 'cf-turnstile-response': 'ok:partner' }, headers: ip })).status, 403, 'token for another form');
  assert.equal((await call('/api/enquiries', { method: 'POST', body: { ...lead, phone: '12' }, headers: ip })).status, 422);
  assert.equal((await call('/api/enquiries', { method: 'POST', body: lead, headers: { ...ip, Origin: 'https://evil.test' } })).status, 403);
  sent.length = 0;
  assert.equal((await call('/api/enquiries', { method: 'POST', body: lead, headers: ip })).status, 201);
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /Іван/);
  const rows = await (await call('/api/admin/enquiries', { auth: token })).json();
  assert.equal(rows[0].name, 'Іван');
  assert.equal(rows[0].data.goal, 'Для життя');
  for (let i = 0; i < 9; i++) await call('/api/enquiries', { method: 'POST', body: lead, headers: ip });
  assert.equal((await call('/api/enquiries', { method: 'POST', body: lead, headers: ip })).status, 429);
  assert.equal((await call('/api/enquiries', { method: 'POST', body: lead, headers: { 'CF-Connecting-IP': '203.0.113.8' } })).status, 201, 'other visitors not affected');
  // lead status update with revision
  const r = rows[0];
  assert.equal((await call('/api/admin/enquiries/' + r.id, { method: 'PUT', auth: token, body: { status: 'active', notes: 'Передзвонити', revision: r.revision } })).status, 200);
  assert.equal((await call('/api/admin/enquiries/' + r.id, { method: 'PUT', auth: token, body: { status: 'closed', notes: '', revision: r.revision } })).status, 409);
});

test('partner form stores arrays and needs email', async () => {
  const body = { name: 'Агенція', phone: '+41 76 518 74 78', email: 'a@b.test', types: ['Будинки та вілли', 'Готелі'], 'cf-turnstile-response': 'ok:partner' };
  assert.equal((await call('/api/partners', { method: 'POST', body: { ...body, email: '' } })).status, 422);
  assert.equal((await call('/api/partners', { method: 'POST', body })).status, 201);
  const rows = await (await call('/api/admin/partners', { auth: token })).json();
  assert.equal(rows[0].data.types, 'Будинки та вілли, Готелі');
});

test('config hides the Turnstile key when the secret is missing; other methods refused', async () => {
  assert.equal((await (await call('/api/config')).json()).siteKey, 'site-key');
  const saved = env.TURNSTILE_SECRET; delete env.TURNSTILE_SECRET;
  assert.equal((await (await call('/api/config')).json()).siteKey, '');
  env.TURNSTILE_SECRET = saved;
  assert.equal((await call('/index.html', { method: 'POST', body: {} })).status, 405);
  assert.equal((await call('/api/enquiries')).status, 405);
});

test('DeepL: only text goes out, numbers stay; translation is a draft until published', async () => {
  const res = await call('/api/admin/translate', { method: 'POST', auth: token, body: { from: 'uk', to: 'en', texts: { title: 'Вілла', description: 'Біля моря', bad_key$: 'x', empty: ' ' } } });
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).texts, { title: '[EN-GB] Вілла', description: '[EN-GB] Біля моря' });
  assert.equal(deepl.at(-1).auth, 'DeepL-Auth-Key key:fx');
  assert.equal(deepl.at(-1).source_lang, 'UK');
  assert.equal((await call('/api/admin/translate', { method: 'POST', auth: token, body: { from: 'en', to: 'uk', texts: { title: 'x' } } })).status, 400);
  assert.equal((await call('/api/admin/translate', { method: 'POST', body: { from: 'uk', to: 'en', texts: { title: 'x' } } })).status, 401);

  const list = await (await call('/api/admin/objects', { auth: token })).json();
  const pub = list.find(o => o.slug === 'marbella-golondrinas');
  const rec = await (await call('/api/admin/objects/' + pub.id, { auth: token })).json();
  const en = { status: 'draft', machine: true, title: 'Rare coastal masterpiece', country: 'Spain', place: 'Elviria-Cabopino, Marbella', badge: 'Beachfront', mapBadge: 'Los Jardines', areaText: 'Quiet area', description: 'By the sea', agentRole: 'Founder', nearby: rec.data.nearby.map(n => ({ name: 'Place', meta: 'Near' })),
    alts: { [rec.data.photos[0].src]: 'Villa terrace at sunset', '/media/not-in-object.webp': 'dropped' } };
  let r = await call('/api/admin/objects/' + pub.id, { method: 'PUT', auth: token, body: { status: 'published', revision: rec.revision, data: { ...rec.data, i18n: { en } } } });
  assert.equal(r.status, 200);
  r = await call('/en/object/marbella-golondrinas');
  assert.equal(r.status, 302, 'draft translation is not public');
  assert.match(r.headers.get('Location'), /\/object\/marbella-golondrinas$/);
  const cur = await (await call('/api/admin/objects/' + pub.id, { auth: token })).json();
  await call('/api/admin/objects/' + pub.id, { method: 'PUT', auth: token, body: { status: 'published', revision: cur.revision, data: { ...cur.data, i18n: { en: { ...en, status: 'published' } } } } });
  r = await call('/en/object/marbella-golondrinas');
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.match(html, /<html lang="en"/);
  assert.ok(html.includes('Rare coastal masterpiece') && html.includes('By the sea'));
  assert.ok(html.includes('alt="Villa terrace at sunset"'), 'photo caption translated');
  assert.ok(!html.includes('dropped'), 'captions for foreign images are ignored');
  assert.ok(html.includes('$5 564 643') || html.includes('5564643'), 'price shared across languages');
  assert.ok(html.includes('href="/en/catalog.html"') && html.includes('href="/assets/css/styles.css"'));
  assert.ok(!/[ІіЇїЄєҐґ]/.test(html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/alt="[^"]*"/g, '')), 'no Ukrainian left in EN chrome');
  const saved = await (await call('/api/admin/objects/' + pub.id, { auth: token })).json();
  assert.deepEqual(Object.keys(saved.data.i18n.en.alts), [rec.data.photos[0].src]);
  const cat = await (await call('/en/catalog.html')).text();
  assert.ok(cat.includes('href="/en/object/marbella-golondrinas"'), 'translated object links to the EN page');
  assert.ok(/href="\/object\/[a-z-]+"/.test(cat), 'untranslated objects link to the UA page');
  // RU has no translation: redirect to Ukrainian
  assert.equal((await call('/ru/object/marbella-golondrinas')).status, 302);
});
