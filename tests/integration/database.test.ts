import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { unaccent } from "@electric-sql/pglite/contrib/unaccent";
import { readFile, readdir } from "node:fs/promises";
const db=new PGlite({extensions:{pg_trgm,unaccent}});
const a='10000000-0000-4000-8000-000000000001',b='10000000-0000-4000-8000-000000000002',admin='10000000-0000-4000-8000-000000000003';
let revision:string,provider:string,category:string,slug:string;
async function identity(id:string|null,role='authenticated',aal='aal1'){await db.exec('reset role');await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id,role,aal})]);await db.exec(`set role ${role}`);}
async function rpc<T=unknown>(name:string,args:unknown[]=[]){const result=await db.query<{result:T}>(`select public.${name}(${args.map((_,i)=>`$${i+1}`).join(',')}) as result`,args);return result.rows[0].result;}
const input=(cat:string)=>({provider_type:'individual',display_name:'João Eletricista',short_description:'Instalações elétricas residenciais',full_description:'Atendimento profissional.',public_email:'joao@example.test',public_phone:'',public_whatsapp:'',website_url:'',instagram_username:'joao.eletrica',country:'BR',region:'SP',city:'São Paulo',service_areas:[],documents:[],services:[{title:'Instalação elétrica',description:'Instalação segura de iluminação residencial.',category_id:cat,is_active:true,photos:[]}]});
beforeAll(async()=>{
 await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create schema storage;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb,created_at timestamptz default now());
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
 create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
 create function auth.role() returns text language sql stable as $$ select auth.jwt()->>'role' $$;
 grant usage on schema auth to anon,authenticated,service_role; grant execute on all functions in schema auth to anon,authenticated,service_role;`);
 for(const file of (await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')).sort()){
  const sql=await readFile(`supabase/migrations/${file}`,'utf8');
  try{await db.exec(sql);}catch(error){const e=error as {position?:string;internalPosition?:string;internalQuery?:string;message:string};throw new Error(`${file}: ${e.message} at ${e.position||e.internalPosition}: ${e.internalQuery||sql.slice(Math.max(0,Number(e.position)-250),Number(e.position)+250)}`);}
 }
 await db.query("insert into auth.users(id,email_confirmed_at,raw_user_meta_data) values ($1,now(),jsonb_build_object('account_type','customer')),($2,now(),null),($3,now(),null)",[a,b,admin]);
 await db.query("insert into public.user_roles(user_id,role) values ($1,'administrator')",[admin]);
 await identity(admin,'authenticated','aal2');category=await rpc<string>('manage_category',[null,'Elétrica','eletrica','Serviços elétricos',true,0]);
},60000);
afterAll(async()=>{await db.close();});
describe('Database authorization and publication',()=>{
 it('anonymous cannot read private tables or write quotes directly',async()=>{await identity(null,'anon');await expect(db.query('select * from public.quote_requests')).rejects.toThrow(/permission denied/);await expect(db.query('select * from public.provider_profiles')).rejects.toThrow(/permission denied/);await expect(rpc('create_quote',['anything',null,{},'20000000-0000-4000-8000-000000000001','hash'])).rejects.toThrow(/permission denied/);});
 it('signup grants only provider and owner can create a complete draft',async()=>{await identity(a);const roles=await db.query<{role:string}>('select role from public.user_roles');expect(roles.rows.map(r=>r.role)).toEqual(['provider']);revision=await rpc<string>('start_draft');const p=await db.query<{id:string;slug:string}>('select id,slug from public.provider_profiles');provider=p.rows[0].id;slug=p.rows[0].slug;expect(await rpc('save_revision',[revision,1,input(category)])).toBe(2);await expect(db.query("update public.provider_profiles set status='approved'")).rejects.toThrow(/permission denied/);await expect(db.query("insert into public.user_roles values($1,'administrator',null,now())",[a])).rejects.toThrow(/permission denied/);});
 it('another provider cannot read or mutate the draft',async()=>{await identity(b);expect((await db.query('select * from public.provider_revisions')).rows).toHaveLength(0);await expect(rpc('save_revision',[revision,2,input(category)])).rejects.toThrow('FORBIDDEN');await expect(rpc('submit_revision',[revision,true])).rejects.toThrow('FORBIDDEN');});
 it('pending content stays private and submission freezes editing',async()=>{await identity(a);await rpc('submit_revision',[revision,true]);await expect(rpc('save_revision',[revision,3,input(category)])).rejects.toThrow('FORBIDDEN');await identity(null,'anon');expect(await rpc('get_public_profile',[slug])).toBeNull();});
 it('administrator role is recognized without MFA',async()=>{await identity(admin);expect(await rpc('is_administrator')).toBe(true);});
 it('approval publishes only explicitly public data',async()=>{await identity(admin,'authenticated','aal2');await rpc('decide_revision',[revision,true,true,'','internal secret']);await identity(null,'anon');const published=await rpc<Record<string,unknown>>('get_public_profile',[slug]);expect(published.display_name).toBe('João Eletricista');expect(published.instagram_username).toBe('joao.eletrica');expect(published).not.toHaveProperty('owner_user_id');expect(published).not.toHaveProperty('id');expect(JSON.stringify(published)).not.toContain('internal secret');});
 it('editing and rejecting a new revision preserve old publication',async()=>{await identity(a);revision=await rpc<string>('start_draft');expect((await db.query<{instagram_username:string}>('select instagram_username from public.provider_revisions where id=$1',[revision])).rows[0].instagram_username).toBe('joao.eletrica');await rpc('save_revision',[revision,1,{...input(category),display_name:'Nome ainda não aprovado'}]);await rpc('submit_revision',[revision,true]);await identity(null,'anon');expect((await rpc<{display_name:string}>('get_public_profile',[slug])).display_name).toBe('João Eletricista');await identity(admin,'authenticated','aal2');await rpc('decide_revision',[revision,false,false,'Corrija a descrição','private note']);await identity(a);expect((await db.query('select * from public.moderation_decisions')).rows).toHaveLength(0);await identity(null,'anon');expect((await rpc<{display_name:string}>('get_public_profile',[slug])).display_name).toBe('João Eletricista');});
 it('search handles accents, case and a category filter',async()=>{await identity(null,'anon');const result=await rpc<{total:number;items:unknown[]}>('search_directory',['ELETRICA','eletrica','sao paulo',1]);expect(result.total).toBe(1);expect(result.items).toHaveLength(1);expect((await rpc<{total:number}>('search_directory',['','missing','',1])).total).toBe(0);});
 it('rejects stale saves and missing explicit publication consent',async()=>{await identity(a);const draft=await rpc<string>('start_draft');await expect(rpc('save_revision',[draft,null,input(category)])).rejects.toThrow('STALE_REVISION');await expect(rpc('save_revision',[draft,9,input(category)])).rejects.toThrow('STALE_REVISION');await expect(rpc('submit_revision',[draft,null])).rejects.toThrow('INCOMPLETE_PROFILE');});
 it('prevents self-moderation even when a provider also has admin permission',async()=>{await db.exec('reset role');await db.query("insert into public.user_roles(user_id,role) values($1,'administrator')",[a]);await identity(a,'authenticated','aal2');await expect(rpc('set_suspension',[provider,true,'Tentativa própria'])).rejects.toThrow('SELF_MODERATION');await db.exec('reset role');await db.query("delete from public.user_roles where user_id=$1 and role='administrator'",[a]);});
 it('requires ownership and quota for upload reservations',async()=>{await identity(a);const asset=await rpc<{id:string;public_key:string}>('reserve_upload',['foto.jpg',1024,'image']);await expect(rpc('reserve_upload',['grande.pdf',4*1024*1024,'pdf'])).rejects.toThrow('FILE_LIMIT');await identity(b);expect((await db.query('select * from public.file_assets where id=$1',[asset.id])).rows).toHaveLength(0);await identity(null,'service_role');await expect(rpc('finalize_upload',[asset.id,b,1000,'image/webp','a'.repeat(64),true])).rejects.toThrow('FORBIDDEN');await rpc('finalize_upload',[asset.id,a,1000,'image/webp','a'.repeat(64),true]);expect(await rpc('resolve_file',[asset.public_key,null,'aal1'])).toBeNull();expect(await rpc('resolve_file',[asset.public_key,b,'aal1'])).toBeNull();expect(await rpc('resolve_file',[asset.public_key,a,'aal1'])).not.toBeNull();});
 it("disables quote operations while keeping retention for historical records", async () => {
  await db.exec("reset role");
  await db.query(`insert into public.quote_requests
    (provider_id, requester_name, preferred_contact_method, requester_email, message, notice_version, status, closed_at)
    values ($1, 'Maria Cliente', 'email', 'maria@example.test', 'Preciso de uma instalação', 'legacy', 'closed', now() - interval '181 days')`, [provider]);
  await identity(a);
  await expect(db.query("select * from public.quote_requests")).rejects.toThrow(/permission denied/);
  await identity(null, "service_role");
  const key = "20000000-0000-4000-8000-000000000001";
  await expect(rpc("create_quote", [slug, null, {}, key, "a".repeat(64)])).rejects.toThrow(/permission denied/);
  await rpc("prepare_cleanup");
  await db.exec("reset role");
  expect((await db.query("select * from public.quote_requests")).rows).toHaveLength(0);
 });
 it('suspension hides direct profile',async()=>{await identity(admin,'authenticated','aal2');await rpc('set_suspension',[provider,true,'Revisão de segurança']);await identity(null,'anon');expect(await rpc('get_public_profile',[slug])).toBeNull();});
 it('revoking publication consent removes the profile',async()=>{await identity(admin,'authenticated','aal2');await rpc('set_suspension',[provider,false,'Verificação concluída']);await identity(a);await rpc('revoke_publication_consent');await expect(rpc('set_publication',[true])).rejects.toThrow('PUBLICATION_NOT_ALLOWED');await identity(null,'anon');expect(await rpc('get_public_profile',[slug])).toBeNull();});
 it('disabled accounts cannot use an otherwise valid identity',async()=>{await identity(a);await rpc('request_account_deletion');expect(await rpc('account_enabled')).toBe(false);await expect(rpc('start_draft')).rejects.toThrow('FORBIDDEN');});
 it("grants administrator access only to active confirmed accounts and audits a single grant", async () => {
  await db.exec("reset role");
  const target = "10000000-0000-4000-8000-000000000004";
  const unconfirmed = "10000000-0000-4000-8000-000000000005";
  await db.query("insert into auth.users(id,email,email_confirmed_at) values ($1,'candidate@example.test',now()),($2,'pending@example.test',null)", [target, unconfirmed]);
  await db.query("update auth.users set email='disabled@example.test' where id=$1",[a]);

  await identity(null,"anon");
  await expect(rpc("grant_administrator",["candidate@example.test"])).rejects.toThrow(/permission denied/);
  await identity(b,"authenticated","aal2");
  await expect(rpc("grant_administrator",["candidate@example.test"])).rejects.toThrow("FORBIDDEN");
  await identity(admin);
  expect(await rpc("is_administrator")).toBe(true);
  for (const email of ["missing@example.test","disabled@example.test"]) {
   expect(await rpc("grant_administrator",[email])).toBe("unavailable");
  }
  expect(await rpc("grant_administrator",["pending@example.test"])).toBe("confirmation_required");
  expect(await rpc("can_resend_administrator_confirmation",["pending@example.test"])).toBe(true);
  for (const email of ["candidate@example.test","missing@example.test","disabled@example.test"]) {
   expect(await rpc("can_resend_administrator_confirmation",[email])).toBe(false);
  }
  await identity(admin);
  expect(await rpc("can_resend_administrator_confirmation",["pending@example.test"])).toBe(true);
  expect(await rpc("grant_administrator",[" CANDIDATE@example.test "])).toBe("granted");
  await identity(admin,"authenticated","aal2");
  expect(await rpc("grant_administrator",["candidate@example.test"])).toBe("already_administrator");
  const audit = await db.query("select actor_user_id,entity_id from public.admin_audit_logs where action='administrator_granted' and actor_user_id=$1 and entity_id=$2",[admin,target]);
  expect(audit.rows).toEqual([{actor_user_id:admin,entity_id:target}]);

  await identity(target);
  expect(await rpc("is_administrator")).toBe(true);
  expect((await db.query("select granted_by from public.user_roles where role='administrator'")).rows).toEqual([{granted_by:admin}]);
  await identity(target,"authenticated","aal2");
  expect(await rpc("is_administrator")).toBe(true);
 });

 it("can provision the first administrator before authenticator enrollment", async () => {
  await db.exec("reset role");
  const target = "10000000-0000-4000-8000-000000000006";
  await db.query("insert into auth.users(id,email,email_confirmed_at) values ($1,'bootstrap@example.test',now())", [target]);
  await db.query("select private.provision_administrator($1,false)", [target]);
  await identity(target);
  expect(await rpc("is_administrator")).toBe(true);
  expect((await db.query("select role from public.user_roles where role='administrator'")).rows).toEqual([{role:"administrator"}]);
 });

});

describe("Administrator profile deletion", () => {
  it.each(["draft", "pending_review", "approved", "rejected", "suspended"])(
    "deletes a %s profile and its revisions while preserving the account",
    async (state) => {
      await identity(b);
      const revisionId = await rpc<string>("start_draft");
      await rpc("save_revision", [revisionId, 1, input(category)]);
      if (state !== "draft") await rpc("submit_revision", [revisionId, true]);
      const { rows: [profile] } = await db.query<{ id: string; slug: string }>(
        "select id, slug from public.provider_profiles where owner_user_id = $1", [b],
      );
      await expect(rpc("admin_delete_provider_profile", [profile.id])).rejects.toThrow("FORBIDDEN");
      await identity(admin);
      if (["approved", "rejected", "suspended"].includes(state)) {
        await rpc("decide_revision", [revisionId, state !== "rejected", true, "Mensagem ao prestador", ""]);
      }
      if (state === "suspended") await rpc("set_suspension", [profile.id, true, "Motivo de teste"]);

      expect(await rpc("admin_delete_provider_profile", [profile.id])).toBe(true);
      expect(await rpc("admin_delete_provider_profile", [profile.id])).toBe(false);
      const audit = await db.query("select actor_user_id from public.admin_audit_logs where entity_id=$1 and action='provider_profile_deleted'", [profile.id]);
      expect(audit.rows).toEqual([{ actor_user_id: admin }]);
      await identity(b);
      expect(await rpc("account_enabled")).toBe(true);
      expect((await db.query("select id from public.provider_revisions where id=$1", [revisionId])).rows).toEqual([]);
      expect(await rpc("get_public_profile", [profile.slug])).toBeNull();
    },
  );

  it("blocks deletion of the administrator's own profile", async () => {
    await identity(admin);
    await rpc("start_draft");
    const result = await db.query<{id: string}>("select id from public.provider_profiles where owner_user_id=$1", [admin]);
    await expect(rpc("admin_delete_provider_profile", [result.rows[0].id])).rejects.toThrow("SELF_MODERATION");
  });
});

describe("Saving and submitting a provider revision together", () => {
  it("keeps the original submission pending if saving fails and rejects stale or unauthorized edits", async () => {
    await identity(b);
    const revisionId = await rpc<string>("start_draft");
    const original = { ...input(category), website_url: " HTTPS://example.test " };
    await rpc("save_and_submit_revision", [revisionId, 1, original, true]);

    const readRevision = async () => (await db.query<{ state: string; version: number; display_name: string; website_url: string }>(
      "select state, version, display_name, website_url from public.provider_revisions where id=$1", [revisionId],
    )).rows[0];
    const pending = await readRevision();
    expect(pending).toMatchObject({
      state: "pending_review", display_name: original.display_name, website_url: "https://example.test",
    });

    const changed = { ...original, display_name: "Nome alterado" };
    await expect(rpc("save_and_submit_revision", [revisionId, pending.version, changed, false]))
      .rejects.toThrow("INCOMPLETE_PROFILE");
    expect(await readRevision()).toEqual(pending);
    await expect(rpc("save_and_submit_revision", [revisionId, pending.version - 1, changed, true]))
      .rejects.toThrow("STALE_REVISION");

    await identity(admin);
    await expect(rpc("save_and_submit_revision", [revisionId, pending.version, changed, true])).rejects.toThrow("FORBIDDEN");
    await identity(b);
    await rpc("save_and_submit_revision", [revisionId, pending.version, changed, true]);
    expect(await readRevision()).toMatchObject({ state: "pending_review", display_name: changed.display_name });
  });
});

describe("Editing a published profile without leaving a draft", () => {
  it("keeps initial drafts optional and creates a new pending version only when submission succeeds", async () => {
    await identity(admin);
    const original = input(category);
    const revisionId = await rpc<string>("start_draft");
    const draftVersion = await rpc<number>("save_initial_profile_draft", [
      revisionId, 1, { ...original, display_name: "", short_description: "", services: [] },
    ]);
    expect(draftVersion).toBe(2);
    await rpc("save_and_submit_revision", [revisionId, draftVersion, original, true]);

    const { rows: [provider] } = await db.query<{ id: string; slug: string }>(
      "select id, slug from public.provider_profiles where owner_user_id=$1", [admin],
    );
    await db.exec("reset role");
    await db.query("insert into public.user_roles(user_id,role) values ($1,'administrator')", [b]);
    await identity(b);
    await rpc("decide_revision", [revisionId, true, true, "", ""]);
    await identity(admin);

    const getRevisions = async () => (await db.query<{ id: string; state: string; version: number; display_name: string }>(
      "select id,state,version,display_name from public.provider_revisions where provider_id=$1 order by created_at", [provider.id],
    )).rows;
    const [published] = await getRevisions();
    const changed = { ...original, display_name: "Alteração do perfil publicado" };

    await expect(rpc("save_initial_profile_draft", [published.id, published.version, changed])).rejects.toThrow("FORBIDDEN");
    await expect(rpc("save_and_submit_revision", [published.id, published.version, changed, false]))
      .rejects.toThrow("INCOMPLETE_PROFILE");
    expect(await getRevisions()).toEqual([published]);

    await rpc("save_and_submit_revision", [published.id, published.version, changed, true]);
    const all = await getRevisions();
    expect(all).toHaveLength(2);
    expect(all).toContainEqual(published);
    expect(all).toContainEqual(expect.objectContaining({ state: "pending_review", display_name: changed.display_name }));
    await expect(rpc("save_and_submit_revision", [published.id, published.version, changed, true]))
      .rejects.toThrow("STALE_REVISION");
    await identity(null, "anon");
    expect((await rpc<{ display_name: string }>("get_public_profile", [provider.slug])).display_name).toBe(original.display_name);
  });
});

describe("Online provider service", () => {
 it("keeps online changes private until approval and copies them into new revisions", async () => {
  await db.exec("reset role");
  const owner = "30000000-0000-4000-8000-000000000099";
  await db.query("insert into auth.users(id,email,email_confirmed_at) values ($1,'online@example.test',now())", [owner]);
  await identity(owner);
  const draft = await rpc<string>("start_draft");
  const profile = (await db.query<{slug:string}>("select slug from public.provider_profiles where owner_user_id=$1", [owner])).rows[0];
  const online = {...input(category), city:"", region:"", serves_online:true};
  await rpc("save_and_submit_revision", [draft,1,online,true]);
  await identity(null,"anon");
  expect(await rpc("get_public_profile",[profile.slug])).toBeNull();
  await identity(admin);
  await rpc("decide_revision",[draft,true,true,"",""]);
  await identity(null,"anon");
  expect((await rpc<{serves_online:boolean}>("get_public_profile",[profile.slug])).serves_online).toBe(true);
  expect((await rpc<{slug:string;serves_online:boolean}[]>("public_directory_index"))
    .find(item=>item.slug===profile.slug)?.serves_online).toBe(true);
  await identity(owner);
  const next = await rpc<string>("start_draft");
  const saved = (await db.query<{serves_online:boolean}>("select serves_online from public.provider_revisions where id=$1",[next])).rows[0];
  expect(saved.serves_online).toBe(true);
  await rpc("save_and_submit_revision",[next,1,{...input(category),serves_online:false},true]);
  await identity(null,"anon");
  expect((await rpc<{serves_online:boolean}>("get_public_profile",[profile.slug])).serves_online).toBe(true);
  await identity(admin);
  await rpc("decide_revision",[next,true,true,"",""]);
  await identity(null,"anon");
  expect((await rpc<{serves_online:boolean}>("get_public_profile",[profile.slug])).serves_online).toBe(false);
 });
});

describe("Service presentations", () => {
 it("keeps a PDF private until approval and preserves it when editing a published service", async () => {
  await db.exec("reset role");
  const owner = "10000000-0000-4000-8000-000000000022";
  await db.query("insert into auth.users(id,email,email_confirmed_at) values ($1,'presentation@example.test',now())", [owner]);
  await identity(owner);
  const draft = await rpc<string>("start_draft");
  const { rows: [profile] } = await db.query<{ slug: string }>("select slug from public.provider_profiles where owner_user_id=$1", [owner]);
  const pdf = await rpc<{ id: string; public_key: string }>("reserve_upload", ["apresentacao.pdf", 1024, "pdf"]);
  const image = await rpc<{ id: string }>("reserve_upload", ["foto.png", 1024, "image"]);
  await identity(null, "service_role");
  await rpc("finalize_upload", [pdf.id, owner, 1024, "application/pdf", "a".repeat(64), true]);
  await rpc("finalize_upload", [image.id, owner, 1024, "image/webp", "a".repeat(64), true]);

  const withPresentation = (assetId: string | null, serviceId?: string) => ({
   ...input(category),
   services: [{ ...input(category).services[0], service_id: serviceId, presentation_asset_id: assetId }],
  });

  await identity(owner);
  await expect(rpc("save_revision", [draft, 1, withPresentation(image.id)])).rejects.toThrow("FILE_OWNERSHIP");
  await rpc("save_revision", [draft, 1, withPresentation(pdf.id)]);
  await rpc("submit_revision", [draft, true]);

  await identity(null, "service_role");
  expect(await rpc("resolve_file", [pdf.public_key, null, "aal1"])).toBeNull();
  expect(await rpc("resolve_file", [pdf.public_key, admin, "aal1"])).toMatchObject({ kind: "pdf" });

  await identity(admin);
  await rpc("decide_revision", [draft, true, true, "", ""]);
  await identity(null, "anon");
  expect(await rpc("get_public_profile", [profile.slug])).toMatchObject({
   services: [{ presentation_key: pdf.public_key }],
  });

  await identity(owner);
  const next = await rpc<string>("start_draft");
  const { rows: [service] } = await db.query<{ service_id: string; presentation_asset_id: string }>(
   "select service_id,presentation_asset_id from public.service_revisions where revision_id=$1", [next],
  );
  expect(service.presentation_asset_id).toBe(pdf.id);
  await rpc("save_revision", [next, 1, withPresentation(null, service.service_id)]);
  await rpc("submit_revision", [next, true]);
  await identity(null, "service_role");
  expect(await rpc("resolve_file", [pdf.public_key, null, "aal1"])).toMatchObject({ kind: "pdf" });
  await identity(admin);
  await rpc("decide_revision", [next, true, true, "", ""]);
  await identity(null, "service_role");
  expect(await rpc("resolve_file", [pdf.public_key, null, "aal1"])).toBeNull();
 });
});

describe('Annual Pix entitlements',()=>{
 it('opens billing explicitly and grants existing accounts seven days from activation', async () => {
  await db.exec('reset role');
  await expect(rpc('reserve_pix_order',[a,'production'])).rejects.toThrow('BILLING_DISABLED');
  const {rows:[account]} = await db.query<{id:string}>(
   "insert into auth.users(id,email_confirmed_at,created_at) values (gen_random_uuid(),now(),now()-interval '30 days') returning id");
  await db.exec("update public.plan_settings set enabled=true where singleton");
  await identity(account.id);
  const trial = await rpc<{ends_at:string;server_now:string}>('my_plan_trial');
  expect(Date.parse(trial.ends_at)-Date.parse(trial.server_now)).toBeGreaterThan(6.99*86_400_000);
 });
 it('anonymous and account owners cannot grant payment access',async()=>{
  await identity(a);
  await expect(rpc('record_pix_status',[a,'processed','accredited',new Date().toISOString(),null,null,'ORDfake'])).rejects.toThrow(/permission denied/);
 });
 it('test payments never grant a paid year and duplicate production events grant only once',async()=>{
  await db.exec('reset role');
  const test = await db.query<{id:string}>("insert into public.plan_pix_orders(user_id,environment,amount) values ($1,'test',50) returning id",[a]);
  const testId=test.rows[0].id;
  await rpc('record_pix_status',[testId,'processed','accredited','2026-12-01T10:00:00Z',null,null,'ORDtest']);
  const unpaid=await db.query<{valid_until:string|null}>('select valid_until from public.plan_pix_orders where id=$1',[testId]);
  expect(unpaid.rows[0].valid_until).toBeNull();
  const reserved=await rpc<{id:string}>('reserve_pix_order',[a,'production']);
  expect((await rpc<{id:string}>('reserve_pix_order',[a,'production'])).id).toBe(reserved.id);
  const paidAt = new Date(Date.now()-10000).toISOString();
  const refundedAt = new Date().toISOString();
  const first=await rpc<{valid_until:string}>('record_pix_status',[reserved.id,'processed','accredited',paidAt,null,null,'ORDlive']);
  const duplicate=await rpc<{valid_until:string}>('record_pix_status',[reserved.id,'processed','accredited',paidAt,null,null,'ORDlive']);
  expect(duplicate.valid_until).toBe(first.valid_until);
  await expect(rpc('reserve_pix_order',[a,'production'])).rejects.toThrow(/PLAN_ACTIVE/);
  await rpc('record_pix_status',[reserved.id,'refunded','refunded',refundedAt,null,null,'ORDlive']);
  await rpc('record_pix_status',[reserved.id,'processed','accredited',paidAt,null,null,'ORDlive']);
  const state=await db.query<{status:string}>('select status from public.plan_pix_orders where id=$1',[reserved.id]);
  expect(state.rows[0].status).toBe('refunded');
 });
 it('removes a refunded year from a renewal and preserves the anonymized financial record on account deletion',async()=>{
  await db.exec('reset role');
  const {rows:[account]} = await db.query<{id:string}>(
   "insert into auth.users(id,email_confirmed_at) values (gen_random_uuid(),now()) returning id");
  const {rows:[previous]} = await db.query<{id:string}>(
   "insert into public.plan_pix_orders (user_id,environment,amount,merchant_key) values ($1,'production',29.90,'legacy') returning id",[account.id]);
  await rpc('record_pix_status',[previous.id,'processed','accredited','2024-01-15T12:00:00Z',null,null,'ORDprevious']);
  const {rows:[renewal]} = await db.query<{id:string}>(
   "insert into public.plan_pix_orders (user_id,environment,amount,merchant_key) values ($1,'production',29.90,'church') returning id",[account.id]);
  await expect(rpc('record_pix_status',[renewal.id,'processed','accredited','2025-01-01T12:00:00Z',null,null,'ORDrenewal','legacy']))
   .rejects.toThrow('PIX_ORDER_MISMATCH');
  const args=[renewal.id,'processed','accredited','2025-01-01T12:00:00Z',null,null,'ORDrenewal','church'];
  const recorded=await rpc<{valid_until:string}>('record_pix_status',args);
  expect(new Date(recorded.valid_until).toISOString()).toBe('2026-01-15T12:00:00.000Z');
  await rpc('record_pix_status',[previous.id,'refunded','refunded','2025-01-10T12:00:00Z',null,null,'ORDprevious']);
  const {rows:[updated]} = await db.query<{valid_until:Date}>("select valid_until from public.plan_pix_orders where id=$1",[renewal.id]);
  expect(new Date(updated.valid_until).toISOString()).toBe('2026-01-01T12:00:00.000Z');
  await db.query("delete from auth.users where id=$1",[account.id]);
  const {rows:[detached]} = await db.query<{detached_at:Date}>("select * from public.plan_pix_orders where id=$1",[renewal.id]);
  expect(detached).toMatchObject({user_id:null,guest_email:null,guest_token_hash:null,qr_code:null,valid_until:null,order_id:'ORDrenewal',merchant_key:'church'});
  expect(detached.detached_at).not.toBeNull();
 });
 it('leases pending items for reconciliation and frees the reservation after confirmed cancellation',async()=>{
  await db.exec('reset role');
  const {rows:[account]} = await db.query<{id:string}>(
   "insert into auth.users(id,email_confirmed_at) values (gen_random_uuid(),now()) returning id");
  const pending=await rpc<{id:string}>('reserve_pix_order',[account.id,'production','legacy']);
  const release=await rpc<{enabled:boolean;missing_merchants:string[]}>('pix_release_status',[['church']]);
  expect(release).toMatchObject({enabled:true,missing_merchants:['legacy']});
  const first=await db.query<{id:string}>("select id from public.take_pix_reconciliation('production')");
  expect(first.rows.some(row=>row.id===pending.id)).toBe(true);
  const second=await db.query<{id:string}>("select id from public.take_pix_reconciliation('production')");
  expect(second.rows.some(row=>row.id===pending.id)).toBe(false);
  await rpc('record_pix_status',[pending.id,'canceled','canceled_transaction',new Date().toISOString(),null,null,'ORDcancel']);
  const replacement=await rpc<{id:string;merchant_key:string}>('reserve_pix_order',[account.id,'production','church']);
  expect(replacement.id).not.toBe(pending.id);
  expect(replacement.merchant_key).toBe('church');
 });
});

it('enforces the city limit in the database even for a direct authenticated save', async () => {
 await db.exec('reset role');
 const {rows:[account]} = await db.query<{id:string}>(
  "insert into auth.users(id,email_confirmed_at) values (gen_random_uuid(),now()) returning id");
 await identity(account.id);
 const draft=await rpc<string>('start_draft');
 const service_areas=Array.from({length:31},(_,index)=>({country:'BR',region:'SP',city:`Cidade ${index}`}));
 await expect(rpc('save_revision',[draft,1,{...input(category),service_areas}])).rejects.toThrow('SERVICE_AREA_LIMIT');
 expect(await rpc('save_revision',[draft,1,{...input(category),service_areas:service_areas.slice(0,30)}])).toBe(2);
});

describe('Pay before registration',()=>{
 const hash='a'.repeat(64),clientHash='b'.repeat(64);let purchase:string;
 it('reserves an anonymous checkout once and locks its email',async()=>{
  await db.exec('reset role');
  const o=await rpc<{id:string}>('reserve_guest_pix',['owner@example.test',hash,clientHash,'production']);purchase=o.id;
  expect((await rpc<{id:string}>('reserve_guest_pix',['owner@example.test',hash,clientHash,'production'])).id).toBe(purchase);
  await expect(rpc('reserve_guest_pix',['other@example.test',hash,clientHash,'production'])).rejects.toThrow(/CHECKOUT_EMAIL_LOCKED/);
 });
 it('does not expose guest orders or allow anonymous reservation through public RPC',async()=>{
  await identity(null,'anon');await expect(rpc('reserve_guest_pix',['owner@example.test',hash,clientHash,'production'])).rejects.toThrow(/permission denied/);
  await expect(db.query('select * from public.plan_pix_orders')).rejects.toThrow(/permission denied/);
 });
 it('only a confirmed owner of the checkout email can attach the annual payment',async()=>{
  await db.exec('reset role');
  await rpc('record_pix_status',[purchase,'processed','accredited','2026-12-01T14:00:00Z',null,null,'ORDguest']);
  const owner='10000000-0000-4000-8000-000000000090',stranger='10000000-0000-4000-8000-000000000091';
  await db.query("insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values ($1,'owner@example.test',null,'{}'),($2,'stranger@example.test',now(),'{}')",[owner,stranger]);
  await identity(stranger);expect(await rpc('claim_paid_plan')).toBe(0);
  await identity(owner);await expect(rpc('claim_paid_plan')).rejects.toThrow(/CONFIRM_EMAIL|ACCOUNT_DISABLED/);
  await db.exec('reset role');await db.query('update auth.users set email_confirmed_at=now() where id=$1',[owner]);
  await identity(owner);expect(await rpc('claim_paid_plan')).toBe(1);expect(await rpc('claim_paid_plan')).toBe(0);
  const {rows}=await db.query<{user_id:string;guest_token_hash:string|null}>('select user_id,guest_token_hash from public.plan_pix_orders where id=$1',[purchase]);
  expect(rows[0].user_id).toBe(owner);expect(rows[0].guest_token_hash).toBeNull();
 });
});
