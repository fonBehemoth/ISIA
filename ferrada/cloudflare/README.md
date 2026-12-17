# Ferrada Group на Cloudflare

Устройство как в WHISKY ACADEMY: один Worker отдаёт статический сайт из `../site`, каталог и страницы объектов берёт из базы D1, фото из админки хранит в R2. Админка `/admin` закрыта Cloudflare Access.

| Что | Где |
|---|---|
| Страницы сайта | `../site` (собираются `../build/build.py`) |
| Worker | `worker.mjs` (маршруты, заголовки защиты, формы, API админки) |
| Вход в админку | `auth.mjs` (проверка подписи Cloudflare Access + список `ADMIN_EMAILS`) |
| Страница объекта и карточки | `render.mjs` |
| Проверка данных | `validation.mjs` |
| Таблицы | `migrations/0001_init.sql` |
| Демо-объекты | `seed.mjs` (13 объектов из макета, загружаются при пустой базе) |
| Админка | `admin/` |
| Тесты | `test/` (`npm test`) |

## Защита (что взято из KAYO)

- Админка: Cloudflare Access (вход по почте, одноразовый код или Google) и повторная проверка подписи токена в Worker. Доступ только адресам из `ADMIN_EMAILS`.
- Заголовки на всех ответах: CSP без inline-скриптов (единственный inline-скрипт разрешён по хешу), HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, COOP.
- Формы: проверка Origin, honeypot, Cloudflare Turnstile, лимит 10 заявок в сутки с одного посетителя (IP хранится только как хеш с солью), проверка всех полей на сервере.
- Админка: защита от одновременной правки (версия записи), загрузка только JPEG/PNG/WebP с проверкой содержимого, журнал действий.

Отличие от KAYO: нет своего логина и пароля, нет MFA в приложении. Вход и второй фактор отдаёт Cloudflare Access. Поэтому в Access нужно включить вход только по разрешённым адресам.

## Первый запуск (один раз, на ПК)

Нужен Node 20+ и доступ к Cloudflare-аккаунту, где лежит домен.

```bash
cd cloudflare
npm install
npx wrangler login                      # откроется браузер, вход в аккаунт Cloudflare
npx wrangler d1 create ferrada          # скопировать database_id из ответа
npx wrangler r2 bucket create ferrada-media
cp wrangler.example.jsonc wrangler.jsonc   # вписать домен, database_id, ACCESS_*, ADMIN_EMAILS, TURNSTILE_SITE_KEY
npm run db:migrate
```

Секреты (их нет в файлах):

```bash
npx wrangler secret put TURNSTILE_SECRET     # Cloudflare → Turnstile → виджет для домена
npx wrangler secret put TELEGRAM_BOT_TOKEN   # от @BotFather
npx wrangler secret put TELEGRAM_CHAT_ID     # чат или группа, куда слать заявки
npx wrangler secret put IP_SALT              # любая длинная случайная строка
npx wrangler secret put DEEPL_API_KEY        # deepl.com → API Keys (Free-ключ оканчивается на :fx)
```

Переводы объектов: в редакторе объекта блок «Переклади». Кнопка DeepL переводит только тексты (цены, площади и
прочие числа общие для всех языков). Машинный перевод сохраняется черновиком: на `/en/object/<slug>` и
`/ru/object/<slug>` язык появляется только после статуса «Опубліковано»; до этого адрес ведёт на украинскую страницу.
Тексты интерфейса сайта (меню, кнопки) берутся из `build/i18n/strings.tsv` и при выкладке собираются в
`i18n-strings.mjs` (`build.mjs` делает это сам).

Cloudflare Access (Zero Trust → Access → Applications → Self-hosted):

- домен сайта, пути `/admin*` и `/api/admin/*`;
- политика Allow, Include → Emails: те же адреса, что в `ADMIN_EMAILS`;
- значение Application Audience (AUD) вписать в `ACCESS_AUD`, команду `xxx.cloudflareaccess.com` вписать в `ACCESS_TEAM_DOMAIN`.

Рекомендуется правило WAF → Rate limiting на `/api/*` (например, 20 запросов в минуту с IP).

## Выкладка

```bash
python3 ../build/build.py   # если менялись страницы
npm run deploy
```

## Локально

```bash
cp wrangler.example.jsonc wrangler.jsonc   # можно с фиктивным database_id
echo DEV_ADMIN_EMAIL=you@localhost > .dev.vars   # вход в /admin без Access, только на localhost
npm run db:migrate:local
npm run dev                                # http://127.0.0.1:8787
```

`DEV_ADMIN_EMAIL` действует только для адресов localhost/127.0.0.1 и только из `.dev.vars`, который не загружается на Cloudflare.

## Что пока не из базы

Главная (слайдер объектов, новости), «Про компанію», «Продаж бізнесу» и тексты страниц остаются статикой в `../build/pages`. Новости и тексты страниц в админку можно добавить следующим шагом.
