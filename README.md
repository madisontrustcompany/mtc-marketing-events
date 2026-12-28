# Madison Trust Events

A Next.js (App Router) app for Madison Trust networking events: public event
pages, registration, Stripe payments, QR tickets, and a PIN-gated check-in
scanner with offline support. Data lives in MySQL behind a small PHP API
hosted on Cloudways.

## Architecture

```
┌─────────────────────┐     ┌──────────────────────────┐     ┌──────────────┐
│  Next.js (Vercel)   │ ──▶ │  PHP API (Cloudways)     │ ──▶ │    MySQL     │
│  app/  lib/         │     │  cloudways-php/*.php     │     │  (schema.sql)│
└─────────────────────┘     └──────────────────────────┘     └──────────────┘
        │
        ├──▶ Stripe Checkout + webhook (/api/stripe/webhook)
        ├──▶ ActiveCampaign (confirmation + QR ticket email)
        └──▶ Barney CRM (lead ingest)
```

- **Next.js** renders public pages, handles registration/checkout, verifies
  ticket tokens, and proxies admin + check-in actions to the PHP API using a
  shared `X-Ingest-Key`.
- **PHP API** (`cloudways-php/`) wraps the MySQL tables. `events.php` and
  `registrations.php` are JSON-RPC style (`?action=`), `ticket.php` returns
  ticket page data.
- **QR tokens** are HMAC-signed (`TICKET_HMAC_SECRET`) so a QR can't be forged.

## Local development

```bash
cp .env.example .env.local
# fill in the values (see below)
npm install
npm run dev
```

Open http://localhost:3000.

## Environment variables

See `.env.example`. Summary:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Public site URL (QR links, Stripe redirects) |
| `CLOUDWAYS_API_BASE` | Base URL of the PHP API (folder with `events.php`) |
| `CLOUDWAYS_API_KEY` | Shared secret sent as `X-Ingest-Key` |
| `STRIPE_SECRET_KEY` | Stripe secret key |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret |
| `TICKET_HMAC_SECRET` | Long random string; signs QR tokens (rotating invalidates QRs) |
| `ADMIN_PASSWORD` | Password for `/admin` |
| `ADMIN_SESSION_SECRET` | Signs admin + check-in cookies |
| `ACTIVECAMPAIGN_API_URL` / `ACTIVECAMPAIGN_API_KEY` | Optional email integration |
| `AC_FIELD_EVENT_NAME`, `AC_FIELD_EVENT_DATE`, `AC_FIELD_EVENT_LOCATION`, `AC_FIELD_TICKET_URL`, `AC_FIELD_QR_IMAGE_URL` | ActiveCampaign custom field IDs |
| `BARNEY_WEBHOOK_URL` / `BARNEY_INGEST_KEY` | Optional CRM lead ingest |

## Cloudways PHP setup

1. Upload the `cloudways-php/` folder to a Cloudways PHP application.
2. Import `cloudways-php/schema.sql` into MySQL (phpMyAdmin or CLI).
3. Copy `_config.example.php` → `_config.php` and fill in the DB credentials
   and `INGEST_KEY` (must equal `CLOUDWAYS_API_KEY` in Vercel).
4. Point `CLOUDWAYS_API_BASE` at the folder URL, e.g.
   `https://phpstack-xxxx.cloudwaysapps.com/api`.

## Routes

### Public
- `/` — event listing
- `/events/[slug]` — event detail + registration form
- `/t/[token]` — ticket with QR code
- `/api/register` — create registration (returns Stripe Checkout URL for paid events, else redirects to ticket)
- `/api/qr/[token]` — SVG QR image (used in the AC email)
- `/api/stripe/webhook` — Stripe → mark paid / failed + AC sync

### Check-in (PIN-gated per event)
- `/checkin/[slug]` — camera QR scanner + manual search check-in, offline queue
- `POST /api/checkin/auth` — validate the event PIN, set session cookie
- `POST /api/checkin` — check in by ticket token or registration id
- `GET /api/checkin/search` — search registrants by name/email

### Admin (password-gated)
- `/admin` — login + event manager
- `/admin/events/[id]` — registrants, stats, CSV export
- `/api/admin/login`, `/api/admin/logout`
- `/api/admin/events` (GET/POST), `/api/admin/events/[id]` (PATCH/DELETE)
- `/api/admin/registrations?event_id=` — registrants + stats
- `/api/admin/registrations/export?event_id=` — CSV download

## Stripe webhook

In the Stripe Dashboard → Developers → Webhooks, add:
`https://<your-domain>/api/stripe/webhook`

Events to send:
- `checkout.session.completed`
- `checkout.session.expired`

Set the signing secret as `STRIPE_WEBHOOK_SECRET`.

## ActiveCampaign

The AC automation (created in your AC account) sends the confirmation + QR
ticket email. On registration we:
1. upsert the contact (name/email/phone)
2. set event + ticket custom fields (ids in `AC_FIELD_*` env vars)
3. apply the tag `event-<slug>` to trigger the automation

Create matching custom fields in ActiveCampaign (Contacts → Manage Fields) and
paste their IDs into the env vars. If AC isn't configured, registrations still
work — just no email.

## Check-in notes

- The shared PIN is stored on the event row (`checkin_pin`), never exposed to
  public pages.
- Scans are idempotent; re-scanning shows "already checked in".
- Offline scans are queued in `localStorage` and synced when back online; manual
  check-in has the same fallback.

## Deploying

- **Vercel**: set all env vars, connect the repo, deploy. Set `NEXT_PUBLIC_SITE_URL`
  to the production domain.
- **Pages**: `/`, `/events/[slug]`, `/t/[token]`, `/checkin/[slug]`, `/admin` and
  all API routes are dynamic (`force-dynamic` / route handlers).
