export type DirectoryFilters = { query: string; category: string; city: string; page: number; online?: boolean };

export function readDirectoryFilters(get: (key: string) => string | null | undefined): DirectoryFilters {
  return {
    query: get("q")?.slice(0, 100) ?? "",
    category: get("categoria")?.trim().slice(0, 100) ?? "",
    city: get("cidade")?.slice(0, 100) ?? "",
    online: get("online") === "1",
    page: Math.max(1, Math.floor(Number(get("pagina")) || 1)),
  };
}

export function directoryHref(filters: DirectoryFilters, fromHighlights: boolean) {
  const params = new URLSearchParams();
  if (filters.query.trim()) params.set("q", filters.query.trim());
  if (filters.category) params.set("categoria", filters.category);
  if (filters.city.trim()) params.set("cidade", filters.city.trim());
  if (filters.online) params.set("online", "1");
  if (filters.page > 1) params.set("pagina", String(filters.page));
  if (fromHighlights && filters.category) params.set("origem", "destaques");
  return params.size ? `/profissionais?${params}` : "/profissionais";
}

export function normalizeDirectoryText(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR").trim();
}
