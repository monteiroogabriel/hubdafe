begin;
-- Test billing is isolated from live entitlements. Only the server can write payments.
create table public.plan_pix_orders (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 environment text not null check (environment in ('test','production')),
 amount numeric(10,2) not null check (amount > 0),
 order_id text unique,
 status text not null default 'creating',
 qr_code text,
 qr_image text,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default (now() + interval '24 hours'),
 updated_at timestamptz not null default now()
);
create unique index plan_pix_pending on public.plan_pix_orders(user_id,environment)
 where status in ('creating','action_required','processing');
alter table public.plan_pix_orders enable row level security;
revoke all on public.plan_pix_orders from anon, authenticated;
grant select on public.plan_pix_orders to authenticated;
grant all on public.plan_pix_orders to service_role;
create policy own_pix_orders on public.plan_pix_orders for select to authenticated using (user_id = auth.uid());

commit;
