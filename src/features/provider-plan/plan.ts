export const trialDays = 7;

export function trialEndsAt(createdAt: string) {
  return new Date(Date.parse(createdAt) + trialDays * 86_400_000).toISOString();
}

export const annualPrice = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
}).format(29.90);

export const providerPlanPath = "/dashboard/plano";
