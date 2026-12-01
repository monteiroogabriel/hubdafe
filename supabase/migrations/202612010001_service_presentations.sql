begin;

alter table public.service_revisions
  add column presentation_asset_id uuid references public.file_assets(id) on delete set null;
create index service_revisions_presentation_asset_idx
  on public.service_revisions(presentation_asset_id) where presentation_asset_id is not null;

create or replace function public.start_draft() returns uuid language plpgsql security definer set search_path='' as $$
declare p public.provider_profiles; old public.provider_revisions; result uuid; s record; sid uuid;
begin
 if not public.account_enabled() then raise exception 'FORBIDDEN'; end if;
 insert into public.provider_profiles(owner_user_id) values(auth.uid()) on conflict(owner_user_id) do nothing;
 select * into p from public.provider_profiles where owner_user_id=auth.uid() for update;
 select id into result from public.provider_revisions where provider_id=p.id and state in ('draft','pending_review');
 if result is not null then return result; end if;
 select * into old from public.provider_revisions where provider_id=p.id order by created_at desc limit 1;
 if old.id is null then insert into public.provider_revisions(provider_id) values(p.id) returning id into result;
 else
 insert into public.provider_revisions(provider_id,provider_type,display_name,professional_name,business_name,short_description,full_description,public_email,public_phone,public_whatsapp,website_url,instagram_username,country,region,city,serves_online)
 values(p.id,old.provider_type,old.display_name,old.professional_name,old.business_name,old.short_description,old.full_description,old.public_email,old.public_phone,old.public_whatsapp,old.website_url,old.instagram_username,old.country,old.region,old.city,old.serves_online) returning id into result;
 insert into public.provider_service_areas(revision_id,country,region,city) select result,country,region,city from public.provider_service_areas where revision_id=old.id;
 for s in select * from public.service_revisions where revision_id=old.id loop
 insert into public.service_revisions(service_id,provider_id,revision_id,title,description,category_id,is_active,sort_order,presentation_asset_id) values(s.service_id,p.id,result,s.title,s.description,s.category_id,s.is_active,s.sort_order,s.presentation_asset_id) returning id into sid;
 insert into public.service_photos(service_revision_id,asset_id,alt_text,sort_order) select sid,asset_id,alt_text,sort_order from public.service_photos where service_revision_id=s.id;
 end loop;
 insert into public.provider_documents(revision_id,asset_id,kind) select result,asset_id,kind from public.provider_documents where revision_id=old.id;
 end if;
 return result;
end $$;

create or replace function public.save_revision(p_revision uuid,p_version integer,p_data jsonb) returns integer language plpgsql security definer set search_path='' as $$
declare r public.provider_revisions; p uuid; service jsonb; area jsonb; sid uuid; srid uuid; photo jsonb; aid uuid; presentation_id uuid; i integer:=0; j integer; existing public.service_revisions;
begin
 select provider_id into p from public.provider_revisions where id=p_revision;
 perform 1 from public.provider_profiles where id=p for update;
 select * into r from public.provider_revisions where id=p_revision for update;
 if not public.owns_provider(p) or r.state<>'draft' then raise exception 'FORBIDDEN'; end if;
 if r.version is distinct from p_version then raise exception 'STALE_REVISION'; end if;
 if jsonb_typeof(p_data->'services') is distinct from 'array' or jsonb_array_length(p_data->'services')>20 then raise exception 'INVALID_SERVICES'; end if;
 update public.provider_revisions set provider_type=p_data->>'provider_type',display_name=trim(p_data->>'display_name'),
 professional_name=coalesce(p_data->>'professional_name',''),business_name=coalesce(p_data->>'business_name',''),
 short_description=trim(p_data->>'short_description'),full_description=coalesce(p_data->>'full_description',''),
 public_email=coalesce(p_data->>'public_email',''),public_phone=coalesce(p_data->>'public_phone',''),public_whatsapp=coalesce(p_data->>'public_whatsapp',''),
 instagram_username=coalesce(p_data->>'instagram_username',''),website_url=coalesce(p_data->>'website_url',''),country=coalesce(p_data->>'country','BR'),region=coalesce(p_data->>'region',''),city=coalesce(p_data->>'city',''),
 serves_online=coalesce((p_data->>'serves_online')::boolean,r.serves_online),version=version+1,updated_at=now() where id=p_revision;
 delete from public.provider_service_areas where revision_id=p_revision;
 for area in select value from jsonb_array_elements(coalesce(p_data->'service_areas','[]')) loop
 insert into public.provider_service_areas(revision_id,country,region,city) values(p_revision,coalesce(area->>'country','BR'),coalesce(area->>'region',''),area->>'city'); end loop;
 -- Draft rows have no submitted quote references; approved revisions are immutable.
 for service in select value from jsonb_array_elements(p_data->'services') loop
 sid:=nullif(service->>'service_id','')::uuid;
 if sid is null then insert into public.services(provider_id) values(p) returning id into sid;
 elsif not exists(select 1 from public.services where id=sid and provider_id=p) then raise exception 'SERVICE_OWNERSHIP'; end if;
 select * into existing from public.service_revisions where service_id=sid and revision_id=p_revision;
 if not exists(select 1 from public.categories where id=(service->>'category_id')::uuid and (is_active or id=existing.category_id)) then raise exception 'INACTIVE_CATEGORY'; end if;
 presentation_id:=case when service ? 'presentation_asset_id' then (service->>'presentation_asset_id')::uuid else existing.presentation_asset_id end;
 if presentation_id is not null then
   perform 1 from public.file_assets
   where id=presentation_id and provider_id=p and state='ready' and kind='pdf' for key share;
   if not found then raise exception 'FILE_OWNERSHIP'; end if;
 end if;
 insert into public.service_revisions(service_id,provider_id,revision_id,title,description,category_id,is_active,sort_order,presentation_asset_id)
 values(sid,p,p_revision,service->>'title',service->>'description',(service->>'category_id')::uuid,coalesce((service->>'is_active')::boolean,true),i,presentation_id)
 on conflict(service_id,revision_id) do update set title=excluded.title,description=excluded.description,category_id=excluded.category_id,is_active=excluded.is_active,sort_order=excluded.sort_order,presentation_asset_id=excluded.presentation_asset_id returning id into srid;
 -- Return stable IDs to the caller through subsequent reads. Missing service IDs are retained in this invocation.
 service:=jsonb_set(service,'{service_id}',to_jsonb(sid));
 p_data:=jsonb_set(p_data,array['services',i::text],service);
 delete from public.service_photos where service_revision_id=srid;
 if jsonb_array_length(coalesce(service->'photos','[]'))>8 then raise exception 'PHOTO_LIMIT'; end if;
 j:=0;
 for photo in select value from jsonb_array_elements(coalesce(service->'photos','[]')) loop
 aid:=(photo->>'asset_id')::uuid;
 if not exists(select 1 from public.file_assets where id=aid and provider_id=p and state='ready' and kind='image') then raise exception 'FILE_OWNERSHIP'; end if;
 insert into public.service_photos(service_revision_id,asset_id,alt_text,sort_order) values(srid,aid,coalesce(photo->>'alt_text',''),j); j:=j+1;
 end loop;
 i:=i+1;
 end loop;
 delete from public.service_revisions where revision_id=p_revision and service_id not in (select (v->>'service_id')::uuid from jsonb_array_elements(p_data->'services') v);
 delete from public.provider_documents where revision_id=p_revision;
 for service in select value from jsonb_array_elements(coalesce(p_data->'documents','[]')) loop
 aid:=(service->>'asset_id')::uuid;
 if not exists(select 1 from public.file_assets where id=aid and provider_id=p and state='ready' and kind=case when service->>'kind'='presentation' then 'pdf' else 'image' end) then raise exception 'FILE_OWNERSHIP'; end if;
 insert into public.provider_documents(revision_id,asset_id,kind) values(p_revision,aid,service->>'kind'); end loop;
 return r.version+1;
end $$;

create or replace function private.public_profile(p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('slug',p.slug,'display_name',r.display_name,'provider_type',r.provider_type,'short_description',r.short_description,'full_description',r.full_description,
 'professional_name',r.professional_name,'business_name',r.business_name,'public_email',r.public_email,'public_phone',r.public_phone,'public_whatsapp',r.public_whatsapp,'website_url',r.website_url,'instagram_username',r.instagram_username,
 'serves_online',r.serves_online,'city',r.city,'region',r.region,'country',r.country,'approved_at',r.approved_at,
 'service_areas',coalesce((select jsonb_agg(jsonb_build_object('city',a.city,'region',a.region,'country',a.country)) from public.provider_service_areas a where a.revision_id=r.id),'[]'),
 'documents',coalesce((select jsonb_agg(jsonb_build_object('kind',d.kind,'key',f.public_key)) from public.provider_documents d join public.file_assets f on f.id=d.asset_id where d.revision_id=r.id and f.state='ready'),'[]'),
 'services',coalesce((select jsonb_agg(jsonb_build_object('key',s.public_key,'title',sr.title,'description',sr.description,'category',c.name,'category_slug',c.slug,
 'presentation_key',(select f.public_key from public.file_assets f where f.id=sr.presentation_asset_id and f.kind='pdf' and f.state='ready'),
 'photos',coalesce((select jsonb_agg(jsonb_build_object('key',f.public_key,'alt',ph.alt_text) order by ph.sort_order) from public.service_photos ph join public.file_assets f on f.id=ph.asset_id where ph.service_revision_id=sr.id and f.state='ready'),'[]')) order by sr.sort_order)
 from public.service_revisions sr join public.services s on s.id=sr.service_id join public.categories c on c.id=sr.category_id where sr.revision_id=r.id and sr.is_active),'[]'))
 from public.provider_profiles p join public.provider_revisions r on r.id=p.published_revision_id where p.id=p_id and private.can_publish(p.id)
$$;

create or replace function private.complete_revision(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.provider_revisions r where r.id=p_id and length(trim(r.display_name))>=2 and length(trim(r.short_description))>=10
 and (r.serves_online or r.city<>'' or exists(select 1 from public.provider_service_areas where revision_id=r.id))
 and (r.public_email<>'' or r.public_phone<>'' or r.public_whatsapp<>'')
 and exists(select 1 from public.service_revisions s where s.revision_id=r.id and s.is_active)
 and not exists(
   select 1 from public.service_revisions s join public.file_assets f on f.id=s.presentation_asset_id
   where s.revision_id=r.id and (f.state<>'ready' or f.provider_id<>r.provider_id or f.kind<>'pdf'))
 and not exists(select 1 from public.provider_documents d join public.file_assets f on f.id=d.asset_id where d.revision_id=r.id and (f.state<>'ready' or f.provider_id<>r.provider_id))
 and not exists(select 1 from public.service_revisions s join public.service_photos ph on ph.service_revision_id=s.id join public.file_assets f on f.id=ph.asset_id where s.revision_id=r.id and (f.state<>'ready' or f.provider_id<>r.provider_id)))
$$;

create or replace function public.resolve_file(
  p_key uuid,
  p_user uuid,
  p_aal text
)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  f public.file_assets;
  permitted boolean;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'FORBIDDEN';
  end if;

  select * into f
  from public.file_assets
  where public_key = p_key and state = 'ready';

  if f.id is null then
    return null;
  end if;

  permitted := exists (
    select 1
    from public.user_profiles u
    where u.user_id = p_user
      and u.enabled
      and u.deletion_requested_at is null
      and (
        exists (
          select 1 from public.provider_profiles
          where id = f.provider_id and owner_user_id = p_user
        )
        or exists (
          select 1 from public.user_roles
          where user_id = p_user and role = 'administrator'
        )
      )
  );

  if not permitted and private.can_publish(f.provider_id) then
    permitted := exists (
      select 1
      from public.provider_documents d
      join public.provider_profiles p on p.published_revision_id = d.revision_id
      where d.asset_id = f.id and p.id = f.provider_id
    ) or exists (
      select 1
      from public.service_photos ph
      join public.service_revisions s on s.id = ph.service_revision_id
      join public.provider_profiles p on p.published_revision_id = s.revision_id
      where ph.asset_id = f.id and s.is_active and p.id = f.provider_id
    ) or exists (
      select 1 from public.service_revisions s
      join public.provider_profiles p on p.published_revision_id = s.revision_id
      where s.presentation_asset_id = f.id and s.is_active and p.id = f.provider_id
    );
  end if;

  if not permitted then
    return null;
  end if;

  return jsonb_build_object(
    'object_key', f.object_key,
    'mime', f.mime,
    'kind', f.kind
  );
end;
$$;

create or replace function public.prepare_cleanup() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'FORBIDDEN'; end if;
 delete from public.quote_requests where (status='closed' and closed_at<now()-interval '180 days') or (status='spam' and updated_at<now()-interval '30 days') or (status not in ('closed','spam') and created_at<now()-interval '12 months');
 delete from private.rate_limits where expires_at<now();
 delete from private.idempotency where created_at<now()-interval '24 hours';
 delete from public.admin_audit_logs where created_at<now()-interval '24 months';
 delete from public.provider_revisions r where r.created_at<now()-interval '30 days' and r.state in ('approved','rejected')
 and not exists(select 1 from public.provider_profiles p where p.published_revision_id=r.id)
 and not exists(select 1 from public.quote_requests q join public.service_revisions s on s.id=q.service_revision_id where s.revision_id=r.id);
 delete from public.file_assets f where f.created_at<now()-interval '24 hours'
 and not exists(select 1 from public.provider_documents d where d.asset_id=f.id)
 and not exists(select 1 from public.service_photos p where p.asset_id=f.id)
 and not exists(select 1 from public.service_revisions s where s.presentation_asset_id=f.id);
 return jsonb_build_object('files',coalesce((select jsonb_agg(t) from (select id,object_key from private.cleanup_jobs order by created_at limit 100) t),'[]'),
 'users',coalesce((select jsonb_agg(u.id) from auth.users u left join public.user_profiles p on p.user_id=u.id where
 (p.deletion_requested_at<now()-interval '1 day') or (u.email_confirmed_at is null and u.created_at<now()-interval '30 days')),'[]'));
end $$;

commit;
