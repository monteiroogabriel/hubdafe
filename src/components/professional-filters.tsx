"use client";

import { Search, SlidersHorizontal } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { directoryHref, normalizeDirectoryText, readDirectoryFilters, type DirectoryFilters } from "@/lib/directory-filters";
import type { Category, DirectoryProfile } from "@/types/domain";
import { ProviderCard } from "./provider-card";
import styles from "@/app/profissionais/professionals.module.css";

const pageSize = 20;

export function ProfessionalFilters({ initial, categories, profiles, fromHighlights }: {
  initial: DirectoryFilters;
  categories: Pick<Category, "slug" | "name">[];
  profiles: DirectoryProfile[] | null;
  fromHighlights: boolean;
}) {
  const [filters, setFilters] = useState(initial);
  const [highlightSource, setHighlightSource] = useState(fromHighlights);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const deferredQuery = useDeferredValue(filters.query);
  const selectedCategory = categories.find(item => item.slug === filters.category);

  const index = useMemo(() => profiles?.map(profile => ({
    profile,
    terms: [profile.display_name, profile.professional_name, profile.business_name, ...profile.service_titles]
      .map(normalizeDirectoryText),
    cities: [profile.city, ...profile.cities].map(normalizeDirectoryText),
  })) ?? [], [profiles]);

  const query = normalizeDirectoryText(deferredQuery);
  const city = normalizeDirectoryText(filters.city);
  const category = filters.category;
  const words = useMemo(() => query.split(/\s+/).filter(Boolean), [query]);
  const results = useMemo(() => index.filter(({ profile, terms, cities }) =>
    (!filters.online || profile.serves_online)
    && (!category || profile.category_slugs.includes(category))
    && (!city || cities.some(name => name.includes(city)))
    && words.every(word => terms.some(term => term.includes(word))),
  ), [category, city, index, words, filters.online]);
  const totalPages = Math.max(1, Math.ceil(results.length / pageSize));
  const currentPage = Math.min(filters.page, totalPages);
  const start = (currentPage - 1) * pageSize;
  const activeFilters = [
    filters.category && (selectedCategory?.name ?? "Categoria indisponível"),
    filters.city.trim(),
    filters.online && "Atendimento online",
  ].filter(Boolean);
  const hasFilters = Boolean(filters.query.trim() || activeFilters.length);
  const directoryQuery = directoryHref({ ...filters, page: currentPage }, highlightSource).slice("/profissionais".length);

  useEffect(() => {
    function restore() {
      const params = new URLSearchParams(window.location.search);
      setFilters(readDirectoryFilters(key => params.get(key)));
      setHighlightSource(params.get("origem") === "destaques");
    }

    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  function update(next: DirectoryFilters, keepHighlight = highlightSource) {
    setFilters(next);
    window.history.replaceState(null, "", directoryHref(next, keepHighlight));
  }

  function paginate(page: number) {
    const next = { ...filters, page };
    setFilters(next);
    window.history.pushState(null, "", directoryHref(next, highlightSource));
    document.getElementById("directory-results")?.scrollIntoView({ block: "start", behavior: "instant" });
  }

  return (
    <>
      <form className={styles.filters} action="/profissionais" onSubmit={event => event.preventDefault()}>
        <div className={styles.searchRow}>
          <label className="field">
            Serviço ou profissional
            <input ref={search} name="q" value={filters.query} maxLength={100} type="search"
              placeholder="Ex.: eletricista"
              onChange={event => update({ ...filters, query: event.target.value, page: 1 })} />
          </label>
          <button type="button" className="button secondary" aria-expanded={filtersOpen}
            aria-controls="directory-filters" onClick={() => setFiltersOpen(!filtersOpen)}>
            <SlidersHorizontal size={17} aria-hidden="true" />
            Filtros{activeFilters.length > 0 && ` (${activeFilters.length})`}
          </button>
        </div>

        <div id="directory-filters" className={styles.filterOptions} hidden={!filtersOpen}>
          <label className="field">
            Categoria
            <select name="categoria" value={filters.category} onChange={event => {
              setHighlightSource(false);
              update({ ...filters, category: event.target.value, page: 1 }, false);
            }}>
              <option value="">Todas as categorias</option>
              {categories.map(item => <option key={item.slug} value={item.slug}>{item.name}</option>)}
              {filters.category && !selectedCategory && <option value={filters.category}>Categoria indisponível</option>}
            </select>
          </label>
          <label className="field">
            Cidade
            <input name="cidade" value={filters.city} maxLength={100} type="search" placeholder="Em qualquer cidade"
              onChange={event => update({ ...filters, city: event.target.value, page: 1 })} />
          </label>
          <button type="button" role="switch" className={styles.onlineFilter} aria-checked={!!filters.online}
            onClick={() => update({ ...filters, online: !filters.online, page: 1 })}>
            Atendimento online
            <span className="service-switch" aria-hidden="true"><span /></span>
          </button>
        </div>
      </form>

      <div id="directory-results">
        {hasFilters && (
          <div className={styles.activeFilters}>
            {activeFilters.length > 0 && <ul aria-label="Filtros ativos">{activeFilters.map((label, index) => (
              <li key={index} className="pill">{label}</li>
            ))}</ul>}
            <button type="button" className={styles.clearFilters} onClick={() => {
              search.current?.focus();
              setHighlightSource(false);
              update({ query: "", category: "", city: "", page: 1 }, false);
            }}>Limpar filtros</button>
          </div>
        )}
        {profiles === null ? (
          <p className="notice" role="status">A busca de profissionais está temporariamente indisponível. Tente novamente mais tarde.</p>
        ) : results.length > 0 ? (
          <>
            <p role="status">{results.length} {results.length === 1 ? "profissional encontrado" : "profissionais encontrados"}</p>
            <div className={styles.cards}>
              {results.slice(start, start + pageSize).map(({ profile }) => (
                <ProviderCard key={profile.slug} profile={profile} directoryQuery={directoryQuery}
                  matchedService={words.length ? profile.service_titles.find(title => {
                    const normalizedTitle = normalizeDirectoryText(title);
                    return words.some(word => normalizedTitle.includes(word));
                  }) : undefined} />
              ))}
            </div>
            {totalPages > 1 && <nav className="pagination" aria-label="Paginação">
              <button className="button secondary small" type="button" disabled={currentPage === 1}
                onClick={() => paginate(currentPage - 1)}>Anterior</button>
              <span>Página {currentPage} de {totalPages}</span>
              <button className="button secondary small" type="button" disabled={currentPage === totalPages}
                onClick={() => paginate(currentPage + 1)}>Próxima</button>
            </nav>}
          </>
        ) : (
          <div className="empty">
            <Search size={30} aria-hidden="true" />
            <h2 role="status">{profiles.length ? "Nenhum profissional encontrado" : "Ainda não há profissionais publicados"}</h2>
            <p>{profiles.length ? "Tente outro serviço, cidade ou categoria." : "Os perfis vão aparecer aqui depois da aprovação da comunidade."}</p>
          </div>
        )}
      </div>
    </>
  );
}
