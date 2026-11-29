"use server";
import { revalidatePath } from "next/cache";
import { requireProvider } from "@/lib/security/auth";
import { profileDraftSchema, profileSchema } from "@/lib/validation/schemas";
import { safeError } from "@/lib/security/http";
import { z } from "zod";
import { profileFieldErrors } from "@/lib/validation/profile-errors";
export async function saveAndSubmitProfile(id: string, version: number, input: unknown, consent: boolean) {
  const { client } = await requireProvider();
  const data = profileSchema.safeParse(input);
  if (!data.success) return { error: "Confira os campos indicados abaixo.", fieldErrors: profileFieldErrors(data.error.issues) };
  if (!z.uuid().safeParse(id).success || !Number.isSafeInteger(version)) return { error: "Perfil inválido." };
  if (consent !== true) return { error: "Autorize a publicação antes de enviar o perfil." };

  const { error } = await client.rpc("save_and_submit_revision", {
    p_revision: id, p_version: version, p_data: data.data, p_consent: consent,
  });
  if (error) return { error: safeError(error) };
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/perfil");
  revalidatePath("/admin");
  return { success: true };
}
export async function saveInitialProfileDraft(id: string, version: number, input: unknown) {
  const { client } = await requireProvider();
  const data = profileDraftSchema.safeParse(input);
  if (!data.success) return { error: "Confira os campos indicados abaixo.", fieldErrors: profileFieldErrors(data.error.issues) };
  if (!z.uuid().safeParse(id).success || !Number.isSafeInteger(version)) return { error: "Perfil inválido." };

  const { error } = await client.rpc("save_initial_profile_draft", {
    p_revision: id, p_version: version, p_data: data.data,
  });
  if (error) return { error: safeError(error) };
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/perfil");
  return { success: true };
}

export async function publication(form:FormData){const {client}=await requireProvider();const {error}=await client.rpc('set_publication',{p_active:form.get('active')==='true'});if(error)throw new Error('Não foi possível alterar a publicação.');revalidatePath('/dashboard');}
export async function revokeConsent(){const {client}=await requireProvider();const {error}=await client.rpc('revoke_publication_consent');if(error)throw new Error('Não foi possível retirar a autorização.');revalidatePath('/dashboard');}
