create or replace function public.list_administrators()
returns table(user_id uuid, display_name text, account_active boolean, granted_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_administrator() then
    raise exception 'FORBIDDEN';
  end if;

  return query
    select roles.user_id,
           coalesce(nullif(btrim(profiles.display_name), ''), ''),
           profiles.enabled and profiles.deletion_requested_at is null,
           roles.created_at
    from public.user_roles roles
    join public.user_profiles profiles on profiles.user_id = roles.user_id
    where roles.role = 'administrator'
    order by lower(coalesce(nullif(btrim(profiles.display_name), ''), '')), roles.created_at;
end;
$$;

revoke execute on function public.list_administrators() from public, anon, service_role;
grant execute on function public.list_administrators() to authenticated;
