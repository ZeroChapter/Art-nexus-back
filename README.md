# Art Nexus API

Express + MongoDB backend for the [Art Nexus](https://art-nexus.ru) clothing store.

## Stack

- Node.js, Express 5, TypeScript
- MongoDB (Mongoose)
- Sharp (image variants), in-memory cache

## Quick start

```bash
cp .env.example .env
# Fill ADMIN_API_KEY, Telegram and SMTP settings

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
| `TELEGRAM_GATEWAY_URL` | No | Protected Cloudflare Worker URL when direct Telegram is blocked |
| `TELEGRAM_GATEWAY_SECRET` | With gateway | Shared secret sent as a Bearer token |
| `SMTP_USER` | For orders | SMTP login (Gmail address) |
| `SMTP_PASS` | For orders | Gmail App Password |
| `SMTP_HOST` / `SMTP_PORT` | No | Default: `smtp.gmail.com:465` |
| `ORDER_EMAIL_TO` | No | Order recipient (default `art.nexus.russia@gmail.com`) |
| `ORDER_RETRY_INTERVAL_MS` | No | Retry incomplete deliveries (default `60000`) |
| `TELEGRAM_TIMEOUT_MS` | No | Telegram HTTP timeout (default `20000`) |
| `PORT` | No | Default `5000` |
| `CACHE_TTL_MS` | No | Product cache TTL (default 1h) |
| `UPLOAD_DIR` | No | Image storage path. In Docker set `/app/uploads` and mount `./uploads:/app/uploads` so files survive rebuilds |
| `API_PUBLIC_URL` | No | Public URL prefix for uploads. Production: `https://art-nexus.ru/uploads` |

Generate a key: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

## API

### Public (no auth)

- `GET /api/goods`, `/api/goods/list`, `/api/goods/:id` — catalog
- `GET /api/carousel` — homepage carousel
- `POST /api/orders` — send order to Telegram (queues in MongoDB if Telegram is unreachable, retries until sent, then deletes)
- `GET /api/health` — healthcheck

### Admin (requires `Authorization: Bearer <ADMIN_API_KEY>`)

- `POST /api/goods`, `PATCH /api/goods/:id`, `DELETE /api/goods/:id`
- `PATCH /api/goods/reorder`
- `PATCH /api/carousel`
- `POST /api/uploads` — store a catalog image (`multipart` field `file`). Returns `{ id, thumb, card, full }`
- `DELETE /api/uploads/:id` — delete that upload folder. `:id` is the uuid, or a URL containing `/uploads/<uuid>/`

Save `full` in the product `image` array. External `https://` URLs stay in the same field.

Files are written under `UPLOAD_DIR` (default `./uploads`, gitignored). On the server, mount that directory into the backend container and proxy `/uploads/` to it. Without the volume, a rebuild deletes the files.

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

## Telegram gateway

When the backend host cannot reach `api.telegram.org`, deploy
`cloudflare/telegram-gateway.js` as a Cloudflare Worker. Add
`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, and `GATEWAY_SECRET` as encrypted
Worker secrets. Set the Worker URL and the same shared secret in the backend as
`TELEGRAM_GATEWAY_URL` and `TELEGRAM_GATEWAY_SECRET`.
