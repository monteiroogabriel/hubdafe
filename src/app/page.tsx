import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { HomeServiceCarousel } from "@/components/home-service-carousel";
import { categories } from "@/features/providers/queries";
import { ProviderPricing } from "@/features/provider-plan/pricing";
import { providerPlanPreviewEnabled } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function Home() {
  const topics = await categories();
  const showPricing = providerPlanPreviewEnabled();

  return (
    <div className="home">
      <section className="home-intro">
        <div className="container">
          <h1>Encontre profissionais <em>e contrate serviços.</em></h1>
          <p className="home-lead">Conheça os profissionais da comunidade e fale diretamente com quem pode ajudar.</p>
          <Link className="button home-browse" href="/profissionais">
            Encontrar serviços <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <p className="home-trust">
            <ShieldCheck size={18} aria-hidden="true" />
            A liderança confirma o vínculo de cada profissional com o HUB da Fé.
          </p>
        </div>
      </section>

      <section className="section home-directory">
        <div className="container">
          <HomeServiceCarousel categories={topics} />
        </div>
      </section>

      <section className="section home-about" id="proposito">
        <div className="container home-about-grid">
          <div>
            <h2>Sobre o HUB da Fé</h2>
            <p>O HUB reúne profissionais e empreendedores cristãos para trocar experiências, compartilhar conhecimento e se apoiar no trabalho. Aqui você conhece o que essa comunidade oferece.</p>
          </div>
          <div className="home-join">
            <h3>Faz parte do HUB?</h3>
            <p>Cadastre-se para montar seu perfil e apresentar seus serviços à comunidade.</p>
            <Link className="button light" href={showPricing ? "#precos" : "/cadastro"}>Criar minha conta <ArrowRight size={17} aria-hidden="true" /></Link>
          </div>
        </div>
      </section>

      {showPricing && <ProviderPricing />}
    </div>
  );
}
