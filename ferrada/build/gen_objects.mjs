// Static object pages for the preview: one page per catalog and home-slider card, from the same
// renderer the Cloudflare Worker uses for /object/<slug>. Marbella keeps pages/object.html.
//   node gen_objects.mjs   -> writes pages/object-<slug>.html and points the cards at them
import { readFileSync, writeFileSync } from 'node:fs';
import { objectMain } from '../cloudflare/render.mjs';
import { normalizeObject } from '../cloudflare/validation.mjs';
import seed from '../cloudflare/seed.mjs';

const here = new URL('.', import.meta.url).pathname;
const MARBELLA = 'marbella-golondrinas';

// Home "Перспективні об’єкти" slider: not in the CMS yet, data as shown on the cards.
const home = [
  { slug: 'damac-lagoons', card: 'Damac Lagoons', title: 'Вілла Damac Lagoons', country: 'ОАЕ', place: 'Дубай', type: 'villa', invest: 'offplan', locs: ['uae'], badge: 'від $708 000', cardSub: 'Damac · таунхауси та вілли', photo: 'obj-damac.webp' },
  { slug: 'sobha-reserve', card: 'Sobha Reserve', title: 'Будинок Sobha Reserve', country: 'ОАЕ', place: 'Дубай', type: 'villa', invest: 'offplan', locs: ['uae'], badge: 'від $2 млн', cardSub: 'Sobha Realty · 4–5 спалень', photo: 'obj-sobha.webp' },
  { slug: 'aeon', card: 'AEON', title: 'Житловий комплекс AEON від Emaar', country: 'ОАЕ', place: 'Дубай', type: 'apartment', invest: 'offplan', locs: ['uae'], badge: 'від $465 000', cardSub: 'Emaar · 1–3 спальні', photo: 'obj-aeon.webp' },
  { slug: 'binghatti-apex', card: 'Binghatti Apex', title: 'Binghatti Apex', country: 'ОАЕ', place: 'Дубай', type: 'apartment', invest: 'offplan', locs: ['uae'], badge: 'від $177 000', cardSub: 'Binghatti · студії та 1 спальня', photo: 'obj-binghatti.webp', alt: 'Інтер’єр Binghatti Apex' },
  { slug: 'cannes-pool-studio', card: 'Студія з басейном у Каннах', title: 'Студія з басейном у Каннах', country: 'Франція', place: 'Канни', type: 'apartment', invest: 'ready', locs: ['france', 'france-azur'], badge: 'від €100 000', cardSub: 'Закрита резиденція · готовий', photo: 'obj-cannes.webp' },
  { slug: 'cap-antibes', card: 'Вілла в Кап-д’Антіб', title: 'Вілла в Кап-д’Антіб', country: 'Франція', place: 'Кап-д’Антіб', type: 'villa', invest: 'ready', locs: ['france', 'france-azur'], priceUsd: 3700000, bedrooms: 3, cardSub: '3 спальні · готовий', photo: 'obj-cap-antibes.webp' },
  { slug: 'ivano-frankivsk', card: 'Комплекс в Івано-Франківську', title: 'Комплекс в Івано-Франківську', country: 'Україна', place: 'Івано-Франківськ', type: 'commercial', invest: 'ready', locs: [], cardSub: 'Комерційна · готовий', photo: 'obj-ivano-frankivsk.webp' },
].map(h => ({ ...h, photos: [{ src: '/assets/img/' + h.photo, alt: h.alt || h.title, tab: 'ext' }] }));

const objects = [...seed.objects.filter(o => o.slug !== MARBELLA), ...home].map(o => ({ ...normalizeObject(o), card: o.card || o.title }));
const file = o => (o.slug === MARBELLA ? 'object.html' : `object-${o.slug}.html`);

// Root-relative links (Worker) -> page-relative links (static preview).
const relative = html => html
  .replace(/"\/assets\//g, '"assets/')
  .replace(/"\/catalog\.html"/g, '"catalog.html"')
  .replace(/"\/object\/([a-z0-9-]+)"/g, (m, slug) => `"${file({ slug })}"`);

const esc = s => s.replace(/\n/g, ' ');
for (const o of objects) {
  const similar = objects.filter(x => x !== o && x.country === o.country).slice(0, 3);
  const desc = [o.title, o.cardSub, [o.place, o.country].filter(Boolean).join(', ')].filter(Boolean).join('. ');
  const page = `title: ${esc(o.title)} — Ferrada Group\ndescription: ${esc(desc)}\nactive: catalog\nscripts: object.js\n---\n` + relative(objectMain(o, similar)) + '\n';
  writeFileSync(here + 'pages/' + file(o), page);
}

// Point each card (catalog + home slider) at its own page, matched by the card title.
const byTitle = new Map(objects.map(o => [o.card, file(o)]));
for (const name of ['catalog.html', 'index.html']) {
  const path = here + 'pages/' + name;
  const src = readFileSync(path, 'utf8').replace(/<article class="card"[\s\S]*?<\/article>/g, card => {
    const title = card.match(/<h3[^>]*>(.*?)<\/h3>/)?.[1];
    const target = byTitle.get(title);
    if (!target) throw Error(`${name}: no object for card "${title}"`);
    return card.replace(/href="object[^"]*\.html"/g, `href="${target}"`);
  });
  writeFileSync(path, src);
}
console.log('object pages:', objects.length);
