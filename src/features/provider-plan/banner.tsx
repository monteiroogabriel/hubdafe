import { sessionClient } from '@/lib/supabase/server';
import Link from 'next/link';
import { providerPlanPath } from './plan';
import styles from './plan.module.css';
function remainingDays(createdAt: string) { return Math.max(0, Math.ceil((Date.parse(createdAt) + 7 * 86400000 - Date.now()) / 86400000)); }
export async function PlanBanner({ createdAt }: { createdAt: string }) {
  const client = await sessionClient();
  const { data: paid } = await client.from('plan_pix_orders').select('valid_until').eq('environment','production').eq('status','processed').eq('status_detail','accredited').order('valid_until',{ascending:false}).limit(1);
  const validUntil = paid?.[0]?.valid_until;
  const days = remainingDays(createdAt);
  return <aside className={styles.banner} aria-label="Meu plano"><div className={styles.bannerCopy}><strong>{validUntil && Date.parse(validUntil) > new Date().getTime() ? `Plano ativo até ${new Date(validUntil).toLocaleDateString("pt-BR")}` : days ? `Restam ${days} dias de teste` : 'Período de teste encerrado'}</strong><span>{process.env.MERCADO_PAGO_ENVIRONMENT === "production" ? "Plano anual · R$ 29,90" : "Pix em ambiente de teste"}</span></div><Link href={providerPlanPath} className="inline-link">Meu plano</Link></aside>;
}
