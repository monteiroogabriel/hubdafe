create or replace function public.save_and_submit_revision(
  p_revision uuid, p_version integer, p_data jsonb, p_consent boolean
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p uuid;
  r public.provider_revisions;
begin
  select provider_id into p from public.provider_revisions where id = p_revision;
  if p is null or not public.owns_provider(p) then raise exception 'FORBIDDEN'; end if;

  -- Follow the same lock order as approval and the other provider operations.
  perform 1 from public.provider_profiles where id = p for update;
  select * into r from public.provider_revisions where id = p_revision for update;
  if r.state is null or r.version is distinct from p_version then raise exception 'STALE_REVISION'; end if;

  if r.state in ('approved', 'rejected') then
    -- Use the version displayed in the editor only if it is still the latest.
    -- start_draft copies services and files inside this same transaction.
    if exists (
      select 1 from public.provider_revisions other
      where other.provider_id = p and other.id <> r.id
        and (other.state in ('draft', 'pending_review') or other.created_at >= r.created_at)
    ) then raise exception 'STALE_REVISION'; end if;

    p_revision := public.start_draft();
    select version into p_version from public.provider_revisions where id = p_revision;
  elsif r.state = 'pending_review' then
    perform public.withdraw_revision(p_revision);
    p_version := p_version + 1;
  end if;

  perform public.save_revision(p_revision, p_version, p_data);
  perform public.submit_revision(p_revision, p_consent);
end;
$$;

revoke all on function public.save_and_submit_revision(uuid, integer, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.save_and_submit_revision(uuid, integer, jsonb, boolean) to authenticated;

create or replace function public.save_initial_profile_draft(
  p_revision uuid, p_version integer, p_data jsonb
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  p uuid;
  published uuid;
begin
  select provider_id into p from public.provider_revisions where id = p_revision;
  if p is null or not public.owns_provider(p) then raise exception 'FORBIDDEN'; end if;

  select published_revision_id into published from public.provider_profiles where id = p for update;
  if published is not null then raise exception 'FORBIDDEN'; end if;

  return public.save_revision(p_revision, p_version, p_data);
end;
$$;

revoke all on function public.save_initial_profile_draft(uuid, integer, jsonb) from public, anon, authenticated;
grant execute on function public.save_initial_profile_draft(uuid, integer, jsonb) to authenticated;
