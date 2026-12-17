// Languages for the Worker: object text per language, plural words, and the UA → EN/RU swap of the page chrome
// (the same rules as build/build.py, using the same build/i18n/strings.tsv via i18n-strings.mjs).
import STRINGS from './i18n-strings.mjs';

export const LANGS = ['uk', 'en', 'ru'];
// Object fields that are written per language. Numbers (price, area…) are shared and never translated.
export const LANG_FIELDS = ['title', 'country', 'place', 'badge', 'cardSub', 'description', 'mapBadge', 'areaText', 'seoTitle', 'seoDescription'];

const CYR = /[А-Яа-яІіЇїЄєҐґ]/;
const ATTRS = new Set(['alt', 'title', 'placeholder', 'aria-label', 'aria-roledescription', 'content', 'data-default', 'value', 'label']);

const WORDS = {
  uk: { bed: ['спальня', 'спальні', 'спалень'], bath: ['ванна', 'ванні', 'ванних'], plot: 'ділянка', m2: 'м²', obj: ['об’єкт', 'об’єкти', 'об’єктів'] },
  ru: { bed: ['спальня', 'спальни', 'спален'], bath: ['ванная', 'ванные', 'ванных'], plot: 'участок', m2: 'м²', obj: ['объект', 'объекта', 'объектов'] },
  en: { bed: ['bedroom', 'bedrooms', 'bedrooms'], bath: ['bathroom', 'bathrooms', 'bathrooms'], plot: 'plot', m2: 'm²', obj: ['property', 'properties', 'properties'] },
};
export function word(lang, key, n) {
  const f = (WORDS[lang] || WORDS.uk)[key];
  if (typeof f === 'string') return f;
  if (lang === 'en') return n === 1 ? f[0] : f[2];
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? f[0] : a >= 2 && a <= 4 && (b < 12 || b > 14) ? f[1] : f[2];
}

// The object as shown in `lang`: published translations replace the Ukrainian text, numbers stay.
// Returns null when that language has no published translation.
export function localize(o, lang) {
  if (lang === 'uk') return o;
  const t = o.i18n?.[lang];
  if (!t || t.status !== 'published' || !t.title) return null;
  const out = { ...o };
  for (const k of LANG_FIELDS) if (t[k]) out[k] = t[k];
  if (t.agentRole) out.agent = { ...o.agent, role: t.agentRole };
  out.nearby = o.nearby.map((n, i) => ({ ...n, name: t.nearby?.[i]?.name || n.name, meta: t.nearby?.[i]?.meta || n.meta }));
  const alt = img => (img && t.alts?.[img.src] ? { ...img, alt: t.alts[img.src] } : img);
  out.photos = o.photos.map(alt);
  out.plan = alt(o.plan);
  out.mapImage = alt(o.mapImage);
  return out;
}

// Ukrainian page chrome → EN/RU: text nodes and user-facing attributes, whole string first, then compound parts.
export function translateHtml(html, lang) {
  const words = STRINGS[lang];
  if (!words) return html;
  const phrase = key => {
    if (!CYR.test(key) || key in words) return words[key] ?? key;
    for (const sep of [' — ', '. ', ' · ', ', ']) {
      const parts = key.split(sep);
      if (parts.length > 1) { const done = parts.map(phrase); if (!done.includes(null)) return done.join(sep); }
    }
    return null;
  };
  const look = s => {
    const key = s.split(/\s+/).filter(Boolean).join(' ');
    const out = phrase(key);
    if (out == null || out === key) return s;
    return s.match(/^\s*/)[0] + out + s.match(/\s*$/)[0];
  };
  let out = '', pos = 0;
  for (const m of html.matchAll(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>|<!--[\s\S]*?-->|<[^>]+>/g)) {
    out += look(html.slice(pos, m.index));
    let tok = m[0];
    if (tok.startsWith('<script')) tok = tok.replace(/"alt":"([^"]+)"/g, (a, v) => `"alt":"${look(v).replace(/"/g, '\\"')}"`);
    else if (!tok.startsWith('<style') && !tok.startsWith('<!--')) tok = tok.replace(/(\s)([a-z-]+)="([^"]*)"/g, (a, sp, k, v) => (ATTRS.has(k) ? `${sp}${k}="${look(v)}"` : a));
    out += tok;
    pos = m.index + m[0].length;
  }
  return out + look(html.slice(pos));
}
