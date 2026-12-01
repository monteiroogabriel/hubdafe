import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { trialDays } from "@/features/provider-plan/plan";
import { backendConfigured, providerPlanPreviewEnabled } from "@/lib/env";

export const metadata = { title: "Cadastro de prestador" };

export default async function Signup({ searchParams }: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const configured = backendConfigured();

  return (
    <div className="form-shell">
      <p className="eyebrow">Sua próxima conexão começa aqui</p>
      <h1>Crie sua conta.</h1>
      <p>Crie sua conta para oferecer serviços à comunidade. A liderança avalia seu perfil antes da publicação.</p>
      {params.plano === 'pago' ? <p className="notice">Já pagou pelo Pix? Cadastre-se com o mesmo e-mail do pagamento e confirme seu endereço para vincular o plano.</p> : providerPlanPreviewEnabled() && <p className="fine">Comece com {trialDays} dias grátis. Sem pagamento para criar a conta.</p>}
      {!configured && <p className="notice">As inscrições estarão disponíveis quando a preparação do diretório estiver concluída.</p>}
      {params.notice && <p className="notice error">Não foi possível concluir o cadastro. Verifique os dados e tente novamente.</p>}
      <AuthForm mode="signup" configured={configured} />
      <p style={{ marginTop: 20 }}>Já tem conta? <Link href="/entrar">Entrar</Link></p>
      <p className="fine"><Link href="/privacidade">Privacidade</Link> · <Link href="/termos">Termos de uso</Link></p>
    </div>
  );
}
