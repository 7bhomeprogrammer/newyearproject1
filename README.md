# Ёлка-класс

Новогодняя Telegram-игра с Mini App, рейтингом и магазином. Участнику даётся 72 часа после регистрации.

В админской панели бота организатор может выбрать участника и выдать ему компенсационные баллы с причиной; операция сохраняется в базе данных.

## Локальный запуск

Требуется Node.js 22.13 или новее.

1. Создайте `.env` из `.env.example` и укажите новый `BOT_TOKEN`, свой числовой `ADMIN_ID`, `WEBHOOK_SECRET` и `CRON_SECRET`. Для двух последних сгенерируйте разные значения командой `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
2. Установите пакеты и запустите приложение:

   ```sh
   npm ci
   npm start
   ```

Без `DATABASE_URL` используется локальная SQLite-база `data/class-tree.sqlite`. Для локального Telegram webhook нужен публичный HTTPS-адрес; впишите его в `PUBLIC_BASE_URL` и `WEB_APP_URL`.

## GitHub и Vercel

1. Создайте Neon Postgres project и возьмите **pooled** connection string. Добавьте в Vercel Environment Variables: `DATABASE_URL`, `BOT_TOKEN`, `ADMIN_ID`, `WEBHOOK_SECRET`, `CRON_SECRET`, `PUBLIC_BASE_URL` и `WEB_APP_URL`.
2. В Vercel импортируйте GitHub-репозиторий. Оставьте корень проекта без дополнительных build-команд: Vercel автоматически обнаружит Express-приложение. Выберите Node.js 22 или новее.
3. Если нужно сохранить участников из локальной SQLite-базы, задайте `DATABASE_URL` в локальном `.env` и выполните `npm run migrate:sqlite`. Команда добавляет отсутствующие записи в Neon и не удаляет исходный SQLite-файл.
4. После первого production deploy укажите конечный `https://...vercel.app` URL в `PUBLIC_BASE_URL` и `WEB_APP_URL`. Затем примените эти env vars к Vercel Production и Preview deployments и передеплойте.
5. С теми же значениями в локальном `.env` запустите `npm run configure:telegram`; команда обновит имя бота и Telegram webhook. Разрешите домен в `@BotFather` через `/setdomain`.

Neon-схема создаётся автоматически при старте. В Vercel без `DATABASE_URL` приложение завершит запуск с явной ошибкой вместо использования непостоянного локального файла.

### GitHub

Перед отправкой проверьте, что `.env`, `data/.env`, `data/*.sqlite`, `data/*.sqlite-*`, `data/store.json` и `.vercel/` не добавлены в коммит. Не публикуйте токены или URL базы с паролем.

Если старый Telegram bot token попадал в публичный файл или репозиторий, отзовите его через `@BotFather`, выпустите новый и обновите Vercel env vars.

## Проверки и важное

- Запустите `npm test` перед push.
- В Vercel периодические напоминания вызываются защищённым `GET /api/cron/deadlines` с заголовком `Authorization: Bearer <CRON_SECRET>`. Настройте внешний scheduler на интервал 5 минут; Vercel Cron чаще раза в день доступен на тарифах Pro/Enterprise.
- Имя и фамилия доступны организатору; в публичном рейтинге используется только username.
