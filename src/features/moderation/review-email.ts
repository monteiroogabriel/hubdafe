import "server-only";
import { createHash } from "node:crypto";
import { appUrl } from "@/lib/env";
import { technicalClient } from "@/lib/supabase/server";

function escapeHtml(text: string) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

export async function notifyAdministratorsOfReview(ownerId: string) {
  const apiKey = process.env.BREVO_API_KEY;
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
  const logoUrl = new URL("/brand/hub-da-fe.png", appUrl());
  const name = review.data.display_name.trim() || "Um prestador";
  const summary = `${name} enviou um perfil para revisão no HUB da Fé.`;
  const message = {
    sender: { email: from, name: "HUB da Fé" },
    subject: "HUB da Fé | Perfil aguardando revisão",
    textContent: `${summary}\n\nAbra o painel para avaliar: ${url.href}`,
    htmlContent: `<div style="font-family:Arial,sans-serif;color:#17363b;line-height:1.55;max-width:560px;margin:0 auto;padding:24px"><img src="${escapeHtml(logoUrl.href)}" alt="HUB da Fé" width="64" height="64" style="display:block;width:64px;height:64px;border:0;border-radius:14px;margin-bottom:20px"><p style="margin:0 0 18px;font-size:16px">${escapeHtml(summary)}</p><a href="${escapeHtml(url.href)}" style="display:inline-block;background:#17363b;color:#fff;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:8px">Abrir perfil para revisão</a></div>`,
  };

  for (let offset = 0; offset < recipients.length; offset += 100) {
    const idempotencyHash = createHash("sha256")
      .update(`review/${review.data.id}/${review.data.submitted_at}/${offset}`).digest();
    idempotencyHash[6] = (idempotencyHash[6] & 0x0f) | 0x40;
    idempotencyHash[8] = (idempotencyHash[8] & 0x3f) | 0x80;
    const idempotencyHex = idempotencyHash.subarray(0, 16).toString("hex");
    const idempotencyKey = `${idempotencyHex.slice(0, 8)}-${idempotencyHex.slice(8, 12)}-${idempotencyHex.slice(12, 16)}-${idempotencyHex.slice(16, 20)}-${idempotencyHex.slice(20)}`;
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ...message,
        headers: { idempotencyKey },
        messageVersions: recipients.slice(offset, offset + 100).map(email => ({ to: [{ email }] })),
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) throw new Error(`review_email_http_${response.status}`);
  }
}
