-- Older clients may send a valid HTTPS address with a noncanonical scheme.
create or replace function private.normalize_provider_website()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.website_url := regexp_replace(
    regexp_replace(new.website_url, '^[[:space:]]+|[[:space:]]+$', '', 'g'),
    '^https:/*(?=[[:alnum:]]|\[)', 'https://', 'i'
  );
  return new;
end;
$$;

create or replace trigger normalize_provider_website
  before insert or update of website_url on public.provider_revisions
  for each row execute function private.normalize_provider_website();
