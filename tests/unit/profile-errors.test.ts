import { expect, it } from "vitest";
import { profileFieldErrors, profileSubmissionErrors } from "@/lib/validation/profile-errors";
import { profileDraftSchema, profileSchema, type ProfileInput } from "@/lib/validation/schemas";

const profile: ProfileInput = {
  provider_type: "individual",
  display_name: "Profissional de teste",
  short_description: "Faço manutenção residencial.",
  public_email: "teste@example.com",
  public_phone: "",
  public_whatsapp: "",
  website_url: "",
  country: "BR",
  region: "SP",
  city: "Osasco",
  service_areas: [],
  services: [{
    title: "Reparos",
    description: "Faço pequenos reparos.",
    category_id: "a7d54d07-1807-4b3e-8418-0e1c6558188f",
    photos: [],
  }],
  documents: [],
};

it("links validation issues to the affected contact, city, image and service fields", () => {
  const input: ProfileInput = {
    ...profile,
    short_description: "Curta",
    public_whatsapp: "123",
    service_areas: [{ city: "a".repeat(101), country: "BR", region: "SP" }],
    documents: [{ kind: "logo", asset_id: "invalid" }],
    services: [
      ...profile.services,
      { title: "", description: "Curta", category_id: "", photos: [{ asset_id: "invalid", alt_text: "a".repeat(201) }] },
    ],
  };
  const parsed = profileSchema.safeParse(input);
  expect(parsed.success).toBe(false);
  if (parsed.success) throw new Error("Expected invalid profile");
  const errors = profileFieldErrors(parsed.error.issues, input);
  expect(errors).toEqual({
    short_description: "Informe pelo menos 10 caracteres.",
    public_phone: "Informe um número de contato válido com DDD.",
    "city.1": expect.any(String),
    "documents.logo": expect.any(String),
    "services.1.title": "Informe pelo menos 2 caracteres.",
    "services.1.description": "Informe pelo menos 10 caracteres.",
    "services.1.category_id": "Selecione uma categoria.",
    "services.1.photos.0": expect.any(String),
    "services.1.photos.0.alt_text": "Use no máximo 200 caracteres.",
  });
});

it("keeps initial drafts optional while pointing out what is required to submit", () => {
  const input: ProfileInput = {
    ...profile, display_name: "", short_description: "", public_email: "", region: "", city: "", services: [],
  };
  expect(profileDraftSchema.safeParse(input).success).toBe(true);
  expect(profileSubmissionErrors(input, false)).toEqual({
    region: expect.any(String),
    city: expect.any(String),
    public_phone: expect.any(String),
    services: expect.any(String),
    consent: expect.any(String),
  });
  expect(profileSubmissionErrors(profile, true)).toEqual({});
  expect(profileSubmissionErrors({ ...profile, serves_online: true, city: "", region: "" }, true)).toEqual({});
  expect(profileSubmissionErrors({ ...profile, serves_online: false, city: "", region: "" }, true))
    .toEqual({ city: expect.any(String), region: expect.any(String) });
});
