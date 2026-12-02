import Link from "next/link";
import { redirect } from "next/navigation";
import { GuestCheckout } from "@/features/provider-plan/guest-checkout";
import styles from "@/features/provider-plan/plan.module.css";
import { backendConfigured } from "@/lib/env";
import { sessionClient } from "@/lib/supabase/server";

export const metadata = { title: "Plano anual via Pix", robots: { index: false, follow: false } };

export default async function Subscribe() {
  const configured = backendConfigured();
  if (configured) {
    const client = await sessionClient();
    const { data: { user } } = await client.auth.getUser();
    if (user) redirect("/dashboard/plano");
  }

  return (
    <div className="container page">
      <div className={styles.guestCheckout}>
        <Link className="inline-link" href={configured ? "/#precos" : "/"}>
          {configured ? "← Voltar aos planos" : "← Voltar ao início"}
        </Link>
        {configured ? <GuestCheckout /> : (
          <>
            <h1>Plano anual via Pix</h1>
            <p className="notice" role="status">O pagamento via Pix está temporariamente indisponível.</p>
          </>
        )}
      </div>
    </div>
  );
}
