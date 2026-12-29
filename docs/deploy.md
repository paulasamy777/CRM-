# Putting TripIt on a server

Two apps and one database. This repository is the CRM, the API and the trip-day app. The website is `paulasamy777/mk` and only talks to the API.

| | Address (SRS) | Needs |
| --- | --- | --- |
| CRM and API | `app-tripit.ticket-tribe.com` | PostgreSQL 16, a volume for uploads |
| Website | `tripit.ticket-tribe.com` | Nothing but the address of the API |

Both need HTTPS. Without it the sign-in cookie, the camera of the trip-day app and offline work do not run.

## 1. The CRM and the API

In Dokploy: a new Compose service from this repository, file `compose.yml`. Or on any server with Docker: put the settings in `.env` next to `compose.yml` and run `docker compose up -d --build`.

| Setting | Value |
| --- | --- |
| `POSTGRES_PASSWORD` | A new long password, letters and digits only |
| `APP_ORIGIN` | `https://app-tripit.ticket-tribe.com` |
| `WEBSITE_ORIGIN` | `https://tripit.ticket-tribe.com` |
| `REVALIDATE_SECRET` | `openssl rand -hex 32`. The website needs the same one |
| `FILE_SECRET` | `openssl rand -hex 32` |
| `FIRST_ADMIN_EMAIL`, `FIRST_ADMIN_PASSWORD` | The first person who can sign in. Remove both after the first start |

The tables are made and updated when the app starts. `GET /api/v1/trips` answers `[]` when it works.

**To try it before the keys are there**, set `DEMO_PASSWORD` and `TEST_SERVICES=true` in place of `FIRST_ADMIN_*`. That fills an empty database with made-up trips and staff (`admin@example.com`), shows a test page in place of Paymob, and prints emails, WhatsApp messages and codes in the log of the app. Never do that where real families book. Start the real one with a new, empty database.

## 2. The website

A new application from `paulasamy777/mk` with its `Dockerfile`.

| Setting | Where | Value |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | Build argument | `https://app-tripit.ticket-tribe.com/api/v1` |
| `REVALIDATE_SECRET` | Environment | The same as in the CRM |

## 3. The keys

Until these are set the app says that the service is not set up, and nothing else stops working.

- **Email**: `SMTP_URL`, `MAIL_FROM`.
- **WhatsApp Cloud API**: `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`. Reminders and trip updates also need templates that Meta approved.
- **Paymob**: `PAYMOB_SECRET_KEY`, `PAYMOB_PUBLIC_KEY`, `PAYMOB_HMAC_SECRET`, `PAYMOB_INTEGRATION_IDS`, and the rate of the contract in `CARD_FEE_PERCENT` and `CARD_FEE_FIXED` (piastres).
- **Callback** (PAY-10): the shared route of Ticket Tribe forwards every reference that does not start with `TT-`, with the raw body and the `hmac` in the address, to `POST https://app-tripit.ticket-tribe.com/api/paymob/callback`. The browser return goes to the same address with `GET`.

Then make one real payment of a small amount, check that the booking is confirmed, and refund it from the CRM.

## 4. After that

- **Backups**: the database every day (`pg_dump`), and the uploads volume. One without the other is not enough.
- **Updates**: a new release brings the database up to date by itself. Make a backup first.
- **Rate limits** count the address in the last part of `X-Forwarded-For`, so exactly one proxy may stand in front of the app. Behind Cloudflare and Traefik, let Traefik trust the addresses of Cloudflare.
- **One region**: the background work runs inside the app. Two copies can run at once, and each piece of work still happens once. They need the same uploads volume.

## A free demo on Vercel

For showing it, not for real families: the free plan of Vercel is for personal use, answers and uploads stop at 4.5 MB, and reminders go out only while someone uses the app.

1. A PostgreSQL database that both can reach, such as Neon, in Frankfurt.
2. A project for this repository with `DATABASE_URL` (and `DATABASE_URL_UNPOOLED` when that one goes through a pooler), `FILES_IN_DATABASE=true`, `TEST_SERVICES=true`, `DEMO_PASSWORD`, `FILE_SECRET`, `REVALIDATE_SECRET`, `APP_ORIGIN` and `WEBSITE_ORIGIN`.
3. A project for the website with `NEXT_PUBLIC_API_URL` and the same `REVALIDATE_SECRET`.
