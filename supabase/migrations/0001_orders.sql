-- Poster store — orders table
-- Run in the Supabase SQL editor, or via `supabase db push` with the CLI.

create extension if not exists "pgcrypto";

create table if not exists public.orders (
  id                    uuid primary key default gen_random_uuid(),
  -- Row is created BEFORE payment (status 'pending_payment'), carrying the
  -- shipping address, so the Razorpay webhook — which has no address info —
  -- can fulfil purely by flipping status and reading what's already here.
  razorpay_order_id     text unique,
  razorpay_payment_id   text,
  gelato_order_id       text,
  status                text not null default 'pending_payment',
  -- 'pending_payment' → 'paid' → 'submitted' → (Gelato statuses)
  --   | 'order_create_failed' | 'gelato_failed'
  size_id               text not null,
  frame                 text not null,
  product_uid           text not null,
  image_url             text not null,
  amount_total          integer not null,
  currency              text not null,
  customer_email        text not null,
  customer_phone        text,
  shipping_address      jsonb not null,
  poster                jsonb,
  tracking_url          text,
  error                 text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index if not exists orders_status_idx on public.orders (status);
create index if not exists orders_created_at_idx on public.orders (created_at desc);
create index if not exists orders_razorpay_order_idx on public.orders (razorpay_order_id);

-- keep updated_at fresh
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

-- RLS on, no public policies: only the service-role key (server) may read/write.
alter table public.orders enable row level security;
