"""Assemble the static Ferrada pages from shared partials, in Ukrainian, English and Russian.

    python3 build.py            -> writes ../site/*.html (UA), ../site/en/*.html, ../site/ru/*.html
    python3 build.py --demo DIR -> also writes a preview copy to DIR: <html data-demo>, noindex

Each page in pages/ starts with a header block:
    title: ...
    description: ...
    active: about          (nav key to mark as current, optional)
    scripts: catalog.js    (extra page scripts from assets/js, optional)
    ---
followed by the page's <main> content.

Ukrainian is the source text. EN and RU pages are made by swapping every Ukrainian text node and
user-facing attribute for its line in i18n/strings.tsv. A Ukrainian string with no line there
stops the build, so a new or changed text can't ship half-translated. JS strings live in
../site/assets/js/i18n.js.
"""
import pathlib, re, shutil, sys

ROOT = pathlib.Path(__file__).resolve().parent
SITE = ROOT.parent / 'site'
PARTS = ROOT / 'partials'
LANGS = ('uk', 'en', 'ru')
LABEL = {'uk': 'UA', 'en': 'EN', 'ru': 'RU'}
ATTRS = {'alt', 'title', 'aria-roledescription', 'placeholder', 'aria-label', 'content', 'data-default', 'value', 'label'}
CYR = re.compile('[А-Яа-яІіЇїЄєҐґ]')

def load_strings():
    table = {'en': {}, 'ru': {}}
    for line in (ROOT / 'i18n' / 'strings.tsv').read_text(encoding='utf-8').splitlines():
        if not line or line.startswith('#'):
            continue
        uk, en, ru = line.split('\t')
        table['en'][uk], table['ru'][uk] = en, ru
    return table

def part(name):
    return (PARTS / f'{name}.html').read_text(encoding='utf-8')

def translate(html, words, missing):
    def phrase(key):
        # Whole string first; else a compound like "Title. Sub · Place, Country" part by part.
        if not CYR.search(key) or key in words:
            return words.get(key, key)
        for sep in (' — ', '. ', ' · ', ', '):
            parts = key.split(sep)
            if len(parts) > 1:
                done = [phrase(x) for x in parts]
                if None not in done:
                    return sep.join(done)
        return None
    def look(s):
        key = ' '.join(s.split())
        out = phrase(key)
        if out is None:
            missing.add(key)
            return s
        if out == key:
            return s
        lead, trail = s[:len(s) - len(s.lstrip())], s[len(s.rstrip()):]
        return lead + out + trail
    def attr(m):
        return f'{m.group(1)}{m.group(2)}="{look(m.group(3))}"' if m.group(2) in ATTRS else m.group(0)
    out, pos = [], 0
    for m in re.finditer(r'<(script|style)\b[^>]*>.*?</\1>|<!--.*?-->|<[^>]+>', html, re.S):
        out.append(look(html[pos:m.start()]))
        tok = m.group(0)
        if tok.startswith('<script'):
            tok = re.sub(r'"alt":"([^"]+)"', lambda a: '"alt":"%s"' % look(a.group(1)).replace('"', '\\"'), tok)
        elif not tok.startswith(('<style', '<!--')):
            tok = re.sub(r'(\s)([a-z-]+)="([^"]*)"', attr, tok)
        out.append(tok)
        pos = m.end()
    out.append(look(html[pos:]))
    return ''.join(out)

def render(src, demo=False, lang='uk', strings=None, missing=None):
    text = src.read_text(encoding='utf-8')
    head, body = text.split('\n---\n', 1)
    meta = dict(line.split(': ', 1) for line in head.strip().splitlines())
    header = part('header')
    active = meta.get('active')
    if active:
        header = header.replace(f'data-nav="{active}"', f'data-nav="{active}" aria-current="page"')
    # Language menu: links to this same page in each language.
    up = '' if lang == 'uk' else '../'
    for l in LANGS:
        header = (header.replace(f'{{{{href_{l}}}}}', up + ('' if l == 'uk' else f'{l}/') + src.name)
                        .replace(f'{{{{cur_{l}}}}}', ' aria-current="true"' if l == lang else ''))
    html = (part('head')
            .replace('{{title}}', meta['title'])
            .replace('{{description}}', meta['description'])
            .replace('{{robots}}', '<meta name="robots" content="noindex, nofollow">\n' if demo else '')
            .replace('<html lang="uk">', '<html lang="uk" data-demo>' if demo else '<html lang="uk">'))
    extra = ''.join(f'<script src="assets/js/{n.strip()}" defer></script>\n' for n in meta.get('scripts', '').split(',') if n.strip())
    scripts = part('scripts').replace('</body>', extra + '</body>', 1)
    page = (html + header + body.strip() + '\n\n' + part('footer') + part('contact-dialog') + part('float') + scripts)
    page = page.replace('{{lang_label}}', LABEL[lang])
    if lang != 'uk':
        page = translate(page, strings[lang], missing)
        page = page.replace('<html lang="uk"', f'<html lang="{lang}"', 1)
        page = re.sub(r'(["\s(,])assets/', r'\1../assets/', page)
    return page

def write_all(out, demo, pages, strings):
    missing = {'en': set(), 'ru': set()}
    for lang in LANGS:
        folder = out if lang == 'uk' else out / lang
        folder.mkdir(exist_ok=True)
        for p in pages:
            (folder / p.name).write_text(render(p, demo, lang, strings, missing.get(lang)), encoding='utf-8')
    gaps = {l: sorted(m) for l, m in missing.items() if m}
    if gaps:
        for l, m in gaps.items():
            print(f'untranslated ({l}):', *m, sep='\n  ')
        sys.exit('add these lines to i18n/strings.tsv')

def main():
    pages = sorted((ROOT / 'pages').glob('*.html'))
    strings = load_strings()
    write_all(SITE, False, pages, strings)
    if '--demo' in sys.argv:
        out = pathlib.Path(sys.argv[sys.argv.index('--demo') + 1])
        if out.exists():
            shutil.rmtree(out)
        shutil.copytree(SITE, out)
        write_all(out, True, pages, strings)
    print('built', [p.name for p in pages], 'in', ', '.join(LANGS))

if __name__ == '__main__':
    main()
