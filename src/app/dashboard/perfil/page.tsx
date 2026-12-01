import { requireProvider } from "@/lib/security/auth";
import { ProfileEditor } from "@/components/profile-editor";
import { ProfileEntry } from "@/components/profile-entry";
import type { ProfileInput } from "@/lib/validation/schemas";
import { beginRevision } from "./novo/actions";

type Service = {
  service_id: string;
  title: string;
  description: string;
  category_id: string;
  is_active: boolean;
  sort_order: number;
  presentation_asset_id: string | null;
  service_photos: { asset_id: string; alt_text: string; sort_order: number }[];
};

export default async function EditProfile({ searchParams }: { searchParams: Promise<{ editar?: string }> }) {
  const params = await searchParams;
  const { client, user } = await requireProvider();
  const { data: profile, error: profileError } = await client.from("provider_profiles")
    .select("id,status,published_revision_id").eq("owner_user_id", user.id).maybeSingle();
  if (profileError) throw new Error("PROFILE_UNAVAILABLE");

  const revisions = () => client.from("provider_revisions")
    .select("*,service_revisions(*,service_photos(*)),provider_service_areas(*),provider_documents(*)")
    .eq("provider_id", profile!.id);
  let revision = null;
  if (profile) {
    const open = await revisions().in("state", ["draft", "pending_review"]).maybeSingle();
    const result = open.data || open.error
      ? open
      : await revisions().order("created_at", { ascending: false }).order("id", { ascending: false }).limit(1).maybeSingle();
    if (result.error) throw new Error("PROFILE_UNAVAILABLE");
    revision = result.data;
  }

  if (!profile || !revision) return <>
    <h1>Meu perfil e serviços</h1>
    <ProfileEntry>
      <form action={beginRevision}><button className="primary">Criar meu perfil</button></form>
    </ProfileEntry>
  </>;

  const [{ data: categories }, { data: assets }] = await Promise.all([
    client.from("categories").select("id,name,is_active").order("sort_order"),
    client.from("file_assets").select("id,public_key,original_name").eq("provider_id", profile.id).eq("state", "ready"),
  ]);

  const initial: ProfileInput = {
    provider_type: revision.provider_type,
    display_name: revision.display_name,
    professional_name: revision.professional_name,
    business_name: revision.business_name,
    short_description: revision.short_description,
    full_description: revision.full_description,
    public_email: revision.public_email,
    public_phone: revision.public_phone,
    public_whatsapp: revision.public_whatsapp,
    website_url: revision.website_url,
    instagram_username: revision.instagram_username || "",
    serves_online: revision.serves_online ?? false,
    country: revision.country,
    region: revision.region,
    city: revision.city,
    service_areas: (revision.provider_service_areas as ProfileInput["service_areas"])
      .map(({ city, region, country }) => ({ city, region, country })),
    services: (revision.service_revisions as Service[]).toSorted((a, b) => a.sort_order - b.sort_order)
      .map(({ service_id, title, description, category_id, is_active, presentation_asset_id, service_photos }) => ({
        service_id, title, description, category_id, is_active,
        presentation_asset_id,
        photos: service_photos.toSorted((a, b) => a.sort_order - b.sort_order)
          .map(({ asset_id, alt_text }) => ({ asset_id, alt_text })),
      })),
    documents: (revision.provider_documents as ProfileInput["documents"]).map(({ asset_id, kind }) => ({ asset_id, kind })),
  };
  return <>
    <h1>Meu perfil e serviços</h1>
    <ProfileEditor key={profile.id} profileId={profile.id} id={revision.id} version={revision.version} initial={initial}
      categories={categories ?? []} assets={assets ?? []} published={Boolean(profile.published_revision_id)}
      approved={profile.status === "approved"}
      underReview={revision.state === "pending_review"} allowDraft={!profile.published_revision_id && revision.state === "draft"}
      autoOpen={params.editar === "1"} />
  </>;
}
