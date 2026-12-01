begin;
alter table public.plan_pix_orders add column paid_at timestamptz, add column valid_until timestamptz, add column status_detail text, add column provider_updated_at timestamptz;
create table public.plan_settings (singleton boolean primary key default true check(singleton), enabled boolean not null default false);
insert into public.plan_settings values (true,false);
alter table public.plan_settings enable row level security;
revoke all on public.plan_settings from anon,authenticated;
grant all on public.plan_settings to service_role;
-- Only a verified server-to-server response may grant an annual entitlement.
create function public.record_pix_status(p_id uuid,p_status text,p_detail text,p_updated timestamptz,p_qr text,p_image text,p_order text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.plan_pix_orders; base timestamptz;
begin
 select * into o from public.plan_pix_orders where id=p_id for update;
 if not found then raise exception 'ORDER_NOT_FOUND'; end if;
 -- Serialize updates and renewals for the same account.
 perform pg_advisory_xact_lock(hashtextextended(o.user_id::text,0));
 if o.provider_updated_at is not null and p_updated < o.provider_updated_at then return to_jsonb(o); end if;
 if o.environment='production' and p_status='processed' and p_detail='accredited' and o.paid_at is null then
   select greatest(now(),coalesce(max(valid_until),now())) into base from public.plan_pix_orders where user_id=o.user_id and environment='production' and status='processed' and status_detail='accredited';
   o.paid_at:=now(); o.valid_until:=base+interval '1 year';
 end if;
 update public.plan_pix_orders set order_id=p_order,status=p_status,status_detail=p_detail,provider_updated_at=p_updated,
 qr_code=coalesce(p_qr,qr_code),qr_image=coalesce(p_image,qr_image),paid_at=o.paid_at,valid_until=o.valid_until,updated_at=now() where id=p_id returning * into o;
 return to_jsonb(o);
end $$;
revoke all on function public.record_pix_status(uuid,text,text,timestamptz,text,text,text) from public,anon,authenticated;
grant execute on function public.record_pix_status(uuid,text,text,timestamptz,text,text,text) to service_role;
create function private.plan_access(p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
 select not coalesce((select enabled from public.plan_settings where singleton),false)
 or exists(select 1 from public.user_roles where user_id=p_user and role='administrator')
 or exists(select 1 from auth.users where id=p_user and created_at+interval '7 days'>now())
 or exists(select 1 from public.plan_pix_orders where user_id=p_user and environment='production' and status='processed' and status_detail='accredited' and valid_until>now());
$$;
create or replace function private.can_publish(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.provider_profiles p join public.user_profiles u on u.user_id=p.owner_user_id
 join public.provider_revisions r on r.id=p.published_revision_id join public.provider_memberships m on m.provider_id=p.id
 where p.id=p_id and p.status='approved' and p.is_active and u.enabled and u.deletion_requested_at is null
 and r.state='approved' and m.verified_at is not null and private.complete_revision(r.id)
 and private.plan_access(p.owner_user_id)
 and exists(select 1 from public.privacy_records c where c.provider_id=p.id and c.revoked_at is null));
$$;
create function public.reserve_pix_order(p_user uuid,p_environment text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.plan_pix_orders;
begin
 if p_environment not in ('test','production') then raise exception 'INVALID_ENVIRONMENT'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 if p_environment='production' and exists(select 1 from public.plan_pix_orders where user_id=p_user and environment='production' and status='processed' and status_detail='accredited' and valid_until>now()+interval '30 days') then raise exception 'PLAN_ACTIVE'; end if;
 select * into o from public.plan_pix_orders where user_id=p_user and environment=p_environment and status in ('creating','action_required','processing') limit 1;
 if found then return to_jsonb(o); end if;
 if (select count(*) from public.plan_pix_orders where user_id=p_user and created_at>now()-interval '5 minutes') >= 3 then raise exception 'RATE_LIMITED'; end if;
 insert into public.plan_pix_orders(user_id,environment,amount) values (p_user,p_environment,case when p_environment='production' then 29.90 else 50 end) returning * into o;
 return to_jsonb(o);
end $$;
revoke all on function public.reserve_pix_order(uuid,text) from public,anon,authenticated;
grant execute on function public.reserve_pix_order(uuid,text) to service_role;
commit;
