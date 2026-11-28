import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { requireAdmin } from "@/lib/security/auth";
import { statusNames } from "@/types/domain";
import { ReviewFilter } from "./review-filter";
import styles from "./reviews.module.css";

const reviewFilters = [
  { value: "todos", metric: "total", label: "Prestadores" },
  { value: "approved", metric: "approved", label: "Aprovados" },
  { value: "revisoes", metric: "pending_revisions", label: "Revisões pendentes" },
] as const;
const reviewGroups = [
  ["pending_review", "Revisões pendentes"],
  ["draft", "Rascunhos"],
  ["approved", "Aprovados"],
  ["rejected", "Precisam de correção"],
  ["suspended", "Suspensos"],
] as const;
const pageSize = 20;

export default async function Admin({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const page = Math.min(10_000, Math.max(1, Math.floor(Number(params.pagina) || 1)));
  const showAll = { value: "mostrar-todos", label: "Mostrar todos" };
  const filterOptions = [showAll, ...reviewFilters];
  const filter = filterOptions.find(option => option.value === params.estado)?.value ?? showAll.value;
  const pendingOnly = filter === "revisoes";
  const { client } = await requireAdmin();

  const revisionsJoin = pendingOnly ? "!provider_revisions_provider_id_fkey!inner" : "!provider_revisions_provider_id_fkey";
  let query = client.from("provider_profiles")
    .select(`id,status,revisions:provider_revisions${revisionsJoin}(id,display_name,state)`, { count: "exact" })
    .order(pendingOnly ? "updated_at" : "created_at", { ascending: false })
    .order("id")
    .order("created_at", { referencedTable: "revisions", ascending: false })
    .order("id", { referencedTable: "revisions" });
  if (pendingOnly) query = query.eq("revisions.state", "pending_review");
  else if (filter === "approved") query = query.eq("status", "approved");

  const [{ data: metrics }, { data, error, count }] = await Promise.all([
    client.rpc("admin_metrics"),
    query.range((page - 1) * pageSize, page * pageSize - 1),
  ]);
  if (error) throw new Error("ADMIN_UNAVAILABLE");
  const counts = metrics as Record<string, number> | null;

  const entries = (data ?? []).map(profile => {
    const revisions = profile.revisions as unknown as { display_name: string; state: string }[];
    const pending = revisions.find(item => item.state === "pending_review");
    const group = pending && profile.status !== "suspended" ? "pending_review" : profile.status;
    return { profile, pending, group, revision: pending ?? revisions[0] };
  });

  return <>
    <h1>Revisão de prestadores</h1>
    <p>Avalie o vínculo com a igreja e os dados enviados antes de publicar.</p>
    {params.notice === "error" && <p className="notice error" role="status">A operação não foi concluída. Confira o estado da revisão, a validação do vínculo e a mensagem ao prestador.</p>}
    {params.notice === "saved" && <p className="notice success" role="status">Decisão registrada.</p>}
    {params.notice === "deleted" && <p className="notice success" role="status">Perfil excluído.</p>}
    {params.notice === "delete_failed" && <p className="notice error" role="alert">Não foi possível excluir o perfil. Atualize a lista e confira se ele ainda está disponível.</p>}
    <dl className={styles.metrics} aria-label="Resumo de prestadores">
      {reviewFilters.map(({ metric, label }) =>
        <div key={metric}>
          <dt>{label}</dt>
          <dd>{counts?.[metric] ?? "—"}</dd>
        </div>
      )}
    </dl>
    <ReviewFilter value={filter} options={filterOptions} />
    {!data?.length && <p className="notice">{pendingOnly ? "Nenhuma revisão aguardando decisão." : "Nenhum prestador encontrado."}</p>}
    {reviewGroups.map(([state, label]) => {
      const profiles = entries.filter(entry => entry.group === state);
      if (!profiles.length) return null;
      return <section key={state} className={styles.group} data-state={state} aria-labelledby={state}>
        <h2 id={state}>{label}</h2>
        <ul className={styles.list}>
          {profiles.map(({ profile, revision, pending }) => <li key={profile.id}>
            <Link className={styles.row} href={`/admin/perfis/${profile.id}`}>
              <div className={styles.profile}>
                <strong>{revision?.display_name || "Perfil sem nome"}</strong>
                {pending && profile.status !== "pending_review" &&
                  <small>{statusNames[profile.status]} · Alterações em revisão</small>}
              </div>
              <span className={styles.action}>
                {pending ? "Revisar" : "Ver perfil"} <ChevronRight size={19} aria-hidden="true" />
              </span>
            </Link>
          </li>)}
        </ul>
      </section>;
    })}
    {(page > 1 || page * pageSize < (count || 0)) && (
      <nav className="pagination" aria-label="Páginas de prestadores">
        {page > 1 && <Link href={`?estado=${filter}&pagina=${page - 1}`}>Anterior</Link>}
        {page * pageSize < (count || 0) && <Link href={`?estado=${filter}&pagina=${page + 1}`}>Próxima</Link>}
      </nav>
    )}
  </>;
}
