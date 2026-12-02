import { CheckCircle2, Clock3, CalendarDays } from 'lucide-react';
import { planDate, planState, type PlanData } from './state';
import styles from './plan.module.css';
export function PlanStatusCard({data}:{data:PlanData}){
 const state=planState(data);const Icon=state.active?CheckCircle2:Clock3;
 return <section className={styles.subscriptionStatus} data-state={state.status} aria-label="Situação do plano">
  <div className={styles.subscriptionTop}><span className={styles.subscriptionIcon}><Icon size={25} aria-hidden="true"/></span><span className={styles.planBadge}>{state.badge}</span></div>
  <h2>{state.title}</h2><p>{state.description}</p>
  <dl className={styles.planDates}>
   <div><dt><CalendarDays size={15} aria-hidden="true"/>{data.validUntil?'Validade do plano':'Seu teste termina em'}</dt><dd><time dateTime={data.validUntil || data.trialEndsAt}>{planDate(data.validUntil || data.trialEndsAt, true)}</time> (Brasília)</dd></div>
   {state.active&&<div><dt>Renovação</dt><dd>{state.canRenew?'Disponível agora':`A partir de ${planDate(state.renewalAt)}`}</dd></div>}
  </dl>
 </section>;
}
