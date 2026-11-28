create function public.public_directory_index()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', p.slug,
    'display_name', r.display_name,
    'professional_name', r.professional_name,
    'business_name', r.business_name,
    'short_description', r.short_description,
    'city', r.city,
    'region', r.region,
    'cities', array(
      select area.city from public.provider_service_areas area
      where area.revision_id = r.id order by area.city
    ),
    'image_key', (
      select asset.public_key
      from public.provider_documents doc
      join public.file_assets asset on asset.id = doc.asset_id
      where doc.revision_id = r.id and doc.kind in ('avatar', 'logo') and asset.state = 'ready'
      order by (doc.kind = 'avatar') desc, doc.id
      limit 1
    ),
    'service_titles', coalesce(s.titles, array[]::text[]),
    'category_slugs', coalesce(s.category_slugs, array[]::text[])
  ) order by r.approved_at desc, p.id), '[]'::jsonb)
  from public.provider_profiles p
  join public.provider_revisions r on r.id = p.published_revision_id
  cross join lateral (
    select array_agg(distinct svc.title) titles,
      array_agg(distinct cat.slug) filter (where cat.is_active) category_slugs
    from public.service_revisions svc
    join public.categories cat on cat.id = svc.category_id
    where svc.revision_id = r.id and svc.is_active
  ) s
  where private.can_publish(p.id);
$$;

revoke all on function public.public_directory_index() from public, anon, authenticated;
grant execute on function public.public_directory_index() to anon, authenticated;
