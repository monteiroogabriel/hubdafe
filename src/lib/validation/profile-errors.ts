import type { z } from "zod";
import type { ProfileInput } from "./schemas";

const fieldLabels: Record<string, string> = {
  display_name: "Nome exibido", short_description: "Descrição", full_description: "Descrição",
  professional_name: "Nome profissional", business_name: "Nome da empresa",
  title: "Nome do serviço", description: "Descrição do serviço", alt_text: "Descrição da foto",
  city: "Cidade", region: "Estado",
};

function fieldMessage(issue: z.core.$ZodIssue, field: string): string {
  switch (field) {
    case "provider_type": return "Selecione o tipo de perfil.";
    case "category_id": return "Selecione uma categoria.";
    case "public_phone":
    case "public_whatsapp": return "Informe um número de contato válido com DDD.";
    case "public_email": return "Informe um endereço de e-mail válido.";
    case "website_url": return "Informe um site HTTPS válido, como exemplo.com.br, ou deixe em branco.";
    case "instagram_username": return "Informe apenas o usuário do Instagram, com até 30 caracteres.";
    case "is_active": return "Confira se este serviço deve ficar ativo.";
  }
  if (issue.code === "too_small") return `Informe pelo menos ${issue.minimum} caracteres.`;
  if (issue.code === "too_big") return `Use no máximo ${issue.maximum} caracteres.`;
  const label = fieldLabels[field];
  return label ? `Confira o preenchimento de “${label}”.` : "Confira os dados deste campo.";
}

export function profileFieldErrors(issues: z.core.$ZodIssue[], input?: Partial<ProfileInput>): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const [group, index, field, photoIndex, photoField] = issue.path;
    if (group === "documents") {
      const kind = typeof index === "number" && Array.isArray(input?.documents) ? input.documents[index]?.kind : undefined;
      const slot = kind === "avatar" || kind === "logo" ? `documents.${kind}` : "documents";
      errors[slot] ||= "Remova a imagem inválida ou envie o arquivo novamente.";
    } else if (group === "service_areas") {
      if (field === "region" || field === "country") {
        errors.region ||= "Selecione novamente o estado onde você atende.";
      } else if (typeof index === "number") {
        errors[`city.${index + 1}`] ||= "Remova esta cidade e adicione o nome correto, com até 100 caracteres.";
      } else {
        errors.city ||= "Revise a lista de cidades adicionadas.";
      }
    } else if (group === "services") {
      if (typeof index !== "number") {
        errors.services ||= "Adicione até 20 serviços.";
      } else if (field === "photos") {
        const path = `services.${index}.photos`;
        if (typeof photoIndex === "number" && photoField === "alt_text") {
          errors[`${path}.${photoIndex}.alt_text`] ||= fieldMessage(issue, photoField);
        } else if (typeof photoIndex === "number") {
          errors[`${path}.${photoIndex}`] ||= "Remova esta foto ou envie o arquivo novamente.";
        } else {
          errors[path] ||= "Adicione até 8 fotos por serviço.";
        }
      } else if (field === "service_id" || typeof field !== "string") {
        errors[`services.${index}`] ||= "Remova este serviço e adicione-o novamente.";
      } else {
        errors[`services.${index}.${field}`] ||= fieldMessage(issue, field);
      }
    } else if (group === "country") {
      errors.region ||= "Selecione novamente o estado onde você atende.";
    } else if (group === "city" && input?.city) {
      errors["city.0"] ||= "Remova esta cidade e adicione o nome correto, com até 100 caracteres.";
    } else if (typeof group === "string") {
      const path = group === "public_whatsapp" ? "public_phone" : group === "full_description" ? "short_description" : group;
      errors[path] ||= fieldMessage(issue, group);
    }
  }
  return errors;
}

export function profileSubmissionErrors(data: ProfileInput, consent: boolean): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!data.serves_online && !data.region.trim()) errors.region = "Selecione o estado onde você atende.";
  if (!data.serves_online && !data.city.trim() && !data.service_areas.some(area => area.city.trim())) {
    errors.city = "Adicione pelo menos uma cidade onde você atende.";
  }
  if (!data.public_phone.trim() && !data.public_email.trim()) {
    errors.public_phone = "Informe um número de contato ou um e-mail.";
  }
  if (!data.services.some(service => service.is_active !== false)) {
    errors.services = "Adicione pelo menos um serviço ativo.";
  }
  if (!consent) errors.consent = "Marque a caixa para autorizar a publicação e enviar o perfil para revisão.";
  return errors;
}
