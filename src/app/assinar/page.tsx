import Link from 'next/link';
import { redirect } from 'next/navigation';
import { sessionClient } from '@/lib/supabase/server';
import { GuestCheckout } from '@/features/provider-plan/guest-checkout';
import styles from '@/features/provider-plan/plan.module.css';
export const metadata={title:'Plano anual via Pix',robots:{index:false,follow:false}};
export default async function Subscribe(){
 const {data:{user}}=await (await sessionClient()).auth.getUser();
 if(user)redirect('/dashboard/plano');
 return <div className="container page"><div className={styles.guestCheckout}><Link className="inline-link" href="/#precos">← Voltar aos planos</Link><GuestCheckout/></div></div>;
}
