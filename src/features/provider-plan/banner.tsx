import { requireUser } from '@/lib/security/auth';
import Link from 'next/link';
import { Clock3 } from 'lucide-react';
import { providerPlanPath } from './plan';
import styles from './plan.module.css';
import { TrialCountdown } from './trial-countdown';
export async function PlanBanner() {
  const {client,user} = await requireUser();
  const {data:roles} = await client.from('user_roles').select('role').eq('user_id',user.id);
  if (roles?.some(r=>r.role==='administrator')) return null;
  const [paid, trial] = await Promise.all([
    client.from('plan_pix_orders').select('valid_until').eq('user_id', user.id).eq('status','processed').eq('status_detail','accredited').eq('environment','production').order('valid_until',{ascending:false}).limit(1),
    client.rpc('my_plan_trial'),
  ]);
  if (trial.error || !trial.data?.ends_at || !trial.data?.server_now) return null;
  const now = Date.parse(trial.data.server_now);
  if (paid.data?.[0]?.valid_until && Date.parse(paid.data[0].valid_until) > now) return null;
  const endsAt: string = trial.data.ends_at;
  return <aside className={styles.banner} aria-label="Período de teste">
    <Clock3 size={18} aria-hidden="true"/>
    <span className={styles.bannerTitle}>Teste grátis</span>
    <Link href={providerPlanPath}>Meu plano <span aria-hidden="true">→</span></Link>
    <TrialCountdown key={endsAt} endsAt={endsAt} serverNow={now}/>
  </aside>;
}
