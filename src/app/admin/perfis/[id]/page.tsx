import { notFound } from "next/navigation";
import { WhatsAppIcon } from "@/components/whatsapp-icon";
import { requireAdmin } from "@/lib/security/auth";
import { contactLink } from "@/lib/security/contacts";
import { deleteProviderProfile } from "@/features/moderation/actions";
import { statusNames } from "@/types/domain";
import { ReviewDecision } from "./review-decision";
import styles from "./review.module.css";

type ReviewFile = { public_key: string };
type ReviewDocument = { id: string; kind: string; file_assets: ReviewFile | null };
type ReviewService = {
  id: string;
  title: string;
  description: string;
  categories: { name: string } | null;
  service_photos: { id: string; alt_text: string; file_assets: ReviewFile | null }[];
};

export default async function Review({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { client, user } = await requireAdmin();
  const { data: profile } = await client.from("provider_profiles").select("*").eq("id", id).maybeSingle();
  if (!profile) notFound();

  const revisions = () => client.from("provider_revisions")
    .select("*,service_revisions(*,categories(name),service_photos(*,file_assets(public_key))),provider_documents(*,file_assets(public_key))")
    .eq("provider_id", id);
  const pending = await revisions().eq("state", "pending_review").maybeSingle();
  const review = pending.data || pending.error
    ? pending
    : await revisions().order("created_at", { ascending: false }).order("id").limit(1).maybeSingle();
  if (review.error) throw new Error("ADMIN_REVIEW_UNAVAILABLE");

  const revision = review.data;
  const { data: history } = await client.from("moderation_decisions").select("*")
    .eq("provider_id", id).order("created_at", { ascending: false }).limit(30);
  const own = profile.owner_user_id === user.id;
  const whatsapp = revision && (
    contactLink("whatsapp", revision.public_phone) ?? contactLink("whatsapp", revision.public_whatsapp)
  );
  const contacts = revision
    ? [...new Set([revision.public_email, revision.public_phone, revision.public_whatsapp].filter(Boolean))]
    : [];

  return (
    <div className={`editor ${styles.review}`}>
      <h1>{revision?.display_name || "Perfil em preparação"}</h1>
      <div className={`actions ${styles.headingActions}`}>
        <span className="badge">Prestador: {statusNames[profile.status]} · Versão: {revision ? statusNames[revision.state] : "Sem versão"}</span>
        {whatsapp && <a className="button" href={whatsapp} target="_blank" rel="noopener noreferrer">
          <WhatsAppIcon /> Falar pelo WhatsApp
        </a>}
      </div>
      {own && <p className="notice">Você não pode moderar seu próprio perfil.</p>}
      {revision && <>
        <section>
          <h2>Dados enviados</h2>
          <p>{[revision.provider_type === "business" ? "Empresa" : "Profissional", revision.professional_name, revision.business_name].filter(Boolean).join(" · ")}</p>
          {revision.short_description && <p>{revision.short_description}</p>}
          {revision.full_description && <p className={styles.multiline}>{revision.full_description}</p>}
          <p>{[revision.city, revision.region, revision.country].filter(Boolean).join(" · ")}</p>
          {contacts.length > 0 && <p>{contacts.join(" · ")}</p>}
          {revision.website_url && <p>{revision.website_url}</p>}
          {revision.instagram_username && <p>Instagram: @{revision.instagram_username}</p>}
          {(revision.provider_documents as ReviewDocument[]).map(({ id, kind, file_assets: file }) => {
            if (!file) return null;
            const url = `/api/arquivos/${file.public_key}`;
            return kind === "presentation"
              ? <p key={id}><a href={url}>Baixar PDF para revisão</a></p>
              : <img key={id} src={url} alt={kind === "avatar" ? "Foto enviada" : "Logo enviado"}
                  width={120} height={120} className={styles.documentImage} />;
          })}
        </section>
        {(revision.service_revisions as ReviewService[]).map(service => <section key={service.id}>
          <h2>{service.title}</h2>
          {service.categories && <p>{service.categories.name}</p>}
          <p className={styles.multiline}>{service.description}</p>
          <div className="gallery">
            {service.service_photos.map(photo => photo.file_assets && <img key={photo.id}
              src={`/api/arquivos/${photo.file_assets.public_key}`} alt={photo.alt_text || service.title}
              width={400} height={260} />)}
          </div>
        </section>)}
        {revision.state === "pending_review" && !own && <ReviewDecision revision={revision.id} />}
      </>}
      <section>
        <h2>Histórico de decisões</h2>
        {history?.map(entry => <div key={entry.id}>
          <p><strong>{statusNames[entry.decision] || entry.decision}</strong> · {new Date(entry.created_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>
          {entry.internal_note && <p className={styles.multiline}>{entry.internal_note}</p>}
          {entry.provider_message && <p className={styles.multiline}>{entry.provider_message}</p>}
        </div>)}
      </section>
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
