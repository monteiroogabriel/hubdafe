import Link from "next/link";
import { BadgeCheck, MapPin } from "lucide-react";
import type { DirectoryProfile } from "@/types/domain";

export function ProviderCard({ profile, directoryQuery, matchedService }: {
  profile: DirectoryProfile;
  directoryQuery: string;
  matchedService?: string;
}) {
  const cities = [...new Set([profile.city, ...profile.cities].filter(Boolean))];
  const href = `/profissionais/${profile.slug}${directoryQuery}`;

  return (
    <article className="card">
      {profile.image_key
        ? <img className="avatar" src={`/api/arquivos/${profile.image_key}`} alt="" width={62} height={62} loading="lazy" />
        : <div className="avatar" aria-hidden="true">{profile.display_name.slice(0, 2).toUpperCase()}</div>}
      <h3><Link href={href}>{profile.display_name}</Link></h3>
      {matchedService && <p><strong>{matchedService}</strong></p>}
      <p>{profile.short_description}</p>
      {cities.length > 0 && <p className="micro"><MapPin size={14} aria-hidden="true" /> {cities.join(", ")}{profile.region ? `, ${profile.region}` : ""}</p>}
      <div className="actions">
        <span className="pill"><BadgeCheck size={15} aria-hidden="true" /> Membro validado</span>
        {profile.serves_online && <span className="pill">Atendimento online</span>}
      </div>
      <Link className="button secondary small" href={href} aria-label={`Conhecer profissional: ${profile.display_name}`}>
        Conhecer profissional
      </Link>
    </article>
  );
}
