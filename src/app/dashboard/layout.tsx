import { Workspace } from "@/components/layout/workspace";
import { PlanBanner } from "@/features/provider-plan/banner";
import { providerPlanPreviewEnabled } from "@/lib/env";
import { requireUser } from "@/lib/security/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Área do prestador", robots: { index: false, follow: false } };

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { client, user } = await requireUser();
  const { data: roles } = await client.from("user_roles").select("role").eq("user_id", user.id);
  const canAdmin = roles?.some(role => role.role === "administrator");
  const canProvide = roles?.some(role => role.role === "provider") === true;
  const showPlanPreview = canProvide && !canAdmin && providerPlanPreviewEnabled();

  return (
    <Workspace canProvide={canProvide} canAdmin={canAdmin === true} showPlanPreview={showPlanPreview}>
      {showPlanPreview && <PlanBanner createdAt={user.created_at} />}{children}
    </Workspace>
  );
}
