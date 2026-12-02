import { SecurityPanel } from "@/components/security-panel";
import { requireUser } from "@/lib/security/auth";
export default async function Security({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { user } = await requireUser();
  const params = await searchParams;
  return <>
    <h1>Conta e segurança</h1>
    <p>Atualize os dados usados para entrar no HUB da Fé.</p>
    {params.notice === "email-updated" && <p className="notice" role="status">Novo e-mail confirmado e atualizado. Use esse endereço no próximo acesso.</p>}
    <SecurityPanel email={user.email || ""} />
  </>;
}
