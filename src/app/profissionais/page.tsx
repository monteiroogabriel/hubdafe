import Link from "next/link";
import { categories, directoryIndex } from "@/features/providers/queries";
import { ProfessionalFilters } from "@/components/professional-filters";
import { readDirectoryFilters } from "@/lib/directory-filters";
import styles from "./professionals.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Encontre profissionais", alternates: { canonical: "/profissionais" } };

type SearchParams = Record<string, string | string[] | undefined>;

export default async function Directory({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, profiles, availableCategories] = await Promise.all([searchParams, directoryIndex(), categories()]);
  const read = (key: string) => {
    const value = params[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const filters = readDirectoryFilters(read);
  const fromHighlights = read("origem") === "destaques";

  return (
    <div className={`container page ${styles.page}`}>
      <div className="breadcrumbs"><Link href="/">Início</Link> / Encontrar serviços</div>
      <div className="page-head">
        <h1>Encontre profissionais</h1>
        <p>Busque por nome, serviço ou cidade.</p>
      </div>
      <ProfessionalFilters key={JSON.stringify([filters, fromHighlights])} initial={filters}
        categories={availableCategories.map(({ slug, name }) => ({ slug, name }))}
        profiles={profiles} fromHighlights={fromHighlights} />
    </div>
  );
}
