// build/i18n/strings.tsv → i18n-strings.mjs (run by build.mjs; the generated file is committed so tests run without it).
import fs from 'node:fs';
const src = new URL('../build/i18n/strings.tsv', import.meta.url);
const out = { en: {}, ru: {} };
for (const line of fs.readFileSync(src, 'utf8').split('\n')) {
  if (!line || line.startsWith('#')) continue;
  const [uk, en, ru] = line.split('\t');
  out.en[uk] = en; out.ru[uk] = ru;
}
fs.writeFileSync(new URL('./i18n-strings.mjs', import.meta.url),
  '// Generated from build/i18n/strings.tsv by gen-strings.mjs. Do not edit.\nexport default ' + JSON.stringify(out) + ';\n');
console.log('i18n-strings.mjs:', Object.keys(out.en).length, 'strings');
