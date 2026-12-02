<div align="center">
  <img src="./public/brand/hub-da-fe.png" width="112" alt="Logo do HUB da Fé">
  <h1>HUB da Fé</h1>
  <p><strong>Encontre profissionais e contrate serviços da comunidade.</strong></p>
  <p>
    <a href="https://hubdafe.vercel.app/">Visitar o site</a> ·
    <a href="https://hubdafe.vercel.app/profissionais">Encontrar profissionais</a>
  </p>
</div>

## 🤝 O que é o HUB da Fé?

O HUB da Fé é uma vitrine digital para profissionais e empresas da comunidade divulgarem seus serviços e produtos. Quem precisa de ajuda pode explorar os perfis sem criar conta e conversar diretamente com o prestador, por WhatsApp ou pelos outros contatos publicados no perfil.

A liderança do HUB verifica o vínculo com a comunidade e revisa o perfil antes da publicação. O selo no perfil indica que esse vínculo foi confirmado. Preços, prazos e demais condições do serviço são combinados entre o visitante e o prestador.

## ✨ Como funciona

| Para quem | O que dá para fazer |
| --- | --- |
| 🔎 **Visitantes** | Explorar os serviços em destaque e filtrar os profissionais por nome, serviço, categoria, cidade ou atendimento online. Ver fotos, consultar apresentações em PDF e falar com o prestador. |
| 🧰 **Prestadores** | Criar uma conta, confirmar o e-mail e montar um perfil com serviços, contatos e cidades atendidas. Acompanhar a revisão e enviar atualizações quando necessário. |
| 🛡️ **Administradores** | Acompanhar revisões pelo sino de notificações, comparar as alterações com a versão publicada, aprovar ou rejeitar perfis, gerenciar categorias e acessos administrativos e consultar a auditoria. Com o Brevo configurado, recebem avisos de revisão por e-mail. |

Quando um prestador atualiza um perfil aprovado, a liderança revisa a nova versão. A versão aprovada continua na vitrine enquanto a atualização está em análise, desde que a publicação continue ativa e o acesso ao plano esteja em dia.

📱 O site funciona no celular e no computador. Em navegadores compatíveis, é possível instalá-lo na tela inicial como aplicativo web (PWA).

## 💳 Plano do prestador

- **7 dias grátis** para conhecer a área do prestador e montar o perfil.
- **R$ 29,90 por ano**, com pagamento via Pix pelo Mercado Pago e renovação manual.
- O Pix pode ser gerado antes do cadastro ou em **Meu plano**, para quem já tem conta.
- A publicação do perfil depende da aprovação da liderança. A busca é gratuita para visitantes e administradores são isentos do plano.

## 🧱 Tecnologias

| Tecnologia | Uso no projeto |
| --- | --- |
| **Next.js, React e TypeScript** | Páginas públicas, painéis, ações no servidor e rotas de API |
| **Supabase e PostgreSQL** | Autenticação, dados, regras de acesso e armazenamento de arquivos |
| **Mercado Pago** | Cobranças Pix, confirmação por webhook e conciliação de pagamentos |
| **Brevo** | E-mails de notificação para administradores |
| **Vercel** | Hospedagem e agendamento da rotina de conciliação |

## 🚀 Rodar localmente

Você vai precisar de **Node.js 24**, **pnpm 12.21.0**, **Docker** em execução e da [CLI do Supabase](https://supabase.com/docs/reference/cli/introduction).

1. Clone o repositório, instale as dependências e crie o arquivo de configuração local.

   ```bash
   git clone https://github.com/monteiroogabriel/hubdafe.git
   cd hubdafe
   pnpm install --frozen-lockfile
   cp .env.example .env.local
   ```

2. Inicie o Supabase local. Na primeira inicialização, o Supabase aplica as [migrações do projeto](./supabase/migrations). Use a URL e as chaves retornadas por `supabase status`. [Guia de desenvolvimento local do Supabase](https://supabase.com/docs/guides/local-development/cli-workflows)

   ```bash
   supabase start
   supabase status
   ```

3. Configure estas variáveis em `.env.local` e consulte o [arquivo de exemplo](./.env.example) para as demais integrações.

   | Variável | Valor no desenvolvimento |
   | --- | --- |
   | `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` |
   | `NEXT_PUBLIC_SUPABASE_URL` | URL da API do Supabase local |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Chave pública do Supabase local |
   | `SUPABASE_SECRET_KEY` | Chave de servidor do Supabase local |

   Mantenha `.env.local` fora do Git. Para experimentar pagamentos, use credenciais de teste do Mercado Pago.

4. Inicie o Next.js e abra [localhost:3000](http://localhost:3000).

   ```bash
   pnpm dev
   ```

## 🧪 Comandos de desenvolvimento

| Comando | O que faz |
| --- | --- |
| `pnpm typecheck` | Verifica os tipos TypeScript |
| `pnpm lint` | Analisa o código com ESLint |
| `pnpm test` | Executa os testes com Vitest |
| `pnpm build` | Gera a versão de produção |
| `pnpm db:test` | Executa os testes SQL com o Supabase local em execução |

Os testes de navegador usam Playwright. Consulte o [guia de testes](./docs/TESTING.md) para preparar o ambiente e executar `pnpm test:e2e`.
