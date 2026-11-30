import Link from "next/link";
import { MapPin, BadgeCheck } from "lucide-react";
import type { DirectoryProfile } from "@/types/domain";
export function ProviderCard({ profile: p }: { profile: DirectoryProfile }) {
  const cities = [...new Set([p.city,...p.cities].filter(Boolean))];
  return <article className="card">{p.image_key ? <img className="avatar" src={`/api/arquivos/${p.image_key}`} alt="" width={62} height={62} loading="lazy" /> : <div className="avatar" aria-hidden="true">{p.display_name.slice(0,2).toUpperCase()}</div>}<span className="pill"><BadgeCheck size={15} /> Membro validado</span><h3><Link href={`/profissionais/${p.slug}`}>{p.display_name}</Link></h3><p>{p.short_description}</p>{p.serves_online && <p className="pill">Atendimento online</p>}{cities.length > 0 && <p className="micro"><MapPin size={14} style={{ display: "inline" }} /> {cities.join(", ")}{p.region ? `, ${p.region}` : ""}</p>}<Link className="button secondary small" href={`/profissionais/${p.slug}`}>Conhecer profissional</Link></article>;
}
