"use client";
import { createClient } from "@supabase/supabase-js";
import { ImageUpload, ProfileImagePreview, ServicePhotoCarousel, type ProfileImageAsset } from "./profile-images";
import imageStyles from "./profile-images.module.css";
import { backendPublicEnv } from "@/lib/env";
import { imageMaxBytes, imageMimeTypes } from "@/lib/storage/images";
import { ServiceLocation } from "./service-location";
import { normalizeState } from "@/lib/location/brazil";
import { useEffect, useId, useRef, useState } from "react";
import { saveAndSubmitProfile, saveInitialProfileDraft } from "@/features/providers/actions";
import { changedProfileFields } from "@/lib/validation/profile-changes";
import { ProfileDialog } from "./profile-dialog";
import { profileFieldErrors } from "@/lib/validation/profile-errors";
import { profileDraftSchema, profileSchema, type ProfileInput } from "@/lib/validation/schemas";
type ImageSlot = "avatar" | "logo";
type UploadStatus = { slot: string; message: string; error?: boolean };
const maxServicePhotos = 8;

async function uploadRequest(path: string, body: object, fallback: string) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error ?? fallback);
  return result;
}
function editableProfile(initial: ProfileInput): ProfileInput {
  const region = normalizeState(initial.region);
  const cities = [...new Set([initial.city, ...initial.service_areas.map(area => area.city)]
    .map(city => city.trim()).filter(Boolean))];
  return {
    ...initial, documents: initial.documents.filter(doc => doc.kind !== "presentation"),
    country: "BR", region, city: cities[0] || "",
    service_areas: cities.slice(1).map(city => ({ city, region, country: "BR" })),
    instagram_username: initial.instagram_username || "",
    public_phone: initial.public_phone || initial.public_whatsapp,
  };
}

export function ProfileEditor({ id, version, initial, categories, assets, underReview, autoOpen, published, approved, allowDraft }: {
  id: string; version: number; initial: ProfileInput; categories: { id: string; name: string; is_active: boolean }[];
  assets: ProfileImageAsset[]; underReview: boolean; autoOpen: boolean; published: boolean; approved: boolean; allowDraft: boolean;
}) {
 const [baseline, setBaseline] = useState(() => ({ id, data: editableProfile(initial), version }));
 const [data, setData] = useState(baseline.data);
 const [hasPendingCity, setHasPendingCity] = useState(false);
 const [locationKey, setLocationKey] = useState(0);
 const [message, setMessage] = useState("");
 const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
 const [busy, setBusy] = useState(false);
 const [consent, setConsent] = useState(false);
 const [files, setFiles] = useState(assets);
 const [uploadStatus, setUploadStatus] = useState<UploadStatus | null>(null);
 const [sent, setSent] = useState(false);
 const [draftSaved, setDraftSaved] = useState(false);
 const formId = useId();
 const changedFields = changedProfileFields(baseline.data, data);
 const changes = [...changedFields];
 if (consent && !published) changes.push("Autorização de publicação");
 if (hasPendingCity) changes.push("Cidade digitada ainda não adicionada");

 function resetForm(profile: ProfileInput) {
   setData(profile);
   setConsent(false);
   setHasPendingCity(false);
   setLocationKey(key => key + 1);
   setMessage("");
   setFieldErrors({});
   setUploadStatus(null);
 }

 function startEditing() {
   const next = { id, data: editableProfile(initial), version };
   setBaseline(next);
   setSent(false);
   setDraftSaved(false);
   resetForm(next.data);
 }

 const formRef=useRef<HTMLFormElement>(null);
 useEffect(()=>{if(!busy&&Object.keys(fieldErrors).length){const control=formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');control?.focus();control?.scrollIntoView({block:'center',behavior:'smooth'});}},[fieldErrors,busy]);
 const error=(path:string)=>fieldErrors[path]?<span id={`error-${path}`} className="field-error" role="alert">{fieldErrors[path]}</span>:null;
 const bind=(path:string)=>({name:path,'aria-invalid':!!fieldErrors[path],'aria-describedby':fieldErrors[path]?`error-${path}`:undefined});
 const set=(key:keyof ProfileInput,value:unknown)=>setData(d=>({...d,[key]:value}));
 const service=(i:number,key:string,value:unknown)=>setData(d=>({...d,services:d.services.map((s,n)=>n===i?{...s,[key]:value}:s)}));
 async function save(asDraft = false) {
   if (busy || (asDraft && !allowDraft) || (published && changes.length === 0)) return;
   setMessage("");
   const input = { ...data, public_whatsapp: data.public_phone };
   const parsed = (asDraft ? profileDraftSchema : profileSchema).safeParse(input);
   const errors = parsed.success ? {} : profileFieldErrors(parsed.error.issues);
   if (hasPendingCity) errors.city = "Clique em “Adicionar cidade” para incluir a cidade digitada.";
   if (!asDraft) {
     if (!hasPendingCity && !data.city && !data.service_areas.length) errors.city = "Adicione pelo menos uma cidade onde você atende.";
     if (!data.region) errors.region = "Selecione o estado onde você atende.";
     if (!data.public_phone && !data.public_email) errors.public_phone = "Informe um número de contato ou um e-mail.";
     if (!data.services.some(service => service.is_active)) errors.services = "Adicione pelo menos um serviço ativo.";
     if (!consent) errors.consent = "Marque a caixa para autorizar a publicação e enviar o perfil para revisão.";
   }
   setFieldErrors(errors);
   if (Object.keys(errors).length) return;

   setBusy(true);
   try {
     const result = asDraft
       ? await saveInitialProfileDraft(baseline.id, baseline.version, input)
       : await saveAndSubmitProfile(baseline.id, baseline.version, input, consent);
     if ("error" in result) {
       if (result.fieldErrors) setFieldErrors(result.fieldErrors);
       else setMessage(result.error ?? "Não foi possível salvar o perfil.");
       return;
     }
     setBaseline({ id, data, version });
     setConsent(false);
     setDraftSaved(asDraft);
     setSent(!asDraft);
     formRef.current?.closest("dialog")?.close();
   } catch {
     setMessage("Não foi possível salvar o perfil. Seus dados continuam no formulário. Tente novamente.");
   } finally {
     setBusy(false);
   }
 }
 async function uploadImages(slot: string, selected: File[], maxFiles: number, attach: (id: string) => void) {
   if (busy || maxFiles < 1) return;
   if (selected.length > maxFiles) {
     setUploadStatus({ slot, message: `Você pode adicionar mais ${maxFiles} ${maxFiles === 1 ? "foto" : "fotos"}.`, error: true });
     return;
   }
   setBusy(true);
   setUploadStatus({ slot, message: "Enviando imagens…" });
   try {
     const env = backendPublicEnv();
     if (!env) throw new Error("O armazenamento não está configurado neste ambiente.");
     const storage = createClient(env.url, env.key, {
       auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
     }).storage.from("quarantine");

     for (const file of selected) {
       const fallbackTypes: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
       const type = file.type || fallbackTypes[file.name.split(".").pop()?.toLowerCase() ?? ""];
       if (!imageMimeTypes.some(mime => mime === type)) throw new Error("Escolha uma imagem JPG, PNG ou WebP.");
       if (!file.size || file.size > imageMaxBytes) throw new Error("Escolha uma imagem de até 5 MB.");
       const image = file.type === type ? file : new File([file], file.name, { type });
       const reservation = await uploadRequest("/api/uploads", {
         name: file.name.slice(0, 120), size: file.size, type,
       }, "Não foi possível preparar o envio da imagem.");

       const { error: transferError } = await storage.uploadToSignedUrl(reservation.path, reservation.token, image);
       if (transferError) throw new Error("Não foi possível transferir a imagem. Tente novamente.");
       const { asset } = await uploadRequest("/api/uploads/finalizar", { id: reservation.id },
         "Não foi possível validar a imagem. Tente novamente.");
       setFiles(current => [...current, asset]);
       attach(asset.id);
     }
     setUploadStatus({ slot, message: selected.length === 1 ? "Imagem adicionada." : "Imagens adicionadas." });
   } catch (error) {
     setUploadStatus({ slot, error: true, message: error instanceof Error ? error.message : "Falha no envio da imagem." });
   } finally {
     setBusy(false);
   }
 }

 const statusFor = (slot: string) => uploadStatus?.slot === slot ? uploadStatus : undefined;

 function setProfileImage(kind: ImageSlot, assetId?: string) {
   setData(current => ({
     ...current,
     documents: [
       ...current.documents.filter(item => item.kind !== kind),
       ...(assetId ? [{ kind, asset_id: assetId }] : []),
     ],
   }));
 }

 function appendServicePhoto(index: number, assetId: string) {
   setData(current => ({
     ...current,
     services: current.services.map((entry, position) => position === index
       ? { ...entry, photos: [...entry.photos, { asset_id: assetId, alt_text: "" }] }
       : entry),
   }));
 }

 return <ProfileDialog autoOpen={autoOpen} published={published} approved={approved} draftSaved={draftSaved} underReview={sent || underReview} changes={changes}
   busy={busy} formId={formId} onOpen={startEditing} onDiscard={() => resetForm(baseline.data)}>
   <div className="editor">
   {sent && <p className="notice success" role="status">Perfil enviado para revisão.</p>}
   <form id={formId} ref={formRef} noValidate onSubmit={e=>{e.preventDefault();if(!busy)void save();}}><fieldset disabled={busy} style={{border:0,padding:0,margin:0}}><section><h2>Sobre você e seu negócio</h2><div className="form-grid"><label className="field">Tipo de perfil<select value={data.provider_type} {...bind("provider_type")} onChange={e=>set('provider_type',e.target.value)}><option value="individual">Profissional autônomo</option><option value="business">Empresa</option></select>{error("provider_type")}</label><label className="field">Nome exibido<input required value={data.display_name} {...bind("display_name")} maxLength={100} onChange={e=>set('display_name',e.target.value)}/>{error("display_name")}</label><label className="field">Nome profissional<input value={data.professional_name} {...bind("professional_name")} onChange={e=>set('professional_name',e.target.value)}/>{error("professional_name")}</label><label className="field">Nome da empresa<input value={data.business_name} {...bind("business_name")} onChange={e=>set('business_name',e.target.value)}/>{error("business_name")}</label></div><label className="field">Descrição curta<textarea required minLength={10} maxLength={240} value={data.short_description} {...bind("short_description")} onChange={e=>set('short_description',e.target.value)} />{error("short_description")}</label><label className="field">Apresentação detalhada<textarea maxLength={5000} value={data.full_description} {...bind("full_description")} onChange={e=>set('full_description',e.target.value)}/>{error("full_description")}</label></section>
 <section><h2>Contatos públicos</h2><p>Esses dados ficarão visíveis a qualquer visitante após a aprovação. Use contatos profissionais.</p><div className="form-grid"><label className="field">E-mail<input type="email" value={data.public_email} {...bind("public_email")} onChange={e=>set('public_email',e.target.value)}/>{error("public_email")}</label><label className="field">Site<input type="url" placeholder="https://" value={data.website_url} {...bind("website_url")} onChange={e=>set('website_url',e.target.value)}/>{error("website_url")}</label><label className="field">Número de contato<input type="tel" value={data.public_phone} {...bind("public_phone")} onChange={e=>setData(d=>({...d,public_phone:e.target.value,public_whatsapp:d.public_whatsapp?e.target.value:''}))}/>{error("public_phone")}</label><p className="fine">Esse número será usado no botão do WhatsApp do seu perfil.</p><label className="field">Instagram<input placeholder="@seuusuario" maxLength={31} value={data.instagram_username||''} {...bind("instagram_username")} onChange={e=>set('instagram_username',e.target.value)}/>{error("instagram_username")}</label></div></section>
 <section><h2>Onde você atende</h2><ServiceLocation key={locationKey} region={data.region} cities={[data.city,...data.service_areas.map(area=>area.city)].filter(Boolean)} onChange={(region,cities)=>setData(d=>({...d,country:'BR',region,city:cities[0]||'',service_areas:cities.slice(1).map(city=>({city,region,country:'BR'}))}))} onPendingChange={setHasPendingCity} errors={fieldErrors}/></section>
 <section>
   <h2>Imagens do perfil</h2>
   <p>JPG, PNG ou WebP, até 5 MB por imagem.</p>
   <div className={`form-grid ${imageStyles.profileSlots}`}>
     {([{ kind: "avatar", title: "Foto de perfil" }, { kind: "logo", title: "Logo da empresa" }] as const).map(({ kind, title }) => {
       const imageId = data.documents.find(item => item.kind === kind)?.asset_id;
       const asset = files.find(file => file.id === imageId);
       return (
         <div className={imageStyles.slot} key={kind}>
           <h3>{title}</h3>
           {asset && <ProfileImagePreview asset={asset} label={title} />}
           <div className="actions">
             <ImageUpload label={asset ? "Trocar imagem" : "Adicionar imagem"} status={statusFor(kind)}
               onFiles={selected => void uploadImages(kind, selected, 1, id => setProfileImage(kind, id))} />
             {imageId && <button type="button" className="subtle-button" onClick={() => {
               setProfileImage(kind);
               setUploadStatus(null);
             }}>Remover</button>}
           </div>
         </div>
       );
     })}
   </div>
 </section>
 <section><h2>Seus serviços</h2><div tabIndex={-1} {...bind("services")}>{error("services")}</div>{!categories.length&&<p className="notice">A administração ainda precisa cadastrar as categorias de serviços.</p>}{data.services.map((s,i)=><div className="service-editor" key={s.service_id||i}><label className="field">Nome do serviço<input required value={s.title} {...bind(`services.${i}.title`)} minLength={2} maxLength={120} onChange={e=>service(i,'title',e.target.value)}/>{error(`services.${i}.title`)}</label><label className="field">Descrição<textarea required value={s.description} {...bind(`services.${i}.description`)} minLength={10} maxLength={5000} onChange={e=>service(i,'description',e.target.value)}/>{error(`services.${i}.description`)}</label><label className="field">Categoria<select required value={s.category_id} {...bind(`services.${i}.category_id`)} onChange={e=>service(i,'category_id',e.target.value)}><option value="">Selecione</option>{categories.filter(c=>c.is_active||c.id===s.category_id).map(c=><option key={c.id} value={c.id}>{c.name}{!c.is_active?' (desativada)':''}</option>)}</select>{error(`services.${i}.category_id`)}</label><label className="check"><input type="checkbox" checked={s.is_active} onChange={e=>service(i,'is_active',e.target.checked)}/>Serviço ativo nesta versão</label>
 <ImageUpload label="Adicionar fotos do serviço" multiple disabled={s.photos.length >= maxServicePhotos}
   status={statusFor(`service-${i}`)}
   onFiles={selected => void uploadImages(`service-${i}`, selected, maxServicePhotos - s.photos.length, id => appendServicePhoto(i, id))} />
 {s.photos.length >= maxServicePhotos && <p className="fine">Limite de 8 fotos atingido.</p>}
 <ServicePhotoCarousel photos={s.photos} assets={files} onChange={photos => service(i, "photos", photos)} />
 <div className="actions" style={{marginTop:16}}><button type="button" className="subtle-button" onClick={()=>{setUploadStatus(null);set('services',data.services.filter((_,n)=>n!==i));}}>Excluir serviço desta versão</button>{i>0&&<button type="button" className="subtle-button" onClick={()=>{setUploadStatus(null);const list=[...data.services];[list[i-1],list[i]]=[list[i],list[i-1]];set('services',list);}}>Mover serviço antes</button>}</div></div>)}<button type="button" className="button secondary" style={{marginTop:20}} disabled={data.services.length>=20} onClick={()=>set('services',[...data.services,{title:'',description:'',category_id:'',is_active:true,photos:[]}])}>Adicionar serviço</button></section>
 <section>
   <h2>Publicação e revisão</h2>
   <div className="check">
     <input id="publication-consent" type="checkbox" {...bind("consent")} checked={consent}
       onChange={event => {
         const checked = event.target.checked;
         setConsent(checked);
         if (checked && fieldErrors.consent) setFieldErrors(current => {
           const next = { ...current };
           delete next.consent;
           return next;
         });
       }} />
     <div>
       <label htmlFor="publication-consent">
         Autorizo publicar meu vínculo com o HUB da Fé e os dados deste perfil no catálogo público.
       </label>
       {error("consent")}
     </div>
   </div>
   <div role="status" aria-live="polite">{message && <p className="notice error">{message}</p>}</div>
   <div className="actions">
     {allowDraft && <button type="button" className="button secondary" onClick={() => void save(true)}>Salvar rascunho</button>}
     <button className="primary" type="submit" disabled={published && changes.length === 0}>
       {busy ? "Enviando…" : "Salvar e enviar para revisão"}
     </button>
   </div>
 </section></fieldset></form></div></ProfileDialog>;
}
