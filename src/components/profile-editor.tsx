"use client";
import { createClient } from "@supabase/supabase-js";
import { AsYouType, parsePhoneNumberFromString } from "libphonenumber-js/max";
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
import { profileFieldErrors, profileSubmissionErrors } from "@/lib/validation/profile-errors";
import { profileDraftSchema, profileSchema, type ProfileInput } from "@/lib/validation/schemas";
type EditorAsset = ProfileImageAsset & { original_name?: string };

type ImageSlot = "avatar" | "logo";
type UploadStatus = { slot: string; message: string; error?: boolean };
const maxServicePhotos = 8;

function formatBrazilianContact(value: string) {
  const trimmed = value.trim();
  if (trimmed.startsWith("+")) {
    const parsed = parsePhoneNumberFromString(trimmed);
    if (parsed?.country !== "BR") return trimmed;
    return new AsYouType("BR").input(parsed.nationalNumber);
  }
  return new AsYouType("BR").input(trimmed.replace(/\D/g, "").slice(0, 11));
}

function formatInstagramHandle(value: string) {
  const handle = value.replace(/^@+/, "");
  return handle ? `@${handle}` : value.startsWith("@") ? "@" : "";
}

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
    ...initial, serves_online: initial.serves_online ?? false, documents: initial.documents.filter(doc => doc.kind !== "presentation"),
    country: "BR", region, city: cities[0] || "",
    service_areas: cities.slice(1).map(city => ({ city, region, country: "BR" })),
    full_description: initial.full_description || initial.short_description,
    instagram_username: formatInstagramHandle(initial.instagram_username || ""),
    public_phone: formatBrazilianContact(initial.public_phone || initial.public_whatsapp),
  };
}

export function ProfileEditor({ profileId, id, version, initial, categories, assets, underReview, autoOpen, published, approved, allowDraft }: {
  profileId: string; id: string; version: number; initial: ProfileInput; categories: { id: string; name: string; is_active: boolean }[];
  assets: EditorAsset[]; underReview: boolean; autoOpen: boolean; published: boolean; approved: boolean; allowDraft: boolean;
}) {
 const [baseline, setBaseline] = useState(() => ({ id, data: editableProfile(initial), version }));
 const [data, setData] = useState(baseline.data);
 const [hasPendingCity, setHasPendingCity] = useState(false);
 const [locationKey, setLocationKey] = useState(0);
 const [message, setMessage] = useState("");
 const [validationMode, setValidationMode] = useState<"draft" | "submit" | null>(null);
 const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
 const [busy, setBusy] = useState(false);
 const [consent, setConsent] = useState(false);
 const [files, setFiles] = useState(assets);
 const [uploadStatus, setUploadStatus] = useState<UploadStatus | null>(null);
 const [sent, setSent] = useState(false);
 const [draftSaved, setDraftSaved] = useState(false);
 const formId = useId();
 const formRef = useRef<HTMLFormElement>(null);
 const focusInvalid = useRef(false);
 const input = { ...data, public_whatsapp: data.public_phone };
 const fieldErrors = validationMode
   ? { ...serverErrors, ...validateProfile(input, validationMode === "draft", consent, hasPendingCity) }
   : serverErrors;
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
   setValidationMode(null);
   setServerErrors({});
   setUploadStatus(null);
 }

 function startEditing() {
   const next = baseline.id === id && baseline.version > version
     ? baseline
     : { id, data: editableProfile(initial), version };
   setBaseline(next);
   setSent(false);
   setDraftSaved(false);
   resetForm(next.data);
 }

 useEffect(() => {
   if (busy || !focusInvalid.current) return;
   focusInvalid.current = false;
   const control = formRef.current?.querySelector<HTMLElement>(':is([aria-invalid="true"], [data-field-error]):not(:disabled)');
   control?.focus({ preventScroll: true });
   control?.scrollIntoView({ block: "center" });
 });

 function clearServerErrors(...paths: string[]) {
   setServerErrors(current => Object.fromEntries(Object.entries(current)
     .filter(([path]) => !paths.some(key => path === key || path.startsWith(`${key}.`)))));
 }

 function validateProfile(input: ProfileInput, asDraft: boolean, consent: boolean, hasPendingCity: boolean) {
   const parsed = (asDraft ? profileDraftSchema : profileSchema).safeParse(input);
   const errors = parsed.success ? {} : profileFieldErrors(parsed.error.issues, input);
   if (!asDraft) Object.assign(errors, profileSubmissionErrors(input, consent));
   if (hasPendingCity) errors.city = "Clique em “Adicionar cidade” para incluir a cidade digitada.";
   input.services.forEach(({ service_id, category_id }, index) => {
     const previous = service_id && baseline.data.services.find(entry => entry.service_id === service_id);
     if (previous && previous.category_id === category_id) return;
     const category = categories.find(item => item.id === category_id);
     if (category && !category.is_active) errors[`services.${index}.category_id`] = "Selecione uma categoria ativa.";
   });
   return errors;
 }

 const error=(path:string)=>fieldErrors[path]?<span id={`error-${path}`} className="field-error" role="alert">{fieldErrors[path]}</span>:null;
 const bind=(path:string)=>({name:path,'aria-invalid':!!fieldErrors[path],'aria-describedby':fieldErrors[path]?`error-${path}`:undefined});
 function set<K extends keyof ProfileInput>(key: K, value: ProfileInput[K]) {
   clearServerErrors(key);
   setData(current => ({ ...current, [key]: value }));
 }

 function service<K extends keyof ProfileInput["services"][number]>(
   index: number, key: K, value: ProfileInput["services"][number][K],
 ) {
   clearServerErrors(`services.${index}.${key}`);
   setData(current => ({
     ...current,
     services: current.services.map((entry, position) => position === index ? { ...entry, [key]: value } : entry),
   }));
 }

 async function save(asDraft = false) {
   if (busy || (asDraft && !allowDraft) || (published && changes.length === 0)) return;
   setMessage("");
   const errors = validateProfile(input, asDraft, consent, hasPendingCity);
   setServerErrors({});
   if (Object.keys(errors).length) {
     focusInvalid.current = true;
     setValidationMode(asDraft ? "draft" : "submit");
     return;
   }

   setValidationMode(null);
   setBusy(true);
   try {
     const result = asDraft
       ? await saveInitialProfileDraft(baseline.id, baseline.version, input)
       : await saveAndSubmitProfile(baseline.id, baseline.version, input, consent);
     if ("error" in result) {
       if (result.fieldErrors) {
         focusInvalid.current = true;
         setValidationMode(asDraft ? "draft" : "submit");
         setServerErrors(result.fieldErrors);
       }
       else setMessage(result.error ?? "Não foi possível salvar o perfil.");
       return;
     }
     const savedVersion = "version" in result && typeof result.version === "number" ? result.version : baseline.version;
     setBaseline({ id: baseline.id, data, version: savedVersion });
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
 async function uploadFiles(slot: string, selected: File[], maxFiles: number, attach: (id: string) => void, pdf = false) {
   if (busy || maxFiles < 1) return;
   if (selected.length > maxFiles) {
     setUploadStatus({ slot, message: `Você pode adicionar mais ${maxFiles} ${maxFiles === 1 ? "foto" : "fotos"}.`, error: true });
     return;
   }
   setBusy(true);
   setUploadStatus({ slot, message: pdf ? "Enviando PDF…" : "Enviando imagens…" });
   try {
     const env = backendPublicEnv();
     if (!env) throw new Error("O armazenamento não está configurado neste ambiente.");
     const storage = createClient(env.url, env.key, {
       auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
     }).storage.from("quarantine");

     for (const file of selected) {
       const fallbackTypes: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf" };
       const type = !file.type || file.type === "application/octet-stream" || file.type === "image/jpg"
         ? fallbackTypes[file.name.split(".").pop()?.toLowerCase() ?? ""]
         : file.type;
       if (pdf ? type !== "application/pdf" : !imageMimeTypes.some(mime => mime === type)) {
         throw new Error(pdf ? "Escolha um arquivo PDF." : "Escolha uma imagem JPG, PNG ou WebP.");
       }
       if (!file.size || file.size > (pdf ? 3 * 1024 * 1024 : imageMaxBytes)) {
         throw new Error(pdf ? "Escolha um PDF de até 3 MB." : "Escolha uma imagem de até 5 MB.");
       }
       const upload = file.type === type ? file : new File([file], file.name, { type });
       const reservation = await uploadRequest("/api/uploads", {
         profileId, name: file.name.slice(0, 120), size: file.size, type,
       }, "Não foi possível preparar o envio do arquivo.");

       const { error: transferError } = await storage.uploadToSignedUrl(reservation.path, reservation.token, upload);
       if (transferError) throw new Error("Não foi possível transferir o arquivo. Tente novamente.");
       const { asset } = await uploadRequest("/api/uploads/finalizar", { id: reservation.id },
         "Não foi possível validar o arquivo. Tente novamente.");
       setFiles(current => [...current, asset]);
       attach(asset.id);
     }
     setUploadStatus({ slot, message: pdf ? "PDF anexado." : selected.length === 1 ? "Imagem adicionada." : "Imagens adicionadas." });
   } catch (error) {
     setUploadStatus({ slot, error: true, message: error instanceof Error ? error.message : "Falha no envio do arquivo." });
   } finally {
     setBusy(false);
   }
 }

 const statusFor = (slot: string) => uploadStatus?.slot === slot ? uploadStatus : undefined;

 function setProfileImage(kind: ImageSlot, assetId?: string) {
   clearServerErrors("documents");
   setData(current => ({
     ...current,
     documents: [
       ...current.documents.filter(item => item.kind !== kind),
       ...(assetId ? [{ kind, asset_id: assetId }] : []),
     ],
   }));
 }

 function appendServicePhoto(index: number, assetId: string) {
   clearServerErrors(`services.${index}.photos`);
   setData(current => ({
     ...current,
     services: current.services.map((entry, position) => position === index
       ? { ...entry, photos: [...entry.photos, { asset_id: assetId, alt_text: "" }] }
       : entry),
   }));
 }

 return (
   <ProfileDialog autoOpen={autoOpen} published={published} approved={approved}
     draftSaved={draftSaved} underReview={sent || underReview} changes={changes}
     busy={busy} formId={formId} onOpen={startEditing} onDiscard={() => resetForm(baseline.data)}>
     <div className="editor">
       {sent && <p className="notice success" role="status">Perfil enviado para revisão.</p>}
       <form id={formId} ref={formRef} noValidate onSubmit={event => {
         event.preventDefault();
         void save();
       }}>
         <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
           <section>
             <h2>Sobre você e seu negócio</h2>
             <div className="form-grid">
               <label className="field">Tipo de perfil
                 <select value={data.provider_type} {...bind("provider_type")}
                   onChange={event => set("provider_type", event.target.value === "business" ? "business" : "individual")}>
                   <option value="individual">Profissional autônomo</option>
                   <option value="business">Empresa</option>
                 </select>
                 {error("provider_type")}
               </label>
               <label className="field">Nome exibido
                 <input required value={data.display_name} {...bind("display_name")} maxLength={100}
                   onChange={event => set("display_name", event.target.value)} />
                 {error("display_name")}
               </label>
               <label className="field">Nome profissional
                 <input value={data.professional_name} {...bind("professional_name")}
                   onChange={event => set("professional_name", event.target.value)} />
                 {error("professional_name")}
               </label>
               <label className="field">Nome da empresa
                 <input value={data.business_name} {...bind("business_name")}
                   onChange={event => set("business_name", event.target.value)} />
                 {error("business_name")}
               </label>
             </div>
             <label className="field">Descrição
               <textarea required minLength={10} maxLength={5000} value={data.full_description}
                 {...bind("short_description")} onChange={event => {
                   const description = event.target.value;
                   const summary = Array.from(description.trim()).slice(0, 120).join("");
                   clearServerErrors("short_description", "full_description");
                   setData(current => ({ ...current, short_description: summary, full_description: description }));
                 }} />
               {error("short_description")}
             </label>
           </section>
           <section>
             <h2>Contatos públicos</h2>
             <p>Esses dados ficarão visíveis a qualquer visitante após a aprovação. Use contatos profissionais.</p>
             <div className="form-grid">
               <label className="field">E-mail
                 <input type="email" value={data.public_email} {...bind("public_email")}
                   onChange={event => {
                     const email = event.target.value;
                     clearServerErrors("public_email", "public_phone");
                     setData(current => ({ ...current, public_email: email }));
                   }} />
                 {error("public_email")}
               </label>
               <label className="field">Site
                 <input type="text" inputMode="url" autoComplete="url" placeholder="exemplo.com.br"
                   value={data.website_url} {...bind("website_url")}
                   onChange={event => set("website_url", event.target.value)}
                   onBlur={event => {
                     const value = event.target.value.trim();
                     if (value && !/^[a-z][a-z0-9+.-]*:/i.test(value)) {
                       set("website_url", `https://${value}`);
                     }
                   }} />
                 {error("website_url")}
               </label>
               <label className="field">Número de contato
                 <input type="tel" inputMode="tel" autoComplete="tel-national" maxLength={15}
                   value={data.public_phone} {...bind("public_phone")} onChange={event => {
                   const phone = formatBrazilianContact(event.target.value);
                   clearServerErrors("public_phone");
                   setData(current => ({
                     ...current, public_phone: phone, public_whatsapp: current.public_whatsapp ? phone : "",
                   }));
                 }} />
                 {error("public_phone")}
               </label>
               <p className="fine">Esse número será usado no botão do WhatsApp do seu perfil.</p>
               <label className="field">Instagram
                 <input placeholder="@seuusuario" maxLength={31} value={data.instagram_username || ""}
                   {...bind("instagram_username")} onChange={event => {
                     const field = event.currentTarget;
                     const needsPrefix = field.value.length > 0 && !field.value.startsWith("@");
                     const caret = (field.selectionStart ?? field.value.length) + (needsPrefix ? 1 : 0);
                     set("instagram_username", formatInstagramHandle(field.value));
                     requestAnimationFrame(() => field.setSelectionRange(caret, caret));
                   }} />
                 {error("instagram_username")}
               </label>
             </div>
           </section>
           <section>
             <h2>Onde você atende</h2>
             <div className="online-service-field">
               <div>
                 <span id="online-service-label">Atendimento online</span>
                 <p id="online-service-help" className="fine">Ative se você também oferece serviços pela internet.</p>
               </div>
               <button type="button" role="switch" className="service-switch"
                 aria-checked={!!data.serves_online} aria-labelledby="online-service-label"
                 aria-describedby={fieldErrors.serves_online ? "error-serves_online" : "online-service-help"}
                 onClick={() => set("serves_online", !data.serves_online)}>
                 <span aria-hidden="true" />
               </button>
             </div>
             {error("serves_online")}
             <ServiceLocation key={locationKey} online={!!data.serves_online} region={data.region} cities={[data.city, ...data.service_areas.map(area => area.city)].filter(Boolean)}
               onChange={(region, cities) => {
                 clearServerErrors("region", "city");
                 setData(current => ({
                   ...current, country: "BR", region, city: cities[0] || "",
                   service_areas: cities.slice(1).map(city => ({ city, region, country: "BR" })),
                 }));
               }} onPendingChange={setHasPendingCity} errors={fieldErrors} />
           </section>
           <section>
             <h2>Imagens do perfil</h2>
             <p>JPG, PNG ou WebP, até 5 MB por imagem.</p>
             <div tabIndex={-1} {...bind("documents")}>{error("documents")}</div>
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
                         errorId={fieldErrors[`documents.${kind}`] ? `error-documents.${kind}` : undefined}
                         onFiles={selected => void uploadFiles(kind, selected, 1, id => setProfileImage(kind, id))} />
                       {imageId && <button type="button" className="subtle-button" onClick={() => {
                         setProfileImage(kind);
                         setUploadStatus(null);
                       }}>Remover</button>}
                     </div>
                     {error(`documents.${kind}`)}
                   </div>
                 );
               })}
             </div>
           </section>
           <section>
             <h2>Seus serviços</h2>
             <div tabIndex={-1} {...bind("services")}>{error("services")}</div>
             {!categories.length && <p className="notice">A administração ainda precisa cadastrar as categorias de serviços.</p>}
             {data.services.map((entry, index) => {
               const path = `services.${index}`;
               const pdfField = `${path}.presentation_asset_id`;
               const pdfAsset = files.find(file => file.id === entry.presentation_asset_id);
               const pdfStatus = statusFor(pdfField);
               return (
                 <div className="service-editor" key={entry.service_id || index}>
                   <div tabIndex={-1} {...bind(path)}>{error(path)}</div>
                   <label className="field">Nome do serviço
                     <input required value={entry.title} {...bind(`${path}.title`)} minLength={2} maxLength={120}
                       onChange={event => service(index, "title", event.target.value)} />
                     {error(`${path}.title`)}
                   </label>
                   <label className="field">Descrição
                     <textarea required value={entry.description} {...bind(`${path}.description`)} minLength={10}
                       maxLength={5000} onChange={event => service(index, "description", event.target.value)} />
                     {error(`${path}.description`)}
                   </label>
                   <label className="field">Categoria
                     <select required value={entry.category_id} {...bind(`${path}.category_id`)}
                       onChange={event => service(index, "category_id", event.target.value)}>
                       <option value="">Selecione</option>
                       {categories.filter(category => category.is_active || category.id === entry.category_id)
                         .map(category => <option key={category.id} value={category.id}>
                           {category.name}{!category.is_active ? " (desativada)" : ""}
                         </option>)}
                     </select>
                     {error(`${path}.category_id`)}
                   </label>
                   <label className="check">
                     <input type="checkbox" checked={entry.is_active} {...bind(`${path}.is_active`)}
                       onChange={event => service(index, "is_active", event.target.checked)} />
                     Serviço ativo nesta versão
                   </label>
                   {error(`${path}.is_active`)}
                   <ImageUpload label="Adicionar fotos do serviço" multiple disabled={entry.photos.length >= maxServicePhotos}
                     status={statusFor(`service-${index}`)}
                     onFiles={selected => void uploadFiles(`service-${index}`, selected, maxServicePhotos - entry.photos.length,
                       id => appendServicePhoto(index, id))} />
                   {entry.photos.length >= maxServicePhotos && <p className="fine">Limite de 8 fotos atingido.</p>}
                   <div tabIndex={-1} {...bind(`${path}.photos`)}>{error(`${path}.photos`)}</div>
                   <ServicePhotoCarousel photos={entry.photos} assets={files} path={`${path}.photos`} errors={fieldErrors}
                     onChange={photos => service(index, "photos", photos)} />
                   <div style={{ marginTop: 16 }}>
                     <label className="field">
                       Apresentação em PDF (opcional)
                       <input type="file" accept=".pdf,application/pdf" {...bind(pdfField)} onChange={event => {
                         const selected = Array.from(event.currentTarget.files ?? []);
                         event.currentTarget.value = "";
                         if (selected.length) void uploadFiles(pdfField, selected, 1,
                           assetId => service(index, "presentation_asset_id", assetId), true);
                       }} />
                       <span className="fine">Um PDF de até 3 MB e 50 páginas, sem senha.</span>
                       {error(pdfField)}
                     </label>
                     {pdfStatus && <p className={pdfStatus.error ? "field-error" : "fine"}
                       role={pdfStatus.error ? "alert" : "status"}>{pdfStatus.message}</p>}
                     {entry.presentation_asset_id && <div className="actions">
                       {pdfAsset ? <a href={`/api/arquivos/${pdfAsset.public_key}`} className="button secondary small">
                         {pdfAsset.original_name || "Baixar PDF anexado"}
                       </a> : <span>PDF anexado</span>}
                       <button type="button" className="subtle-button" onClick={() => {
                         setUploadStatus(null);
                         service(index, "presentation_asset_id", null);
                       }}>Remover PDF</button>
                     </div>}
                   </div>
                   <div className="actions" style={{ marginTop: 16 }}>
                     <button type="button" className="subtle-button" onClick={() => {
                       setUploadStatus(null);
                       set("services", data.services.filter((_, position) => position !== index));
                     }}>Excluir serviço desta versão</button>
                     {index > 0 && <button type="button" className="subtle-button" onClick={() => {
                       setUploadStatus(null);
                       const list = [...data.services];
                       [list[index - 1], list[index]] = [list[index], list[index - 1]];
                       set("services", list);
                     }}>Mover serviço antes</button>}
                   </div>
                 </div>
               );
             })}
             <button type="button" className="button secondary" style={{ marginTop: 20 }} disabled={data.services.length >= 20}
               onClick={() => set("services", [...data.services, { title: "", description: "", category_id: "", is_active: true, photos: [] }])}>
               Adicionar serviço
             </button>
           </section>
           <section>
             <h2>Publicação e revisão</h2>
             <div className="check">
               <input id="publication-consent" type="checkbox" {...bind("consent")} checked={consent} onChange={event => {
                 clearServerErrors("consent");
                 setConsent(event.target.checked);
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
               <button className="primary" type="submit" style={{ flex: "1 1 260px" }} disabled={published && changes.length === 0}>
                 {busy ? "Enviando…" : "Salvar e enviar para revisão"}
               </button>
             </div>
           </section>
         </fieldset>
       </form>
     </div>
   </ProfileDialog>
 );
}
