import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { annualPrice, trialDays } from "./plan";
import styles from "./plan.module.css";

export function ProviderPricing() {
  return (
    <section className={`section ${styles.pricing}`} id="precos" aria-labelledby="precos-title">
      <div className={`container ${styles.pricingGrid}`}>
        <div className={styles.pricingIntro}>
          <p className="home-label">Para prestadores</p>
          <h2 id="precos-title">Experimente por {trialDays} dias grátis</h2>
          <p>Monte seu perfil e apresente seus serviços à comunidade. A anuidade ajuda a manter o diretório disponível para os prestadores do HUB da Fé.</p>
          <p className={styles.previewNote}>Sem cobrança automática. Você escolhe quando pagar pelo Pix.</p>
        </div>

        <div className={styles.pricingCard}>
          <h3>Plano anual</h3>
          <p className={styles.price}><strong>{annualPrice}</strong> <span>por ano</span></p>
          <ul className={styles.benefits}>
            <li><Check size={18} aria-hidden="true" /> O teste começa quando você cria sua conta.</li>
            <li><Check size={18} aria-hidden="true" /> Comece sem informar dados de pagamento.</li>
            <li><Check size={18} aria-hidden="true" /> Depois do teste, continue com Pix e renovação manual.</li>
            <li><Check size={18} aria-hidden="true" /> Se o teste acabar sem pagamento, seu perfil sai do ar e seus dados ficam salvos.</li>
          </ul>
          <Link className="button" href="/cadastro">
            Começar teste grátis <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
