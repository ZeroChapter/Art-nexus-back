# Art Nexus API

Express + MongoDB backend for the [Art Nexus](https://art-nexus.ru) clothing store.

## Stack

- Node.js, Express 5, TypeScript
- MongoDB (Mongoose)
- Sharp (image variants), in-memory cache

## Quick start

```bash
cp .env.example .env
# Fill ADMIN_API_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID

npm install
npm run dev
```

Server runs on `http://localhost:5000`.

## Environment

| Variable | Required | Description |
|----------|----------|-------------|
| `MONGODB_URI` | No | Default: `mongodb://127.0.0.1:27017/art-nexus` |
| `ADMIN_API_KEY` | **Yes (prod)** | Bearer token for mutating routes |
| `TELEGRAM_BOT_TOKEN` | For orders | Telegram bot for new orders |
| `TELEGRAM_CHAT_ID` | For orders | Chat to receive orders |
| `PORT` | No | Default `5000` |
| `CACHE_TTL_MS` | No | Product cache TTL (default 1h) |
| `UPLOAD_DIR` | No | Image storage path |
| `API_PUBLIC_URL` | No | Public URL prefix for uploads |

Generate a key: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

## API

### Public (no auth)

- `GET /api/goods`, `/api/goods/list`, `/api/goods/:id` — catalog
- `GET /api/carousel` — homepage carousel
- `POST /api/orders` — send order to Telegram
- `GET /api/health` — healthcheck

### Admin (requires `Authorization: Bearer <ADMIN_API_KEY>`)

- `POST /api/goods`, `PATCH /api/goods/:id`, `DELETE /api/goods/:id`
- `PATCH /api/goods/reorder`
- `PATCH /api/carousel`
- `POST /api/uploads`

If `ADMIN_API_KEY` is not set, mutating routes return `503`.

## Security

- Secrets only via environment variables — never commit `.env`
- Do not commit database dumps (`*.archive`)
- Admin panel (`ArtNexusAdmin`) sends the API key; keep the same key in both `.env` files

## Scripts

```bash
npm run dev      # development with watch
npm run build    # compile to dist/
npm run start    # run compiled server
```
