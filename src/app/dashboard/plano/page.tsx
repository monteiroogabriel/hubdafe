import { notFound, redirect } from "next/navigation";
import { ProviderCheckout } from "@/features/provider-plan/checkout";
import { providerPlanPreviewEnabled } from "@/lib/env";
import { requireUser } from "@/lib/security/auth";

export const metadata = { title: "Meu plano" };

export default async function ProviderPlanPage() {
  if (!providerPlanPreviewEnabled()) notFound();
  const { client, user } = await requireUser();
  const { data: roles } = await client.from("user_roles").select("role").eq("user_id", user.id);
  if (roles?.some(role => role.role === "administrator")) redirect("/admin");
  if (!roles?.some(role => role.role === "provider")) redirect("/dashboard");

  return <ProviderCheckout />;
}
