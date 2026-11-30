"use client";

import { Search } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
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
  const [showNotice, setShowNotice] = useState(fromHighlights);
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
  const results = useMemo(() => {
    const words = query.split(/\s+/).filter(Boolean);
    return index.filter(({ profile, terms, cities }) =>
      (!filters.online || profile.serves_online)
      && (!category || profile.category_slugs.includes(category))
      && (!city || cities.some(name => name.includes(city)))
      && words.every(word => terms.some(term => term.includes(word))),
    );
  }, [category, city, index, query, filters.online]);
  const totalPages = Math.max(1, Math.ceil(results.length / pageSize));
  const currentPage = Math.min(filters.page, totalPages);
  const start = (currentPage - 1) * pageSize;
  const hasFilters = Boolean(filters.query.trim() || filters.category || filters.city.trim() || filters.online);

  useEffect(() => {
    function restore() {
      const params = new URLSearchParams(window.location.search);
      setFilters(readDirectoryFilters(key => params.get(key)));
      setShowNotice(params.get("origem") === "destaques");
    }

    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  function update(next: DirectoryFilters, keepNotice = showNotice) {
    setFilters(next);
    window.history.replaceState(null, "", directoryHref(next, keepNotice));
  }

  function paginate(page: number) {
    const next = { ...filters, page };
    setFilters(next);
    window.history.pushState(null, "", directoryHref(next, showNotice));
    document.getElementById("directory-results")?.scrollIntoView({ block: "start", behavior: "instant" });
  }

  return (
    <>
      <form className={`filters ${styles.filters}`} action="/profissionais" onSubmit={event => event.preventDefault()}>
        <label className="field">
          Serviço ou profissional
          <input name="q" value={filters.query} maxLength={100} type="search"
            placeholder="O que você está procurando?"
            onChange={event => update({ ...filters, query: event.target.value, page: 1 })} />
        </label>
        <label className="field">
          Categoria
          <select name="categoria" value={filters.category} onFocus={() => setShowNotice(false)}
            onPointerDown={() => setShowNotice(false)} onChange={event => {
              setShowNotice(false);
              update({ ...filters, category: event.target.value, page: 1 }, false);
            }}>
            <option value="">Todas as categorias</option>
            {categories.map(item => <option key={item.slug} value={item.slug}>{item.name}</option>)}
            {filters.category && !selectedCategory && <option value={filters.category}>Categoria indisponível</option>}
          </select>
          {showNotice && selectedCategory && (
            <span className={styles.categoryNotice} role="status">
              Categoria aplicada: <strong>{selectedCategory.name}</strong>
            </span>
          )}
        </label>
        <label className="field">
          Cidade
          <input name="cidade" value={filters.city} maxLength={100} type="search" placeholder="Em qualquer cidade"
            onChange={event => update({ ...filters, city: event.target.value, page: 1 })} />
        </label>
        <div className="online-service-field" style={{ margin: 0, padding: 0, border: 0 }}>
          <span id="filter-online-label">Atendimento online</span>
          <button type="button" role="switch" className="service-switch" aria-checked={!!filters.online}
            aria-labelledby="filter-online-label" onClick={() => update({ ...filters, online: !filters.online, page: 1 })}>
            <span aria-hidden="true" />
          </button>
        </div>
      </form>

      <div id="directory-results">
        {profiles === null ? (
          <p className="notice" role="status">A busca de profissionais está temporariamente indisponível. Tente novamente mais tarde.</p>
        ) : results.length > 0 ? (
          <>
            <p role="status">{results.length} {results.length === 1 ? "profissional encontrado" : "profissionais encontrados"}</p>
            <div className={styles.cards}>
              {results.slice(start, start + pageSize).map(({ profile }) => <ProviderCard key={profile.slug} profile={profile} />)}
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
            {hasFilters && profiles.length > 0 && (
              <button type="button" className="button secondary" onClick={() => {
                setShowNotice(false);
                update({ query: "", category: "", city: "", page: 1 }, false);
              }}>Limpar filtros</button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
