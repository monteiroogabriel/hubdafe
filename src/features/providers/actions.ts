"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifyAdministratorsOfReview } from "@/features/moderation/review-email";
import { requireProvider } from "@/lib/security/auth";
import { profileDraftSchema, profileSchema, type ProfileInput } from "@/lib/validation/schemas";
import { safeError } from "@/lib/security/http";
import { z } from "zod";
import { profileFieldErrors, profileSubmissionErrors } from "@/lib/validation/profile-errors";

async function profileSaveError(
  error: { code: string; message: string },
  { client, user }: Awaited<ReturnType<typeof requireProvider>>,
  revisionId: string,
  input: ProfileInput,
): Promise<{ error: string; fieldErrors?: Record<string, string> }> {
  if (error.code === "23514" && error.message.includes("provider_revisions_website_url_check")) {
    return {
      error: "Confira o endereço do site.",
      fieldErrors: { website_url: "Informe um site HTTPS válido, como exemplo.com.br, ou deixe em branco." },
    };
  }
  if (error.message === "INACTIVE_CATEGORY") {
    const message = "Esta categoria não está disponível. Selecione uma categoria ativa.";
    const categoryIds = [...new Set(input.services.map(service => service.category_id))];
    const [categories, previous] = await Promise.all([
      client.from("categories").select("id").eq("is_active", true).in("id", categoryIds),
      client.from("service_revisions").select("service_id,category_id").eq("revision_id", revisionId),
    ]);
    const fieldErrors: Record<string, string> = {};
    if (categories.data && previous.data) {
      const activeIds = new Set(categories.data.map(category => category.id));
      const previousCategoryIds = new Map(previous.data.map(service => [service.service_id, service.category_id]));
      input.services.forEach((service, index) => {
        if (!activeIds.has(service.category_id) && previousCategoryIds.get(service.service_id ?? "") !== service.category_id) {
          fieldErrors[`services.${index}.category_id`] = message;
        }
      });
    }
    return { error: message, fieldErrors: Object.keys(fieldErrors).length ? fieldErrors : { services: message } };
  }
  if (error.message === "FILE_OWNERSHIP") {
    const message = "Este arquivo não está mais disponível. Remova-o ou envie-o novamente.";
    const assetIds = [...new Set([
      ...input.documents.map(image => image.asset_id),
      ...input.services.flatMap(service => [
        ...service.photos.map(photo => photo.asset_id),
        ...(service.presentation_asset_id ? [service.presentation_asset_id] : []),
      ]),
    ])];
    const { data: assets } = await client.from("file_assets").select("id,kind,provider_profiles!inner(owner_user_id)")
      .eq("provider_profiles.owner_user_id", user.id).eq("state", "ready").in("id", assetIds);
    const fieldErrors: Record<string, string> = {};
    if (assets) {
      const readyIds = new Map(assets.map(asset => [asset.id, asset.kind]));
      input.documents.forEach(image => {
        const field = image.kind === "presentation" ? "documents" : `documents.${image.kind}`;
        if (readyIds.get(image.asset_id) !== (image.kind === "presentation" ? "pdf" : "image")) fieldErrors[field] = message;
      });
      input.services.forEach((service, index) => {
        if (service.presentation_asset_id && readyIds.get(service.presentation_asset_id) !== "pdf") {
          fieldErrors[`services.${index}.presentation_asset_id`] = message;
        }
        service.photos.forEach((photo, photoIndex) => {
          if (readyIds.get(photo.asset_id) !== "image") fieldErrors[`services.${index}.photos.${photoIndex}`] = message;
        });
      });
    }
    return {
      error: "Um arquivo não está mais disponível. Remova-o ou envie-o novamente.",
      fieldErrors: Object.keys(fieldErrors).length ? fieldErrors : undefined,
    };
  }
  return { error: safeError(error) };
}

export async function saveAndSubmitProfile(id: string, version: number, input: unknown, consent: boolean) {
  const session = await requireProvider();
  const data = profileSchema.safeParse(input);
  if (!data.success) return { error: "Confira os campos indicados abaixo.", fieldErrors: profileFieldErrors(data.error.issues) };
  if (!z.uuid().safeParse(id).success || !Number.isSafeInteger(version)) return { error: "Perfil inválido." };
  const fieldErrors = profileSubmissionErrors(data.data, consent === true);
  if (Object.keys(fieldErrors).length) return { error: "Confira os campos indicados abaixo.", fieldErrors };

  const { error } = await session.client.rpc("save_and_submit_revision", {
    p_revision: id, p_version: version, p_data: data.data, p_consent: consent,
  });
  if (error) return profileSaveError(error, session, id, data.data);
  const ownerId = session.user.id;
  after(async () => {
    try {
      await notifyAdministratorsOfReview(ownerId);
    } catch (error) {
      const code = error instanceof Error && /^review_email_(?:lookup_failed|http_\d+)$/.test(error.message)
        ? error.message : "delivery_failed";
      console.error("[review-email]", code);
    }
  });
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/perfil");
  revalidatePath("/admin");
  return { success: true };
}
export async function saveInitialProfileDraft(id: string, version: number, input: unknown) {
  const session = await requireProvider();
  const data = profileDraftSchema.safeParse(input);
  if (!data.success) return { error: "Confira os campos indicados abaixo.", fieldErrors: profileFieldErrors(data.error.issues) };
  if (!z.uuid().safeParse(id).success || !Number.isSafeInteger(version)) return { error: "Perfil inválido." };

  const { data: savedVersion, error } = await session.client.rpc("save_initial_profile_draft", {
    p_revision: id, p_version: version, p_data: data.data,
  });
  if (error) return profileSaveError(error, session, id, data.data);
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/perfil");
  return { success: true, version: savedVersion as number };
}

export async function publication(form:FormData){const {client}=await requireProvider();const {error}=await client.rpc('set_publication',{p_active:form.get('active')==='true'});if(error)throw new Error('Não foi possível alterar a publicação.');revalidatePath('/dashboard');}
export async function revokeConsent(){const {client}=await requireProvider();const {error}=await client.rpc('revoke_publication_consent');if(error)throw new Error('Não foi possível retirar a autorização.');revalidatePath('/dashboard');}
