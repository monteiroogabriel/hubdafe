import "server-only";
import { appUrl } from "@/lib/env";
import { technicalClient } from "@/lib/supabase/server";

export async function notifyAdministratorsOfReview(ownerId: string) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.REVIEW_EMAIL_FROM;
  if (!apiKey || !from) return;

  const db = technicalClient();
  const [review, admins] = await Promise.all([
    db.from("provider_revisions")
      .select("id,provider_id,display_name,submitted_at,provider_profiles!provider_revisions_provider_id_fkey!inner(owner_user_id)")
      .eq("provider_profiles.owner_user_id", ownerId).eq("state", "pending_review").maybeSingle(),
    db.from("user_roles").select("user_id,user_profiles!inner(enabled,deletion_requested_at)")
      .eq("role", "administrator").eq("user_profiles.enabled", true).is("user_profiles.deletion_requested_at", null),
  ]);
  if (review.error || admins.error) throw new Error("review_email_lookup_failed");
  if (!review.data?.submitted_at || !admins.data?.length) return;

  const accounts = await Promise.all(admins.data.map(({ user_id }) => db.auth.admin.getUserById(user_id)));
  if (accounts.some(account => account.error)) console.error("[review-email] Falha ao consultar uma conta de administração");
  const recipients = [...new Set(accounts.flatMap(({ data }) =>
    data?.user?.email_confirmed_at && data.user.email ? [data.user.email] : [],
  ))].sort();
  const url = new URL(`/admin/perfis/${review.data.provider_id}`, appUrl());
  const message = {
    from,
    subject: "HUB da Fé | Perfil aguardando revisão",
    text: `${review.data.display_name} enviou um perfil para revisão no HUB da Fé.\n\nAbra o painel para avaliar: ${url.href}`,
  };

  for (let offset = 0; offset < recipients.length; offset += 100) {
    const response = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `review/${review.data.id}/${review.data.submitted_at}/${offset}`,
      },
      body: JSON.stringify(recipients.slice(offset, offset + 100).map(to => ({ ...message, to: [to] }))),
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) throw new Error(`review_email_http_${response.status}`);
  }
}
