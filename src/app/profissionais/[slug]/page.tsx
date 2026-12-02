import Link from "next/link";
import { notFound } from "next/navigation";
import { ServicePresentation } from "@/components/service-presentation";
import { WhatsAppIcon } from "@/components/whatsapp-icon";
import { directoryHref, readDirectoryFilters } from "@/lib/directory-filters";
import { publicProfile } from "@/features/providers/queries";
import { contactLink } from "@/lib/security/contacts";
import styles from "../professionals.module.css";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const profile = await publicProfile(slug);
  if (!profile) return { title: "Perfil indisponível", robots: { index: false, follow: false } };
  return {
    title: profile.display_name,
    description: profile.short_description,
    alternates: { canonical: `/profissionais/${slug}` },
    openGraph: { title: profile.display_name, description: profile.short_description },
  };
}

export default async function Profile({ params, searchParams }: Props) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  function read(key: string) {
    const value = query[key];
    return Array.isArray(value) ? value[0] : value;
  }
  const backToDirectory = directoryHref(readDirectoryFilters(read), read("origem") === "destaques");
  const profile = await publicProfile(slug);
  if (!profile) notFound();
  const avatar = profile.documents.find(doc => doc.kind === "avatar") ?? profile.documents.find(doc => doc.kind === "logo");
  const pdf = profile.documents.find(doc => doc.kind === "presentation");
  const whatsapp = contactLink("whatsapp", profile.public_phone) ?? contactLink("whatsapp", profile.public_whatsapp);
  const links = [
    { href: whatsapp, label: "Falar pelo WhatsApp", external: true, whatsapp: true },
    { href: contactLink("email", profile.public_email), label: "Enviar e-mail" },
    { href: contactLink("website", profile.website_url), label: "Visitar site", external: true },
    { href: contactLink("instagram", profile.instagram_username ?? ""), label: "Ver Instagram", external: true },
  ].filter((link): link is typeof link & { href: string } => Boolean(link.href));
  const cities = [...new Set([profile.city, ...profile.service_areas.map(area => area.city)].filter(Boolean))];

  return (
    <div className={`container page ${styles.page}`}>
      <div className="breadcrumbs"><Link href={backToDirectory}>{backToDirectory.includes("?") ? "Voltar aos resultados" : "Encontrar serviços"}</Link> / {profile.display_name}</div>
      <div className={`profile-header ${styles.profileHeader}`}>
        <div>
          {avatar && <img className="avatar" src={`/api/arquivos/${avatar.key}`} alt="" width={96} height={96} />}
          <p className="badge">Vínculo com o HUB da Fé validado</p>
          <h1>{profile.display_name}</h1>
          <p className={styles.serviceDescription}>{profile.short_description}</p>
          {profile.serves_online && <p className="pill">Atendimento online</p>}
          {cities.length > 0 && <p>Cidades atendidas: {cities.join(", ")}{profile.region ? ` · ${profile.region}` : ""}</p>}
        </div>
        <aside className="card">
          <h2 style={{ fontSize: "1.4rem" }}>Vamos conversar?</h2>
          <p>Fale diretamente com o profissional.</p>
          <div className="contacts">
            {links.map(({ href, label, external, whatsapp }, index) => (
              <a className={index === 0 ? "button" : "button secondary"} href={href}
                key={label} rel="noopener noreferrer" target={external ? "_blank" : undefined}>
                {whatsapp && <WhatsAppIcon />} {label}
              </a>
            ))}
            {pdf && <a className="button secondary" href={`/api/arquivos/${pdf.key}`}>Baixar apresentação PDF</a>}
          </div>
          <p className="fine" style={{ marginTop: 18 }}>A validação confirma o vínculo comunitário. A contratação é realizada diretamente com o profissional.</p>
        </aside>
      </div>
      {profile.full_description && profile.full_description.trim() !== profile.short_description.trim() && (
        <section className={styles.profileDetails}>
          <h2>Sobre o profissional</h2>
          <p className={styles.serviceDescription}>{profile.full_description}</p>
        </section>
      )}
      <h2>Serviços</h2>
      {profile.services.map(service => (
        <article className={`card service-detail ${styles.service}`} key={service.key}>
          <span className="pill">{service.category}</span>
          <h3>{service.title}</h3>
          <p className={styles.serviceDescription}>{service.description}</p>
          {service.photos.length > 0 && <div className={`gallery ${styles.photos}`}>
            {service.photos.map(photo => <img key={photo.key} src={`/api/arquivos/${photo.key}`}
              alt={photo.alt || service.title} loading="lazy" width={400} height={260} />)}
          </div>}
          {service.presentation_key && <ServicePresentation key={service.presentation_key} fileKey={service.presentation_key} title={service.title} />}
        </article>
      ))}
    </div>
  );
}
