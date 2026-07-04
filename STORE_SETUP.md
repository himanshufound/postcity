# Poster Store — Setup & Operations Guide

This fork of **postcity** adds a full "design → pay → print → ship" storefront
on top of the map-poster generator. A customer designs a poster, picks a size
and frame, pays with **Razorpay**, and **Gelato** prints and ships it. No
inventory.

> Payments run on Razorpay, not Stripe — Stripe has been invite-only for new
> India-based businesses since mid-2024, and Razorpay received an RBI PA-CB
> licence in Dec 2025 specifically enabling cross-border card acceptance for
> Indian merchants.

```
Browser (postcity + Order-print UI + shipping form)
   │  render poster → PNG blob
   ▼
POST /api/upload ──────────────► Supabase Storage (public URL)
   │
POST /api/create-order
   ├─ writes order row (status 'pending_payment', WITH shipping address)
   └─ opens a Razorpay Order ─────► Razorpay Checkout widget (in-page)
                                          │  payment
                                          ▼
                          POST /api/webhooks/razorpay  (verifies HMAC signature)
                                ├─ flip order → 'paid', read shipping from the row
                                ├─ POST Gelato Order API v4 (print + ship)
                                └─ Resend confirmation email
                                          │  status updates
                                          ▼
                          POST /api/webhooks/gelato ─► update order → "shipped" email
```

Razorpay's payment webhook carries no shipping address, so — unlike a typical
Stripe Checkout flow — the order row (with the address) is written **before**
payment, and the webhook's only job is to flip its status and fulfil.

The backend is a small, portable **Hono** app in `server/`. It runs locally
with Node and deploys to Vercel / Cloudflare Workers / Bun unchanged.

---

## What you need (accounts + keys)

| Service | Why | Free to start |
|---|---|---|
| **Gelato** | Prints & ships the poster | Yes — get an API key in the dashboard |
| **Razorpay** | Payment + (India) legal cross-border acceptance | Yes — use **test mode** |
| **Supabase** | Postgres (orders) + Storage (print files) | Yes |
| **Resend** | Confirmation + shipping emails | Yes — optional; skipped if unset |

Copy `.env.example` → `.env` and fill in the server keys (all the non-`VITE_`
ones). See `supabase/README.md` for the DB + bucket steps.

### Razorpay account notes

- Sign up at [razorpay.com](https://razorpay.com) — Indian business entity or
  individual (proprietorship is fine to start with test mode).
- **International/export payments require activating "International
  Payments"** on your account after KYC (Dashboard → Account & Settings). Until
  that's approved, you can build and test everything in test mode, but live
  non-INR charges will fail.
- Checkout charges the customer in `USD` (see `CURRENCY` in `catalog.ts`) and
  Razorpay settles to you in INR at the day's rate — no code changes needed;
  this is just how the money arrives in your bank account. If you'd rather
  hold USD, ask Razorpay about EEFC settlement.
- Test keys: Dashboard → Account & Settings → API Keys → **Generate Test Key**.
- Webhook: Dashboard → Account & Settings → **Webhooks** → add
  `https://<your-domain>/api/webhooks/razorpay` (or the `ngrok`/CLI-forwarded
  URL locally), subscribe to **`payment.captured`**, copy the signing secret
  into `RAZORPAY_WEBHOOK_SECRET`.

---

## First-time setup

```bash
npm install
cp .env.example .env          # then fill in the keys

# Supabase: run supabase/migrations/0001_orders.sql and create a public
# Storage bucket named "posters" (see supabase/README.md).
```

### Connect real Gelato products (required before selling)

Open `src/features/store/domain/catalog.ts`. One real product is already
wired in — a **13×18cm photo print** (`flat_130x180-mm-5r_...`), added so you
can run one genuine end-to-end order today. It's a small photo print, **not**
a poster; replace/expand it with real poster-size `gelatoProductUid`s from
your Gelato dashboard (Catalogue → exact size / paper / framing combo) once
you've decided on your actual size lineup. Checkout is blocked for any variant
still using a `REPLACE_ME`-prefixed placeholder UID — intentional, so you can
never sell something that can't be fulfilled.

Set prices in the same file (`priceCents`). Rule of thumb:
`Gelato base cost + your margin + expected shipping`.

---

## Run it locally

```bash
npm run dev      # starts the web app (5173) AND the API (8787) together
```

- Web: http://localhost:5173
- API health: http://localhost:8787/api/health

Vite proxies `/api/*` to the Hono server, so the frontend just calls `/api/...`.

### Test the Razorpay webhook locally

Razorpay can't reach `localhost`, so expose it with a tunnel (`ngrok http
8787` or similar), then register `https://<tunnel>/api/webhooks/razorpay` as a
**test-mode** webhook in the Razorpay dashboard for the `payment.captured`
event, and put the signing secret it gives you into `RAZORPAY_WEBHOOK_SECRET`.

Use Razorpay's test card `4111 1111 1111 1111`, any future expiry, any CVC, any
OTP (test mode accepts `1234` or similar dummy OTPs — the checkout widget
tells you which).

Set `GELATO_ORDER_TYPE=draft` while testing — orders appear in Gelato as
drafts you can inspect (and won't actually print) until you flip it to `order`.

### End-to-end smoke test

1. Design a poster → click **Order print**.
2. Pick a size (watch the live DPI badge), frame, and fill in the shipping form.
3. **Pay & order** → complete the Razorpay test-mode payment.
4. Confirm: the webhook fires, the Supabase `orders` row moves to `submitted`,
   a draft order appears in Gelato, and (if Resend is set) a confirmation
   email sends.

---

## The print-quality (DPI) gate

postcity exports at 300 DPI but **clamps** the pixel budget
(`MAX_SIDE = 4096`, `MAX_PIXELS = 8.5M`, max design size 45 cm — see
`src/features/poster/infrastructure/renderer/constants.ts` and
`src/core/config.ts`). So the *effective* print DPI drops as the physical size
grows.

- The size picker shows the predicted DPI per size **before** checkout
  (`predictDpiForSize`).
- Checkout is **hard-blocked** below `MIN_ACCEPTABLE_DPI` (150) for the chosen
  size (`assessDpi` in `catalog.ts`).
- Selecting a size **locks postcity's canvas to that print's aspect ratio**, so
  the live preview is WYSIWYG with what gets printed.

The starter catalog only lists sizes that clear the gate at the current clamp
(13×18, 20×30, 30×40, 30×45 cm). **To sell larger sizes** (e.g. 50×70 cm) at
good DPI, raise `MAX_SIDE`/`MAX_PIXELS` in the renderer constants and test
exports on real devices — WebGL canvas limits vary by GPU, so larger buffers
can fail on some phones.

---

## Failure handling (current behaviour)

If payment succeeds but the Gelato call fails, the order is **not lost**: the
row is saved as `gelato_failed` with the error, and an alert email goes to
`ALERT_EMAIL`. Fix the cause (usually a bad productUid) and re-submit manually.
A proper retry queue is a Phase-3 follow-up.

The Razorpay webhook handler is idempotent on the order id, so Razorpay's
automatic retries (on non-2xx responses) are safe — they'll just re-check the
row's status and no-op if it's already past `pending_payment`.

---

## Deploying — Vercel

The Hono app (`server/app.ts`) is deployment-agnostic and could move to
Cloudflare Workers or a plain Node host later, but we're targeting **Vercel**:
one deploy for both the static frontend and the API, generous free tier.

- `api/index.ts` exports the Hono app as Vercel's zero-config serverless
  function entry point — Vercel auto-detects anything under `api/` this way,
  no `hono/vercel` adapter needed outside of Next.js. Our routes already
  include the `/api/...` prefix in their path strings, which is exactly what
  Vercel forwards to this function for the whole `/api/*` space.
- `vercel.json` sets the build command/output directory and reproduces the
  security headers + cache rules `nginx.conf` used to provide for the
  Docker/self-hosted path (Vercel doesn't read `nginx.conf`).
- `server/index.ts` (the `@hono/node-server` entry) is **local-dev only** —
  Vercel never touches it.

### Steps

1. Push the repo to GitHub, import it in the Vercel dashboard (or `vercel
   link` via the CLI).
2. In the Vercel project's **Settings → Environment Variables**, add every
   non-`VITE_` var from `.env` (Supabase, Razorpay, Gelato, Resend) — Vercel
   injects these into `process.env` for the function directly, no `.env` file
   needed in production.
3. Switch `RAZORPAY_KEY_ID`/`RAZORPAY_KEY_SECRET` to **live** keys once
   Razorpay's international-payments activation is approved.
4. Register the **production** webhook URL
   (`https://<your-domain>/api/webhooks/razorpay`) in the Razorpay dashboard,
   and `https://<your-domain>/api/webhooks/gelato` in Gelato's webhook
   settings — put the resulting secrets into the Vercel env vars too.
5. Set `PUBLIC_APP_URL` to your production domain and flip
   `GELATO_ORDER_TYPE=order` when you're ready to print for real.
6. Deploy. `GET /api/health` on your domain is the smoke test that the
   function is wired up correctly.

---

## ⚠️ Licensing (AGPL-3.0) — read before going commercial

postcity is licensed **AGPL-3.0-only**. Because AGPL's copyleft is triggered by
*offering the software over a network*, running this modified version as a
public web service means you must **make the complete corresponding source
(including your modifications) available to your users** — typically a link in
the footer to a public repo of this code.

This is entirely compatible with running a paid poster store (you sell prints,
not the software), but you **cannot keep these modifications closed-source**
while operating the service. If that's a problem, you'd need the author's
permission / a different license. Flagging so it's a deliberate decision, not an
accident.
