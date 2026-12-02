"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { appUrl } from "@/lib/env";
import { publicClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/security/auth";
export type ReviewDecisionErrors = { form?: string; message?: string; membership?: string };

export async function decision(_previous: ReviewDecisionErrors, form: FormData): Promise<ReviewDecisionErrors> {
  const { client } = await requireAdmin();
  const revision = z.uuid().safeParse(form.get("revision"));
  const choice = form.get("decision");
  if (!revision.success || (choice !== "approve" && choice !== "reject")) {
    return { form: "Selecione se deseja aprovar ou rejeitar a revisão." };
  }

  const message = z.string().trim().min(choice === "reject" ? 5 : 0).max(1000)
    .safeParse(form.get("message") ?? "");
  const note = z.string().trim().max(2000).safeParse(form.get("note"));
  const membership = form.get("membership") === "on";
  const errors: ReviewDecisionErrors = {};
  if (!message.success) {
    errors.message = choice === "reject"
      ? "Para rejeitar, escreva uma mensagem de 5 a 1.000 caracteres para o prestador."
      : "A mensagem deve ter até 1.000 caracteres.";
  }
  if (!membership) errors.membership = "Confirme que você revisou o perfil.";
  if (!note.success) errors.form = "A nota interna deve ter até 2.000 caracteres.";
  if (!message.success || !note.success || !membership) return errors;

  const { error } = await client.rpc("decide_revision", {
    p_revision: revision.data,
    p_approve: choice === "approve",
    p_membership: membership,
    p_message: message.data,
    p_note: note.data,
  });
  if (error) {
    return { form: "Não foi possível registrar a decisão. Verifique se a revisão ainda está pendente e se o perfil está completo." };
  }

  revalidatePath("/admin");
  redirect("/admin?notice=saved");
}

const categoryPath = "/admin/categorias";
// Put new categories after the categories already prioritized on the home page.
const unrankedCategoryOrder = 2_147_483_647;
const categoryInput = z.object({
  id: z.union([z.uuid(), z.literal("")]),
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().trim().max(500),
});

export async function categoryAction(form: FormData) {
  const { client } = await requireAdmin();
  const parsed = categoryInput.safeParse({
    id: form.get("id"),
    name: form.get("name"),
    slug: form.get("slug"),
    description: form.get("description"),
  });
  if (!parsed.success) return "invalid";

  let order = unrankedCategoryOrder;
  if (parsed.data.id) {
    const { data: current, error: lookupError } = await client.from("categories")
      .select("sort_order").eq("id", parsed.data.id).maybeSingle();
    if (lookupError) return "error";
    if (!current) return "missing";
    order = current.sort_order;
  }

  const { data, error } = await client.rpc("manage_category", {
    p_id: parsed.data.id || null,
    p_name: parsed.data.name,
    p_slug: parsed.data.slug,
    p_description: parsed.data.description,
    p_active: form.get("active") === "on",
    p_order: order,
  });
  if (error) return error.code === "23505" ? "duplicate" : "error";
  if (!data) return "missing";
  revalidatePath(categoryPath);
  revalidatePath("/admin/auditoria");
  return "saved";
}

export async function deleteCategory(form: FormData) {
  const { client } = await requireAdmin();
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return "invalid";

  const { data, error } = await client.rpc("delete_category", { p_id: id.data });
  if (error) return "error";
  if (data === "in_use") return "in_use";
  if (data !== "deleted") return "missing";

  revalidatePath(categoryPath);
  revalidatePath("/admin/auditoria");
  return "deleted";
}

export async function grantAdministrator(
  _previous: { notice: string; email: string },
  form: FormData,
): Promise<{ notice: string; email: string }> {
  const { client } = await requireAdmin();
  const parsed = z.email().max(254).safeParse(String(form.get("email") ?? "").trim().toLowerCase());
  if (!parsed.success) return { notice: "invalid", email: "" };
  const email = parsed.data;
  if (form.get("intent") === "resend") {
    const { data: allowed, error: eligibilityError } = await client.rpc("can_resend_administrator_confirmation", { p_email: email });
    if (eligibilityError) return { notice: "error", email };
    if (!allowed) return { notice: "resend_unavailable", email };
    const { error } = await publicClient().auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: new URL("/auth/callback", appUrl()).href },
    });
    return {
      notice: error ? (error.status === 429 ? "resend_limited" : "resend_error") : "resent",
      email,
    };
  }
  if (form.get("confirm") !== "on") return { notice: "invalid", email };

  if (form.get("intent") === "remove") {
    const { data, error } = await client.rpc("revoke_administrator", { p_email: email });
    const outcomes = ["removed", "not_administrator", "unavailable", "self_removal", "last_administrator"];
    const notice = !error && typeof data === "string" && outcomes.includes(data) ? data : "error";
    if (notice === "removed") {
      revalidatePath("/admin/administradores");
      revalidatePath("/admin/auditoria");
    }
    return { notice, email };
  }

  const { data, error } = await client.rpc("grant_administrator", { p_email: email });
  const outcomes = ["granted", "already_administrator", "unavailable", "confirmation_required"];
  const notice = !error && typeof data === "string" && outcomes.includes(data) ? data : "error";
  if (notice === "granted") {
    revalidatePath("/admin/administradores");
    revalidatePath("/admin/auditoria");
  }
  return { notice, email };
}

export async function deleteProviderProfile(form: FormData) {
  const { client } = await requireAdmin();
  const id = z.uuid().safeParse(form.get("provider"));
  if (!id.success || form.get("confirm") !== "on") redirect("/admin?notice=delete_failed");
  const { data, error } = await client.rpc("admin_delete_provider_profile", { p_provider: id.data });
  if (error || !data) redirect("/admin?notice=delete_failed");
  for (const path of ["/admin", "/admin/auditoria", "/dashboard", "/dashboard/perfil", "/profissionais", "/sitemap.xml"]) {
    revalidatePath(path);
  }
  revalidatePath("/profissionais/[slug]", "page");
  revalidatePath("/admin/perfis/[id]", "page");
  redirect("/admin?notice=deleted");
}
