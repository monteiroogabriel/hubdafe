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
  perform private.assert_admin();
  perform pg_advisory_xact_lock(hashtextextended('administrator-role-changes', 0));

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
  if (select count(*) from public.user_roles where role = 'administrator') <= 1 then
    return 'last_administrator';
  end if;

  delete from public.user_roles
  where user_id = target_user and role = 'administrator';

  if found then return 'removed'; end if;
  return 'not_administrator';
end;
$$;

revoke execute on function public.revoke_administrator(text) from public, anon, authenticated, service_role;
grant execute on function public.revoke_administrator(text) to authenticated;
