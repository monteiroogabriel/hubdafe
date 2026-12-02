begin;
create extension if not exists pgtap with schema extensions;
set search_path=public,extensions;
select plan(16);
select ok((select bool_and(relrowsecurity) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r'),'RLS is enabled on application tables');
select ok(not has_table_privilege('anon','public.quote_requests','SELECT'),'anonymous cannot read quotes');
select ok(not has_table_privilege('authenticated','public.user_roles','INSERT'),'users cannot grant roles');
select ok(not has_table_privilege('authenticated','public.provider_profiles','UPDATE'),'users cannot change publication status directly');
select ok(not has_function_privilege('anon','public.create_quote(text,uuid,jsonb,uuid,text)','EXECUTE'),'public cannot bypass quote endpoint');
select ok(not has_function_privilege('authenticated','public.finalize_upload(uuid,uuid,integer,text,text,boolean)','EXECUTE'),'users cannot bless uploaded files');
select ok(has_function_privilege('anon','public.get_public_profile(text)','EXECUTE'),'public can request safe profile projection');
select ok(not has_schema_privilege('authenticated','private','USAGE'),'private helpers are not directly accessible');
select ok((select bool_and(not public) from storage.buckets where id in ('quarantine','validated')),'media buckets are private');

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000101', 'admin-a@example.test', now()),
  ('00000000-0000-4000-8000-000000000102', 'admin-b@example.test', now()),
  ('00000000-0000-4000-8000-000000000103', 'admin-c@example.test', null);

insert into public.user_roles (user_id, role)
select id, 'administrator' from auth.users
where email in ('admin-a@example.test', 'admin-b@example.test', 'admin-c@example.test');

update public.user_profiles set enabled = false
where user_id = '00000000-0000-4000-8000-000000000102';

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000101';

select throws_ok(
  'select public.request_account_deletion()',
  'P0001', 'LAST_ADMINISTRATOR',
  'disabled and unconfirmed administrators cannot substitute for the last usable administrator'
);
select is(public.revoke_administrator('admin-b@example.test'), 'removed',
  'an inactive administrator can be removed when a usable administrator remains');

reset role;
update public.user_profiles set enabled = true
where user_id = '00000000-0000-4000-8000-000000000102';
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000102';
select throws_ok(
  $$select public.revoke_administrator('admin-a@example.test')$$,
  'P0001', 'FORBIDDEN',
  'an enabled account with a revoked administrator role cannot revoke another administrator'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000101';
select is(public.grant_administrator('admin-b@example.test'), 'granted',
  'a usable administrator can grant the role to another confirmed account');
select lives_ok('select public.request_account_deletion()',
  'an administrator can request deletion when another usable administrator remains');
select throws_ok(
  $$select public.grant_administrator('admin-b@example.test')$$,
  'P0001', 'FORBIDDEN',
  'an administrator pending deletion cannot grant roles'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000102';
select throws_ok(
  'select public.request_account_deletion()',
  'P0001', 'LAST_ADMINISTRATOR',
  'an administrator pending deletion does not count as a usable administrator'
);

select * from finish();
rollback;
