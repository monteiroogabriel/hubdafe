create or replace function private.role_audit()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  entry jsonb;
  field_name text;
  event_action text;
  target_user uuid;
begin
  if tg_op = 'UPDATE' and old is not distinct from new then return new; end if;
  entry := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  target_user := (entry->>'user_id')::uuid;
  if tg_table_name = 'admin_capabilities' then
    field_name := 'capability';
    event_action := 'capability';
  elsif entry->>'role' = 'administrator' then
    field_name := 'role';
    event_action := 'administrator';
  end if;
  if event_action is not null then
    perform private.audit(event_action || case when tg_op = 'DELETE' then '_revoked' else '_granted' end,
      target_user, jsonb_build_object(field_name, entry->>field_name,
      'target_email', (select email from auth.users where id = target_user)));
  end if;
  return null; -- Both callers are AFTER triggers.
end;
$$;
