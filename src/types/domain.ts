export type Category = { id?: string; slug: string; name: string; description: string; is_active?: boolean; sort_order?: number };
export type PublicProfile = {
 slug: string; display_name: string; provider_type: "individual" | "business";
 professional_name: string; business_name: string; short_description: string; full_description: string;
 public_email: string; public_phone: string; public_whatsapp: string; website_url: string; instagram_username?: string;
 serves_online?: boolean; city: string; region: string; country: string; approved_at: string;
 service_areas: { city: string; region: string; country: string }[];
 documents: { kind: string; key: string }[];
 services: { key: string; title: string; description: string; category: string; category_slug: string; presentation_key?: string | null; photos: { key: string; alt: string }[] }[];
};
export type DirectoryProfile = Pick<PublicProfile,
  "slug" | "display_name" | "professional_name" | "business_name" | "short_description" | "city" | "region" | "serves_online"
> & {
  cities: string[];
  image_key: string | null;
  service_titles: string[];
  category_slugs: string[];
};
export const statusNames: Record<string, string> = { draft: "Rascunho", pending_review: "Em revisão", approved: "Aprovado", rejected: "Revisar informações", suspended: "Suspenso", new: "Novo", viewed: "Visualizado", in_progress: "Em atendimento", closed: "Encerrado", spam: "Spam" };
