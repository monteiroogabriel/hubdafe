type ReviewAsset = {
  asset_id: string;
  file_assets: { public_key: string } | null;
};

type ReviewDocument = ReviewAsset & { kind: string };
type ReviewPhoto = ReviewAsset & { alt_text: string; sort_order: number };
type ReviewArea = { city: string; region: string; country: string };

type ReviewService = {
  service_id: string;
  title: string;
  description: string;
  is_active: boolean;
  sort_order: number;
  categories: { name: string; slug: string } | null;
  presentation_asset_id?: string | null;
  presentation?: { public_key: string } | null;
  service_photos: ReviewPhoto[];
};

export type ReviewRevision = ReviewArea & {
  id: string;
  state: string;
  provider_type: string;
  display_name: string;
  professional_name: string;
  business_name: string;
  short_description: string;
  full_description: string;
  public_email: string;
  public_phone: string;
  public_whatsapp: string;
  website_url: string;
  instagram_username: string;
  serves_online?: boolean;
  provider_documents: ReviewDocument[];
  provider_service_areas: ReviewArea[];
  service_revisions: ReviewService[];
};

export type Attachment = {
  id: string;
  fileKey: string | null;
  label: string;
  format: "image" | "pdf";
};

export type ReviewField = {
  label: string;
  value: string | Attachment[];
  comparisonKey?: string;
};

type ReviewGroup = { id: string; title: string; fields: ReviewField[] };
export type ReviewChange = { label: string; before: ReviewField[]; after: ReviewField[] };
export type ReviewChangeGroup = { id: string; title: string; changes: ReviewChange[] };

const documentFields = [
  { kind: "avatar", label: "Foto de perfil", format: "image" },
  { kind: "logo", label: "Logo da empresa", format: "image" },
  { kind: "presentation", label: "Apresentação em PDF", format: "pdf" },
] as const;

function attachment(asset: ReviewAsset, label: string, format: Attachment["format"]): Attachment {
  return { id: asset.asset_id, fileKey: asset.file_assets?.public_key ?? null, label, format };
}

function countryName(country: string) {
  return country === "BR" ? "Brasil" : country;
}

export function profileReviewGroups(revision: ReviewRevision): ReviewGroup[] {
  const areas = [...new Set(revision.provider_service_areas.map(area =>
    [area.city, area.region, area.country === revision.country ? "" : countryName(area.country)]
      .filter(Boolean).join(" · "),
  ))].sort((a, b) => a.localeCompare(b, "pt-BR"));

  return [
    { id: "identification", title: "Identificação", fields: [
      { label: "Tipo de perfil", value: revision.provider_type === "business" ? "Empresa" : "Profissional autônomo" },
      { label: "Nome exibido", value: revision.display_name },
      { label: "Nome profissional", value: revision.professional_name },
      { label: "Nome da empresa", value: revision.business_name },
    ] },
    { id: "description", title: "Apresentação", fields: [
      { label: "Descrição curta", value: revision.short_description },
      { label: "Apresentação detalhada", value: revision.full_description },
    ] },
    { id: "contacts", title: "Contatos públicos", fields: [
      { label: "E-mail", value: revision.public_email },
      { label: "Número de contato", value: revision.public_phone },
      { label: "WhatsApp", value: revision.public_whatsapp },
      { label: "Site", value: revision.website_url },
      { label: "Instagram", value: revision.instagram_username ? `@${revision.instagram_username}` : "" },
    ] },
    { id: "location", title: "Área de atendimento", fields: [
      { label: "Atendimento online", value: revision.serves_online ? "Sim" : "Não" },
      { label: "Cidade principal", value: revision.city },
      { label: "Estado", value: revision.region },
      { label: "País", value: countryName(revision.country) },
      { label: "Outras cidades atendidas", value: areas.join("\n") },
    ] },
    { id: "media", title: "Imagens e arquivos", fields: documentFields.map(({ kind, label, format }) => {
      const document = revision.provider_documents.find(item => item.kind === kind);
      return { label, value: document ? [attachment(document, label, format)] : [] };
    }) },
  ];
}

export function serviceReviewGroups(revision: ReviewRevision): ReviewGroup[] {
  return revision.service_revisions.toSorted((a, b) => a.sort_order - b.sort_order).map(service => ({
    id: service.service_id,
    title: service.title,
    fields: [
      { label: "Nome do serviço", value: service.title },
      { label: "Descrição", value: service.description },
      { label: "Categoria", value: service.categories?.name ?? "", comparisonKey: service.categories?.slug },
      { label: "Visibilidade", value: service.is_active ? "Ativo" : "Inativo" },
      { label: "Apresentação em PDF", value: service.presentation_asset_id
        ? [attachment({ asset_id: service.presentation_asset_id, file_assets: service.presentation ?? null }, "Apresentação em PDF", "pdf")]
        : [] },
      { label: "Fotos", value: service.service_photos.toSorted((a, b) => a.sort_order - b.sort_order)
        .map(photo => attachment(photo, photo.alt_text, "image")) },
    ],
  }));
}

function compareFields(before: ReviewField[], after: ReviewField[]): ReviewChange[] {
  return after.flatMap(field => {
    const previous = before.find(item => item.label === field.label);
    if (!previous || JSON.stringify([previous.value, previous.comparisonKey])
      === JSON.stringify([field.value, field.comparisonKey])) return [];
    return [{ label: field.label, before: [previous], after: [field] }];
  });
}

export function compareReviewRevisions(approved: ReviewRevision, pending: ReviewRevision): ReviewChangeGroup[] {
  const previousGroups = profileReviewGroups(approved);
  const groups = profileReviewGroups(pending).map((group, index) => ({
    id: group.id, title: group.title, changes: compareFields(previousGroups[index].fields, group.fields),
  }));
  const before = serviceReviewGroups(approved);
  const after = serviceReviewGroups(pending);
  const beforeById = new Map(before.map(service => [service.id, service]));
  const afterById = new Map(after.map(service => [service.id, service]));

  for (const service of after) {
    const previous = beforeById.get(service.id);
    const changes = previous
      ? compareFields(previous.fields, service.fields)
      : [{ label: "Serviço adicionado", before: [], after: service.fields }];
    groups.push({ id: service.id, title: service.title, changes });
  }

  for (const service of before.filter(item => !afterById.has(item.id))) {
    groups.push({ id: service.id, title: service.title, changes: [
      { label: "Serviço removido", before: service.fields, after: [] },
    ] });
  }

  const previousOrder = before.filter(item => afterById.has(item.id));
  const nextOrder = after.filter(item => beforeById.has(item.id));
  if (previousOrder.some((item, index) => item.id !== nextOrder[index].id)) {
    groups.push({ id: "service-order", title: "Serviços", changes: [{
      label: "Ordem dos serviços",
      before: [{ label: "Ordem", value: previousOrder.map((item, i) => `${i + 1}. ${item.title}`).join("\n") }],
      after: [{ label: "Ordem", value: nextOrder.map((item, i) => `${i + 1}. ${item.title}`).join("\n") }],
    }] });
  }

  return groups.filter(group => group.changes.length > 0);
}
