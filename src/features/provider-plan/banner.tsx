import { requireUser } from '@/lib/security/auth';
import Link from 'next/link';
import { Clock3 } from 'lucide-react';
import { providerPlanPath } from './plan';
import styles from './plan.module.css';
function remainingDays(createdAt: string) { return Math.max(0, Math.ceil((Date.parse(createdAt) + 7 * 86400000 - Date.now()) / 86400000)); }
export async function PlanBanner() {
  const {client,user} = await requireUser();
  const {data:roles} = await client.from('user_roles').select('role').eq('user_id',user.id);
  if (roles?.some(r=>r.role==='administrator')) return null;
  const {data:paid} = await client.from('plan_pix_orders').select('valid_until').eq('status','processed').eq('status_detail','accredited').eq('environment','production').order('valid_until',{ascending:false}).limit(1);
  if (paid?.[0]?.valid_until && Date.parse(paid[0].valid_until)>new Date().getTime()) return null;
  const days=remainingDays(user.created_at);
  return <aside className={styles.banner} aria-label="Período de teste"><Clock3 size={18} aria-hidden="true"/><strong>{days ? `Restam ${days} ${days===1?'dia':'dias'} de teste` : 'Seu período de teste terminou'}</strong><Link href={providerPlanPath}>Ver meu plano →</Link></aside>;
}
