create or replace function public.admin_delete_provider_profile(p_provider uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  profile public.provider_profiles%rowtype;
begin
  perform private.assert_admin();
  select * into profile from public.provider_profiles where id = p_provider for update;
  if not found then return false; end if;
  if profile.owner_user_id = auth.uid() then raise exception 'SELF_MODERATION'; end if;

  perform private.audit('provider_profile_deleted', p_provider,
    jsonb_build_object('profile_status', profile.status, 'slug', profile.slug));

  -- Remove asset links before the profile cascade queues its files for cleanup.
  delete from public.service_photos photo using public.service_revisions service
    where photo.service_revision_id = service.id and service.provider_id = p_provider;
  delete from public.provider_documents doc using public.provider_revisions revision
    where doc.revision_id = revision.id and revision.provider_id = p_provider;
  -- Historical requests already cascade on profile deletion. Remove them before
  -- their service revisions, which also have a restrictive foreign key.
  delete from public.quote_requests where provider_id = p_provider;
  delete from public.provider_profiles where id = p_provider;
  return true;
end;
$$;

revoke all on function public.admin_delete_provider_profile(uuid) from public, anon, authenticated;
grant execute on function public.admin_delete_provider_profile(uuid) to authenticated;
