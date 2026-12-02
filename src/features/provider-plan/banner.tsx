import { requireUser } from '@/lib/security/auth';
import Link from 'next/link';
import { Clock3 } from 'lucide-react';
import { providerPlanPath, trialEndsAt } from './plan';
import styles from './plan.module.css';
import { TrialCountdown } from './trial-countdown';
export async function PlanBanner() {
  const {client,user} = await requireUser();
  const {data:roles} = await client.from('user_roles').select('role').eq('user_id',user.id);
  if (roles?.some(r=>r.role==='administrator')) return null;
  const {data:paid} = await client.from('plan_pix_orders').select('valid_until').eq('status','processed').eq('status_detail','accredited').eq('environment','production').order('valid_until',{ascending:false}).limit(1);
  const now = Date.now();
  if (paid?.[0]?.valid_until && Date.parse(paid[0].valid_until) > now) return null;
  const endsAt = trialEndsAt(user.created_at);
  return <aside className={styles.banner} aria-label="Período de teste">
    <Clock3 size={18} aria-hidden="true"/>
    <span className={styles.bannerTitle}>Teste grátis</span>
    <Link href={providerPlanPath}>Meu plano <span aria-hidden="true">→</span></Link>
    <TrialCountdown key={endsAt} endsAt={endsAt} serverNow={now}/>
  </aside>;
}
