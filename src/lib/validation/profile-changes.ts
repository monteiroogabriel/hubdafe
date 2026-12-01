import type { ProfileInput } from "./schemas";

const textFields = {
  provider_type: "Tipo de perfil",
  display_name: "Nome exibido",
  professional_name: "Nome profissional",
  business_name: "Nome da empresa",
  public_email: "E-mail",
  public_phone: "Número de contato",
  website_url: "Site",
  instagram_username: "Instagram",
  region: "Estado",
} as const;

type Service = ProfileInput["services"][number];

function serviceChanges(before: Service, after: Service) {
  const changes: string[] = [];
  if (before.title !== after.title) changes.push("nome");
  if (before.description !== after.description) changes.push("descrição");
  if (before.category_id !== after.category_id) changes.push("categoria");
  if (before.is_active !== after.is_active) changes.push("visibilidade");
  if (JSON.stringify(before.photos) !== JSON.stringify(after.photos)) changes.push("fotos");
  if ((before.presentation_asset_id ?? null) !== (after.presentation_asset_id ?? null)) changes.push("apresentação em PDF");
  return changes;
}

export function changedProfileFields(before: ProfileInput, after: ProfileInput): string[] {
  const changes: string[] = (Object.keys(textFields) as (keyof typeof textFields)[])
    .filter(field => before[field] !== after[field]).map(field => textFields[field]);

  if (before.short_description !== after.short_description || before.full_description !== after.full_description) {
    changes.push("Descrição");
  }
  if (Boolean(before.serves_online) !== Boolean(after.serves_online)) changes.push("Atendimento online");

  const cities = (profile: ProfileInput) => [profile.city, ...profile.service_areas.map(area => area.city)];
  if (JSON.stringify(cities(before)) !== JSON.stringify(cities(after))) changes.push("Cidades atendidas");
  for (const [kind, label] of [["avatar", "Foto de perfil"], ["logo", "Logo da empresa"]] as const) {
    if (before.documents.find(doc => doc.kind === kind)?.asset_id !== after.documents.find(doc => doc.kind === kind)?.asset_id) {
      changes.push(label);
    }
  }

  const previous = new Map(before.services.map(service => [service.service_id, service]));
  const currentIds = new Set(after.services.flatMap(service => service.service_id ? [service.service_id] : []));
  for (const service of before.services) {
    if (service.service_id && !currentIds.has(service.service_id)) {
      changes.push(`Serviço removido: ${service.title.trim() || "Sem nome"}`);
    }
  }
  for (const service of after.services) {
    const original = service.service_id ? previous.get(service.service_id) : undefined;
    const title = service.title.trim() || "Sem nome";
    if (!original) changes.push(`Serviço adicionado: ${title}`);
    else {
      const fields = serviceChanges(original, service);
      if (fields.length) changes.push(`Serviço ${title}: ${fields.join(", ")}`);
    }
  }
  const order = (services: Service[]) => services.map(service => service.service_id)
    .filter(id => id && currentIds.has(id) && previous.has(id));
  if (JSON.stringify(order(before.services)) !== JSON.stringify(order(after.services))) {
    changes.push("Ordem dos serviços");
  }
  return changes;
}
