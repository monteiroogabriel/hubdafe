begin;

create function private.has_other_usable_administrator(p_excluded_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles r
    join public.user_profiles p on p.user_id = r.user_id
    join auth.users u on u.id = r.user_id
    where r.role = 'administrator'
      and r.user_id <> p_excluded_user
      and p.enabled
      and p.deletion_requested_at is null
      and u.email_confirmed_at is not null
  );
$$;

revoke execute on function private.has_other_usable_administrator(uuid)
  from public, anon, authenticated, service_role;

-- Serialize changes before reading the caller's authority or administrator eligibility.
create or replace function public.grant_administrator(p_email text) returns text
language plpgsql security definer set search_path='' as $$
declare
  target_user uuid;
  confirmed boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended('administrator-role-changes', 0));
  perform private.assert_admin();
  select t.user_id, t.confirmed into target_user, confirmed from private.administrator_target(p_email) t;
  if target_user is null then return 'unavailable'; end if;
  if not confirmed then return 'confirmation_required'; end if;

  insert into public.user_roles(user_id, role, granted_by)
  values(target_user, 'administrator', auth.uid())
  on conflict (user_id, role) do nothing;

  if found then return 'granted'; end if;
  return 'already_administrator';
end;
$$;

create or replace function public.revoke_administrator(p_email text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_email text := lower(btrim(p_email));
  target_user uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('administrator-role-changes', 0));
  perform private.assert_admin();

  if target_email is null or length(target_email) not between 3 and 254 then
    return 'unavailable';
  end if;

  select u.id into target_user
  from auth.users u
  where lower(u.email) = target_email
    and (select count(*) from auth.users candidate where lower(candidate.email) = target_email) = 1;

  if target_user is null then
    return 'unavailable';
  end if;
  if target_user = auth.uid() then
    return 'self_removal';
  end if;
  if not exists (
    select 1 from public.user_roles
    where user_id = target_user and role = 'administrator'
  ) then
    return 'not_administrator';
  end if;
  if not private.has_other_usable_administrator(target_user) then
    return 'last_administrator';
  end if;

  delete from public.user_roles
  where user_id = target_user and role = 'administrator';

  if found then return 'removed'; end if;
  return 'not_administrator';
end;
$$;

create or replace function public.request_account_deletion() returns void language plpgsql security definer set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('administrator-role-changes', 0));
  if not public.account_enabled() then raise exception 'FORBIDDEN'; end if;
  if public.is_administrator() and not private.has_other_usable_administrator(auth.uid()) then
    raise exception 'LAST_ADMINISTRATOR';
  end if;
  perform 1 from public.provider_profiles where owner_user_id=auth.uid() for update;
  update public.provider_profiles set is_active=false where owner_user_id=auth.uid();
  update public.user_profiles set enabled=false,deletion_requested_at=now() where user_id=auth.uid();
  perform private.audit('account_deletion_requested',auth.uid());
end $$;

commit;
