import Link from 'next/link';
import { ArrowRight, Check, Clock3, QrCode } from 'lucide-react';
import { annualPrice } from './plan';
import styles from './plan.module.css';
export function ProviderPricing() {
 return <section className={`section ${styles.pricing}`} id="precos" aria-labelledby="precos-title">
  <div className="container">
   <div className={styles.pricingHeading}><p className="home-label">Seu trabalho em boas mãos</p><h2 id="precos-title">Faça parte do HUB da Fé</h2><p>Escolha como começar a divulgar seus serviços.</p></div>
   <div className={styles.options}>
    <article className={styles.option}><span className={styles.optionIcon}><Clock3 size={25}/></span><h3>Experimente primeiro</h3><p className={styles.optionPrice}>7 dias <span>grátis</span></p><p>Crie sua conta e conheça o espaço para apresentar seu trabalho.</p><ul><li><Check size={17}/>Sem pagamento para começar</li><li><Check size={17}/>Decida depois se quer continuar</li></ul><Link className="button secondary" href="/cadastro">Começar teste grátis <ArrowRight size={17}/></Link></article>
    <article className={`${styles.option} ${styles.annualOption}`}><span className={styles.optionTag}>Plano anual</span><span className={styles.optionIcon}><QrCode size={25}/></span><h3>Comece com um ano completo</h3><p className={styles.optionPrice}>{annualPrice}<span>/ ano</span></p><p>Pague pelo Pix e, após a confirmação, crie sua conta para ativar o plano.</p><ul><li><Check size={17}/>Um único pagamento por ano</li><li><Check size={17}/>Sem renovação automática</li></ul><Link className="button" href="/assinar">Pagar com Pix <ArrowRight size={17}/></Link></article>
   </div><p className={styles.pricingFootnote}>A publicação dos perfis depende da aprovação da liderança. Administradores são isentos.</p>
  </div>
 </section>;
}
