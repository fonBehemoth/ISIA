// Admin sign-in: Cloudflare Access in front of /admin and /api/admin (same check as WHISKY ACADEMY).
// The Worker verifies the signed Access token itself, so a request that bypasses Access is refused.
// ADMIN_EMAILS (comma list) narrows access further: only those addresses may use the admin.
import { fail } from './validation.mjs';

const cache = new Map();
const decode = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0));
const local = url => ['localhost', '127.0.0.1'].includes(new URL(url).hostname);

export async function authenticate(request, env) {
  // Local development only: wrangler dev with DEV_ADMIN_EMAIL in .dev.vars (never deployed).
  if (env.DEV_ADMIN_EMAIL && local(request.url)) return env.DEV_ADMIN_EMAIL;
  if (!/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_TEAM_DOMAIN || '') || !env.ACCESS_AUD || env.ACCESS_AUD.startsWith('REPLACE')) {
    fail('Вхід через Cloudflare Access ще не налаштовано', 503);
  }
  const jwt = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!jwt || jwt.length > 16000) fail('Потрібен вхід через Cloudflare Access', 401);
  let email;
  try {
    const parts = jwt.split('.');
    if (parts.length !== 3) throw Error();
    const head = JSON.parse(new TextDecoder().decode(decode(parts[0])));
    const claims = JSON.parse(new TextDecoder().decode(decode(parts[1])));
    const now = Math.floor(Date.now() / 1000), issuer = 'https://' + env.ACCESS_TEAM_DOMAIN;
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (head.alg !== 'RS256' || claims.iss !== issuer || !Number.isFinite(claims.exp) || claims.exp <= now ||
        !Number.isFinite(claims.iat) || claims.iat > now + 30 || claims.nbf > now + 30 ||
        !aud.includes(env.ACCESS_AUD) || typeof claims.email !== 'string') throw Error();
    let keys = cache.get(issuer);
    if (!keys || keys.until < Date.now() || !keys.items.some(k => k.kid === head.kid)) {
      const response = await fetch(issuer + '/cdn-cgi/access/certs');
      if (!response.ok) throw Error();
      keys = { items: (await response.json()).keys, until: Date.now() + 300000 };
      cache.set(issuer, keys);
    }
    const jwk = keys.items.find(k => k.kid === head.kid && k.kty === 'RSA');
    if (!jwk) throw Error();
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, decode(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]))) throw Error();
    email = claims.email.toLowerCase();
  } catch {
    fail('Сесія входу недійсна. Увійдіть знову.', 401);
  }
  const allowed = (env.ADMIN_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  if (allowed.length && !allowed.includes(email)) fail('Цій адресі доступ до панелі не надано', 403);
  return email;
}

export function sameOrigin(request) {
  if (request.headers.get('Origin') !== new URL(request.url).origin) fail('Недопустиме джерело запиту', 403);
}
