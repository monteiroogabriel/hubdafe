begin;
alter table public.plan_pix_orders alter column user_id drop not null;
alter table public.plan_pix_orders add column guest_email text, add column guest_token_hash text, add column guest_client_hash text;
alter table public.plan_pix_orders add constraint pix_order_owner check (user_id is not null or (guest_email is not null and guest_token_hash is not null));
create unique index guest_pix_pending on public.plan_pix_orders(guest_token_hash,environment) where user_id is null and status in ('creating','action_required','processing');
create index guest_paid_email on public.plan_pix_orders(lower(guest_email)) where user_id is null;
create function public.reserve_guest_pix(p_email text,p_token text,p_client text,p_environment text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.plan_pix_orders;
begin
 if p_environment is null or p_email is null or p_token is null or p_client is null or p_environment not in ('production','test') or length(p_token)<>64 or length(p_client)<>64 or length(p_email)>254 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'INVALID_CHECKOUT'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_client,1));
 select * into o from public.plan_pix_orders where guest_token_hash=p_token and environment=p_environment and user_id is null order by created_at desc limit 1;
 if found and o.status in ('creating','action_required','processing','processed') then
  if o.guest_email<>lower(p_email) then raise exception 'CHECKOUT_EMAIL_LOCKED'; end if;
  return to_jsonb(o);
 end if;
 if (select count(*) from public.plan_pix_orders where guest_client_hash=p_client and created_at>now()-interval '10 minutes')>=3 then raise exception 'RATE_LIMITED'; end if;
 insert into public.plan_pix_orders(guest_email,guest_token_hash,guest_client_hash,environment,amount) values(lower(p_email),p_token,p_client,p_environment,case when p_environment='production' then 29.90 else 50 end) returning * into o;
 return to_jsonb(o);
end $$;
revoke all on function public.reserve_guest_pix(text,text,text,text) from public,anon,authenticated;
grant execute on function public.reserve_guest_pix(text,text,text,text) to service_role;
-- Only a logged-in owner of a confirmed mailbox may claim its paid purchases.
create function public.claim_paid_plan() returns integer
language plpgsql security definer set search_path='' as $$
declare email text; o public.plan_pix_orders; base timestamptz; claimed integer:=0;
begin
 if not public.account_enabled() then raise exception 'ACCOUNT_DISABLED'; end if;
 select lower(u.email) into email from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null;
 if email is null then raise exception 'CONFIRM_EMAIL'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 for o in select * from public.plan_pix_orders where user_id is null and guest_email=email and environment='production' and status='processed' and status_detail='accredited' order by paid_at for update loop
  select greatest(o.paid_at,coalesce(max(valid_until),o.paid_at)) into base from public.plan_pix_orders where user_id=auth.uid() and environment='production' and status='processed' and status_detail='accredited';
  update public.plan_pix_orders set user_id=auth.uid(),valid_until=base+interval '1 year',guest_token_hash=null,guest_client_hash=null,updated_at=now() where id=o.id;
  claimed:=claimed+1;
 end loop;
 return claimed;
end $$;
revoke all on function public.claim_paid_plan() from public,anon;
grant execute on function public.claim_paid_plan() to authenticated;
commit;
