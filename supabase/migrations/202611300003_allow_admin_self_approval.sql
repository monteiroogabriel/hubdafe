-- Administrators may approve their own provider profile, but cannot reject it
-- or take other moderation actions against it.
create or replace function public.decide_revision(
  p_revision uuid, p_approve boolean, p_membership boolean, p_message text, p_note text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.provider_revisions;
  p public.provider_profiles;
begin
  select provider_id into p.id from public.provider_revisions where id = p_revision;
  select * into p from public.provider_profiles where id = p.id for update;

  -- Keep self-rejection blocked while allowing an administrator to approve
  -- their own pending revision.
  perform private.assert_admin(case when p_approve then null else p.id end);

  select * into r from public.provider_revisions where id = p_revision for update;
  if r.state <> 'pending_review' then raise exception 'INVALID_TRANSITION'; end if;

  if p_approve then
    if p_membership is distinct from true or not private.complete_revision(p_revision) then raise exception 'INCOMPLETE_PROFILE'; end if;
    insert into public.provider_memberships(provider_id, verified_at, verified_by)
    values (p.id, now(), auth.uid())
    on conflict (provider_id) do update set verified_at = now(), verified_by = auth.uid();
    update public.provider_revisions
      set state = 'approved', approved_at = now(), approved_by = auth.uid(), provider_message = null
      where id = p_revision;
    update public.provider_profiles
      set published_revision_id = p_revision,
          status = case when status = 'suspended' then status else 'approved' end,
          updated_at = now()
      where id = p.id;
  else
    if length(trim(p_message)) < 5 then raise exception 'REJECTION_MESSAGE_REQUIRED'; end if;
    update public.provider_revisions set state = 'rejected', provider_message = left(p_message, 1000) where id = p_revision;
    update public.provider_profiles
      set status = case when status = 'suspended' then status when published_revision_id is null then 'rejected' else 'approved' end
      where id = p.id;
  end if;

  insert into public.moderation_decisions(provider_id, revision_id, actor_user_id, decision, internal_note, provider_message)
  values (p.id, p_revision, auth.uid(), case when p_approve then 'approved' else 'rejected' end, left(p_note, 2000), left(p_message, 1000));
end;
$$;
