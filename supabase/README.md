# Supabase setup

Two things the poster store needs from Supabase: the `orders` table and a
public **Storage bucket** for the print files.

## 1. Database

Run the migration in `migrations/0001_orders.sql`:

- **Dashboard:** SQL Editor → paste the file → Run.
- **CLI:** `supabase link --project-ref <ref>` then `supabase db push`.

## 2. Storage bucket

Create a bucket named **`posters`** (or set `SUPABASE_STORAGE_BUCKET`):

- Dashboard → Storage → New bucket → name `posters` → **Public bucket: ON**.

It must be public-read so Gelato can fetch the print file by URL. Writes are
performed only by the server using the service-role key, so leave write access
locked down (no anon insert policy needed).

## Keys

From Project Settings → API, copy into your `.env`:

- `SUPABASE_URL` = Project URL
- `SUPABASE_SERVICE_ROLE_KEY` = **service_role** secret (server-only — never
  expose to the browser)
