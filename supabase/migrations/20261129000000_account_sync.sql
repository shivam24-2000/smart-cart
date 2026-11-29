-- SmartCart account sync: saved addresses, price alerts and order history per user.
-- Run once in the Supabase dashboard (SQL Editor → New query → paste → Run),
-- or with the Supabase CLI: `supabase db push`.
--
-- Every table is protected by Row Level Security: a signed-in user can only read
-- and change their own rows. Rows are deleted automatically if the account is deleted.

-- ─── Saved addresses ────────────────────────────────────────────────────────
create table if not exists public.addresses (
  user_id      uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id           text        not null,                       -- client-generated, e.g. "addr-1732871234567"
  label        text        not null check (label in ('Home', 'Work', 'Other')),
  address_line text        not null check (char_length(address_line) between 1 and 300),
  pincode      text        not null check (pincode ~ '^[0-9]{6}$'),
  city         text        not null check (char_length(city) between 1 and 120),
  updated_at   timestamptz not null default now(),
  primary key (user_id, id)
);

-- ─── Price alerts (one per product) ─────────────────────────────────────────
create table if not exists public.price_alerts (
  user_id      uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  product_id   text        not null,
  product_name text        not null check (char_length(product_name) between 1 and 200),
  target_price integer     not null check (target_price > 0),
  is_active    boolean     not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (user_id, product_id)
);

-- ─── Order history (append-only from the app) ──────────────────────────────
create table if not exists public.orders (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,                         -- e.g. "ORD-M3X9K2-BL"
  store_id   text        not null check (store_id in ('blinkit', 'zepto', 'swiggy', 'bigbasket')),
  total      integer     not null check (total >= 0),
  saved      integer     not null default 0 check (saved >= 0),
  items      jsonb       not null default '[]'::jsonb,     -- [{ productId, name, quantity, price }]
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists orders_user_created_idx on public.orders (user_id, created_at desc);

-- ─── Row Level Security: owners only ────────────────────────────────────────
alter table public.addresses    enable row level security;
alter table public.price_alerts enable row level security;
alter table public.orders       enable row level security;

drop policy if exists "Users manage their own addresses" on public.addresses;
create policy "Users manage their own addresses" on public.addresses
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage their own price alerts" on public.price_alerts;
create policy "Users manage their own price alerts" on public.price_alerts
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Orders can be read and added, but not edited or deleted from the app
drop policy if exists "Users read their own orders" on public.orders;
create policy "Users read their own orders" on public.orders
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users add their own orders" on public.orders;
create policy "Users add their own orders" on public.orders
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- Upserts of an existing order (retries after a network drop) need update on own rows
drop policy if exists "Users re-save their own orders" on public.orders;
create policy "Users re-save their own orders" on public.orders
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
