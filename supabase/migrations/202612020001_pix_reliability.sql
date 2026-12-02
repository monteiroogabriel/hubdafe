begin;

-- "legacy" is reserved for orders created before the receiver was recorded.
alter table public.plan_pix_orders
  add column merchant_key text not null default 'legacy' check (merchant_key ~ '^[a-z0-9][a-z0-9_-]{0,39}$'),
  add column detached_at timestamptz,
  add column reconcile_at timestamptz not null default now();

alter table public.plan_pix_orders drop constraint pix_order_owner;
alter table public.plan_pix_orders add constraint pix_order_owner check (
  (user_id is not null and detached_at is null)
  or (user_id is null and (
    (detached_at is null and guest_email is not null and guest_token_hash is not null)
    or (detached_at is not null and guest_email is null and guest_token_hash is null and guest_client_hash is null)
  ))
);

update public.plan_pix_orders
set guest_email = null, guest_token_hash = null, guest_client_hash = null
where user_id is not null and guest_email is not null;

create index pix_reconciliation_due on public.plan_pix_orders (reconcile_at, id)
  where status in ('creating','created','action_required','processing','processed','refunded','charged_back');
create index pix_account_ledger on public.plan_pix_orders (user_id, paid_at, id)
  where environment = 'production' and paid_at is not null;
drop index public.plan_pix_pending;
create unique index plan_pix_pending on public.plan_pix_orders (user_id, environment)
  where status in ('creating','created','action_required','processing');
drop index public.guest_pix_pending;
create unique index guest_pix_pending on public.plan_pix_orders (guest_token_hash, environment)
  where user_id is null and status in ('creating','created','action_required','processing');

create function private.detach_pix_orders() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(old.id::text, 0));
  update public.plan_pix_orders
    set user_id = null, detached_at = now(), guest_email = null, guest_token_hash = null,
        guest_client_hash = null, qr_code = null, qr_image = null, valid_until = null
    where user_id = old.id;
  return old;
end;
$$;
revoke all on function private.detach_pix_orders() from public, anon, authenticated, service_role;
create trigger detach_pix_orders before delete on auth.users
  for each row execute function private.detach_pix_orders();

-- Rebuild the account's paid coverage from the surviving payments in chronological order.
-- The caller holds the same per-account lock as payment recording and checkout claiming.
create function private.rebuild_pix_entitlements(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  payment record;
  until_date timestamptz;
begin
  for payment in
    select id, paid_at, status, status_detail from public.plan_pix_orders
    where user_id = p_user and environment = 'production' and paid_at is not null
    order by paid_at, id
  loop
    if payment.status = 'processed' and payment.status_detail = 'accredited' then
      until_date := greatest(until_date, payment.paid_at) + interval '1 year';
      update public.plan_pix_orders set valid_until = until_date
        where id = payment.id and valid_until is distinct from until_date;
    else
      update public.plan_pix_orders set valid_until = null
        where id = payment.id and valid_until is not null;
    end if;
  end loop;
end;
$$;
revoke all on function private.rebuild_pix_entitlements(uuid) from public, anon, authenticated, service_role;

do $$
declare account uuid;
begin
  for account in select distinct user_id from public.plan_pix_orders
    where user_id is not null and environment = 'production' and paid_at is not null
  loop
    perform private.rebuild_pix_entitlements(account);
  end loop;
end;
$$;

drop function public.record_pix_status(uuid,text,text,timestamptz,text,text,text);
create function public.record_pix_status(
  p_id uuid, p_status text, p_detail text, p_updated timestamptz,
  p_qr text, p_image text, p_order text, p_merchant text default 'legacy'
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  o public.plan_pix_orders;
  owner_id uuid;
  is_paid boolean := p_status = 'processed' and p_detail = 'accredited';
  is_open boolean := p_status in ('created','action_required','processing');
  rebuild boolean;
begin
  select user_id into owner_id from public.plan_pix_orders where id = p_id;
  if owner_id is not null then
    perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 0));
  end if;
  select * into o from public.plan_pix_orders where id = p_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if o.user_id is distinct from owner_id then
    raise exception 'ORDER_OWNER_CHANGED' using errcode = '40001';
  end if;
  if p_merchant is distinct from o.merchant_key or p_updated is null or p_order is null
    or (o.order_id is not null and o.order_id <> p_order) then raise exception 'PIX_ORDER_MISMATCH'; end if;
  if o.status in ('processed','refunded','charged_back','canceled','expired','failed') and is_open
    then return to_jsonb(o); end if;
  if o.provider_updated_at is not null and (
    p_updated < o.provider_updated_at
    or (p_updated = o.provider_updated_at and
      (o.status in ('refunded','charged_back') or o.status_detail = 'partially_refunded') and is_paid)
  ) then
    update public.plan_pix_orders set reconcile_at = case when is_open then now() + interval '5 minutes'
      else now() + interval '1 day' end where id = p_id;
    return to_jsonb(o);
  end if;

  rebuild := o.environment = 'production' and o.user_id is not null and
    (coalesce(o.status = 'processed' and o.status_detail = 'accredited', false) <> coalesce(is_paid, false));
  if o.environment = 'production' and is_paid and o.paid_at is null then
    o.paid_at := least(p_updated, now());
  end if;

  update public.plan_pix_orders set order_id = p_order, status = p_status, status_detail = p_detail,
    provider_updated_at = p_updated, updated_at = now(), paid_at = o.paid_at,
    qr_code = case when is_open and o.detached_at is null then coalesce(p_qr, qr_code) end,
    qr_image = case when is_open and o.detached_at is null then coalesce(p_image, qr_image) end,
    valid_until = case when not is_paid then null
                       when o.user_id is null and o.detached_at is null and o.paid_at is not null
                         then o.paid_at + interval '1 year'
                       else valid_until end,
    reconcile_at = case when is_open then now() + interval '5 minutes'
                        else now() + interval '1 day' end
  where id = p_id returning * into o;

  if rebuild then
    perform private.rebuild_pix_entitlements(o.user_id);
    select * into o from public.plan_pix_orders where id = p_id;
  end if;
  return to_jsonb(o);
end;
$$;
revoke all on function public.record_pix_status(uuid,text,text,timestamptz,text,text,text,text) from public, anon, authenticated;
grant execute on function public.record_pix_status(uuid,text,text,timestamptz,text,text,text,text) to service_role;

drop function public.reserve_pix_order(uuid,text);
create function public.reserve_pix_order(p_user uuid, p_environment text, p_merchant text default 'legacy') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.plan_pix_orders;
begin
  if p_environment not in ('test','production') then raise exception 'INVALID_ENVIRONMENT'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
  if p_environment = 'production' and exists (
    select 1 from public.plan_pix_orders where user_id = p_user and environment = 'production'
    and status = 'processed' and status_detail = 'accredited' and valid_until > now() + interval '30 days'
  ) then raise exception 'PLAN_ACTIVE'; end if;
  select * into o from public.plan_pix_orders where user_id = p_user and environment = p_environment
    and status in ('creating','created','action_required','processing') limit 1;
  if found then return to_jsonb(o); end if;
  if p_environment = 'production' and not exists (select 1 from public.plan_settings where singleton and enabled)
    then raise exception 'BILLING_DISABLED'; end if;
  if (select count(*) from public.plan_pix_orders where user_id = p_user and created_at > now() - interval '5 minutes') >= 3
    then raise exception 'RATE_LIMITED'; end if;
  insert into public.plan_pix_orders(user_id, environment, amount, merchant_key)
    values (p_user, p_environment, case when p_environment = 'production' then 29.90 else 50 end, p_merchant)
    returning * into o;
  return to_jsonb(o);
end;
$$;
revoke all on function public.reserve_pix_order(uuid,text,text) from public, anon, authenticated;
grant execute on function public.reserve_pix_order(uuid,text,text) to service_role;

drop function public.reserve_guest_pix(text,text,text,text);
create function public.reserve_guest_pix(p_email text,p_token text,p_client text,p_environment text,p_merchant text default 'legacy') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.plan_pix_orders;
begin
  if p_environment is null or p_email is null or p_token is null or p_client is null
    or p_environment not in ('production','test') or length(p_token) <> 64 or length(p_client) <> 64
    or length(p_email) > 254 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    then raise exception 'INVALID_CHECKOUT'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_client,1));
  perform pg_advisory_xact_lock(hashtextextended(p_token,2));
  select * into o from public.plan_pix_orders where guest_token_hash = p_token and environment = p_environment
    and user_id is null and detached_at is null order by created_at desc limit 1;
  if found and (o.status in ('creating','created','action_required','processing')
      or (o.status = 'processed' and o.status_detail = 'accredited'
          and (o.environment = 'production' or o.expires_at > now()))) then
    if o.guest_email <> lower(p_email) then raise exception 'CHECKOUT_EMAIL_LOCKED'; end if;
    return to_jsonb(o);
  end if;
  if p_environment = 'production' and not exists (select 1 from public.plan_settings where singleton and enabled)
    then raise exception 'BILLING_DISABLED'; end if;
  if (select count(*) from public.plan_pix_orders where guest_client_hash = p_client and created_at > now() - interval '10 minutes') >= 3
    then raise exception 'RATE_LIMITED'; end if;
  insert into public.plan_pix_orders(guest_email,guest_token_hash,guest_client_hash,environment,amount,merchant_key)
    values (lower(p_email),p_token,p_client,p_environment,case when p_environment = 'production' then 29.90 else 50 end,p_merchant)
    returning * into o;
  return to_jsonb(o);
end;
$$;
revoke all on function public.reserve_guest_pix(text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.reserve_guest_pix(text,text,text,text,text) to service_role;

create or replace function public.claim_paid_plan() returns integer
language plpgsql security definer set search_path = '' as $$
declare mailbox text; claimed integer;
begin
  if not public.account_enabled() then raise exception 'ACCOUNT_DISABLED'; end if;
  select lower(email) into mailbox from auth.users where id = auth.uid() and email_confirmed_at is not null;
  if mailbox is null then raise exception 'CONFIRM_EMAIL'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  update public.plan_pix_orders set user_id = auth.uid(), guest_email = null,
    guest_token_hash = null, guest_client_hash = null, updated_at = now()
  where user_id is null and detached_at is null and guest_email = mailbox and environment = 'production'
    and status = 'processed' and status_detail = 'accredited' and paid_at is not null;
  get diagnostics claimed = row_count;
  if claimed > 0 then perform private.rebuild_pix_entitlements(auth.uid()); end if;
  return claimed;
end;
$$;

-- Lease due rows so concurrent scheduler invocations do not repeat the same work.
create function public.take_pix_reconciliation(p_environment text) returns setof public.plan_pix_orders
language sql security definer set search_path = '' as $$
  with due as (
    select id from public.plan_pix_orders
    where environment = p_environment and reconcile_at <= now() and (
      status in ('creating','created','action_required','processing') or
      (order_id is not null and status in ('processed','refunded','charged_back') and
       (valid_until > now() or paid_at > now() - interval '1 year' or (paid_at is null and created_at > now() - interval '7 days')))
    )
    order by reconcile_at, id limit 24 for update skip locked
  )
  update public.plan_pix_orders o set reconcile_at = now() + interval '10 minutes'
    from due where o.id = due.id returning o.*;
$$;
revoke all on function public.take_pix_reconciliation(text) from public, anon, authenticated;
grant execute on function public.take_pix_reconciliation(text) to service_role;

drop policy own_pix_orders on public.plan_pix_orders;
create policy own_pix_orders on public.plan_pix_orders for select to authenticated
  using (user_id = auth.uid() and public.account_enabled());

alter table public.plan_settings add column activated_at timestamptz;
create function private.set_plan_activation() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.enabled and not old.enabled then
    new.activated_at := coalesce(old.activated_at, now());
  end if;
  return new;
end;
$$;
revoke all on function private.set_plan_activation() from public, anon, authenticated, service_role;
create trigger set_plan_activation before update of enabled on public.plan_settings
  for each row execute function private.set_plan_activation();
-- An environment already enforcing payments must not restart trials on deploy.
update public.plan_settings set activated_at = '-infinity'::timestamptz where enabled;
alter table public.plan_settings alter column enabled set default true;

create function private.trial_ends_at(p_user uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select greatest(u.created_at, (select activated_at from public.plan_settings where singleton)) + interval '7 days'
  from auth.users u where u.id = p_user;
$$;
revoke all on function private.trial_ends_at(uuid) from public, anon, authenticated, service_role;

create function public.my_plan_trial() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ends_at', private.trial_ends_at(auth.uid()), 'server_now', now())
  where public.account_enabled();
$$;
revoke all on function public.my_plan_trial() from public, anon, authenticated;
grant execute on function public.my_plan_trial() to authenticated;

create function public.pix_release_status(p_merchants text[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'enabled', coalesce((select enabled and activated_at is not null from public.plan_settings where singleton), false),
    'missing_merchants', coalesce((
      select jsonb_agg(distinct merchant_key) from public.plan_pix_orders
      where environment = 'production' and not (merchant_key = any(p_merchants)) and (
        status in ('creating','created','action_required','processing') or
        (order_id is not null and (valid_until > now() or paid_at > now() - interval '1 year'))
      )
    ), '[]'::jsonb)
  );
$$;
revoke all on function public.pix_release_status(text[]) from public, anon, authenticated;
grant execute on function public.pix_release_status(text[]) to service_role;

create or replace function private.plan_access(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not coalesce((select enabled from public.plan_settings where singleton), true)
    or exists(select 1 from public.user_roles where user_id = p_user and role = 'administrator')
    or coalesce(private.trial_ends_at(p_user) > now(), false)
    or exists(select 1 from public.plan_pix_orders where user_id = p_user and environment = 'production'
      and status = 'processed' and status_detail = 'accredited' and valid_until > now());
$$;

alter function public.save_revision(uuid,integer,jsonb) set schema private;
revoke all on function private.save_revision(uuid,integer,jsonb) from public, anon, authenticated, service_role;
create function public.save_revision(p_revision uuid,p_version integer,p_data jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
begin
  if p_data ? 'service_areas' then
    if jsonb_typeof(p_data->'service_areas') <> 'array' then raise exception 'INVALID_SERVICE_AREAS'; end if;
    if jsonb_array_length(p_data->'service_areas') > 30 then raise exception 'SERVICE_AREA_LIMIT'; end if;
  end if;
  return private.save_revision(p_revision,p_version,p_data);
end;
$$;
revoke all on function public.save_revision(uuid,integer,jsonb) from public, anon, authenticated;
grant execute on function public.save_revision(uuid,integer,jsonb) to authenticated;

commit;
