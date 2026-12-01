import { notFound } from "next/navigation";
import { WhatsAppIcon } from "@/components/whatsapp-icon";
import { requireAdmin } from "@/lib/security/auth";
import { contactLink } from "@/lib/security/contacts";
import { deleteProviderProfile } from "@/features/moderation/actions";
import { statusNames } from "@/types/domain";
import { ReviewDecision } from "./review-decision";
import { ReviewComparison, ReviewDetails } from "./review-details";
import type { ReviewRevision } from "./review-data";
import styles from "./review.module.css";

export default async function Review({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { client, user } = await requireAdmin();
  const { data: profile } = await client.from("provider_profiles").select("*").eq("id", id).maybeSingle();
  if (!profile) notFound();

  const revisions = () => client.from("provider_revisions")
    .select("*,provider_service_areas(city,region,country),service_revisions(service_id,title,description,is_active,sort_order,presentation_asset_id,presentation:file_assets!service_revisions_presentation_asset_id_fkey(public_key),categories(name,slug),service_photos(asset_id,alt_text,sort_order,file_assets(public_key))),provider_documents(kind,asset_id,file_assets(public_key))")
    .eq("provider_id", id);
  const pending = await revisions().eq("state", "pending_review").maybeSingle();
  const review = pending.data || pending.error
    ? pending
    : await revisions().order("created_at", { ascending: false }).order("id").limit(1).maybeSingle();
  if (review.error) throw new Error("ADMIN_REVIEW_UNAVAILABLE");

  const revision = review.data as ReviewRevision | null;
  const approvedId = revision?.state === "pending_review" && profile.published_revision_id !== revision.id
    ? profile.published_revision_id : null;
  const [{ data: history }, previous] = await Promise.all([
    client.from("moderation_decisions").select("*").eq("provider_id", id)
      .order("created_at", { ascending: false }).limit(30),
    approvedId ? revisions().eq("id", approvedId).maybeSingle() : null,
  ]);
  if (previous?.error) throw new Error("ADMIN_REVIEW_UNAVAILABLE");
  const approved = previous?.data as ReviewRevision | null | undefined;
  const own = profile.owner_user_id === user.id;
  const whatsapp = revision && (
    contactLink("whatsapp", revision.public_phone) ?? contactLink("whatsapp", revision.public_whatsapp)
  );

  return (
    <div className={`editor ${styles.review}`}>
      <h1>{revision?.display_name || "Perfil em preparação"}</h1>
      <div className={`actions ${styles.headingActions}`}>
        <span className="badge">Prestador: {statusNames[profile.status]} · Versão: {revision ? statusNames[revision.state] : "Sem versão"}</span>
        {whatsapp && <a className="button" href={whatsapp} target="_blank" rel="noopener noreferrer">
          <WhatsAppIcon /> Falar pelo WhatsApp
        </a>}
      </div>
      {revision && <>
        {approved && <ReviewComparison approved={approved} pending={revision} />}
        {approved ? <details className={styles.allFields}>
          <summary>Ver todos os dados da versão em revisão</summary>
          <ReviewDetails revision={revision} />
        </details> : <ReviewDetails revision={revision} />}
        {revision.state === "pending_review" && <ReviewDecision revision={revision.id} allowReject={!own} />}
      </>}
      <details className="card" style={{ marginBottom: 12 }}>
        <summary>Histórico de decisões</summary>
        {!history?.length && <p>Nenhuma decisão registrada.</p>}
        {history?.map(entry => <div key={entry.id}>
          <p><strong>{statusNames[entry.decision] || entry.decision}</strong> · {new Date(entry.created_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>
          {entry.provider_message && <p className={styles.multiline}><strong>Mensagem ao prestador</strong><br />{entry.provider_message}</p>}
          {entry.internal_note && <p className={styles.multiline}><strong>Nota interna</strong><br />{entry.internal_note}</p>}
        </div>)}
      </details>
      {!own && <details className="card">
        <summary>Excluir perfil de prestador</summary>
        <form action={deleteProviderProfile}>
          <input type="hidden" name="provider" value={profile.id} />
          <p>O perfil, seus serviços, revisões e pedidos antigos vinculados serão excluídos definitivamente. A conta de acesso será preservada.</p>
          <label className="check"><input type="checkbox" name="confirm" required />
            Confirmo a exclusão de {revision?.display_name || profile.slug}.
          </label>
          <button className="button danger">Excluir perfil definitivamente</button>
        </form>
      </details>}
    </div>
  );
}
