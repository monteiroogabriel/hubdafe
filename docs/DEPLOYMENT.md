# Configuração e implantação

O projeto Supabase hospedado já existe. As migrações anteriores foram aplicadas pelo SQL Editor; a migração `202611260003_optional_admin_mfa.sql` deve ser aplicada antes do deploy desta alteração. Verificação em 25/11/2026: 17 tabelas da aplicação, RLS habilitada em todas, gatilho de provisionamento de conta, dois buckets privados e função de busca presentes. O histórico de migração do CLI ainda não existe. Vercel e deploy ainda não foram configurados. A escolha permanece Vercel + Supabase em São Paulo. Não usar Sites/Cloudflare Workers para hospedar este runtime Node sem uma decisão arquitetural separada.

## Serviços

1. Criar projetos Supabase de homologação e produção, com banco PostgreSQL 17. Confirmar plano, região e orçamento com a organização.
2. Aplicar migrações versionadas primeiro em homologação. Auditar grants/RLS, funções expostas e buckets privados.
3. Configurar Auth: confirmação de e-mail, senha mínima 12, expiração JWT 900s, TOTP opcional, redirects exatos, sem curingas em produção.
4. Configurar SMTP Resend com domínio verificado, SPF, DKIM e DMARC; testar confirmação, recuperação e alteração de e-mail.
5. Manter CAPTCHA desativado no Supabase Auth enquanto essa proteção estiver fora do escopo. Confirmar limites nativos de Auth, confirmação de e-mail e redirects permitidos.
6. Configurar variáveis `.env.example` na Vercel e separar previews/homologação/produção. `SUPABASE_SECRET_KEY`, `ABUSE_HMAC_SECRET` e `CRON_SECRET` nunca recebem prefixo NEXT_PUBLIC.
7. Selecionar Node 24, instalar com pnpm e build `pnpm build`. Configurar domínio HTTPS e região de função próxima ao banco. Habilitar HSTS após validar o domínio e seus subdomínios.
8. Provisionar o primeiro administrador conforme DATABASE.md; confirmar acesso administrativo com MFA desligado e deixar o autenticador disponível apenas como opção em Minha conta.
9. Configurar Sentry DSN, ambiente e release. O código envia apenas eventos sanitizados, sem replay, request, user, breadcrumbs ou parâmetros. Configurar alertas e retenção de 30 dias na conta Sentry; validar recebimento em homologação.
10. Agendar POST diário para `/api/rotinas/limpeza` com `Authorization: Bearer CRON_SECRET` por scheduler protegido. Não expor segredo na URL. A rotina retorna 503 se uma remoção falhar; configurar alerta e repetição. O scheduler não foi provisionado.

## Gate de publicação

Executar `node --env-file=.env.local scripts/check-release.mjs` no ambiente correspondente. Para implantação com cobranças reais, acrescentar `--billing`. O check consulta o Supabase alvo para confirmar a ativação do plano, além de verificar configurações locais. Ainda exigidos: testes completos Auth/Storage/SMTP, revisão jurídica, marca aprovada, backup e restauração, limites de consumo, canais de privacidade e denúncias.

`LEGAL_APPROVED=true` só após revisão real dos textos, identificação do controlador e definição de bases legais e operadores. Em outros ambientes, robots impede indexação; robots não é controle de acesso.

## Pix e troca da conta recebedora

1. Aplique `202612020001_pix_reliability.sql` antes de publicar o aplicativo. A migração mantém o estado atual do plano. Se a cobrança ainda estiver desativada, ative-a quando o checkout estiver pronto com `update public.plan_settings set enabled = true where singleton;`. Os prestadores existentes recebem sete dias a partir da primeira ativação nesse banco. Quem já opera com a regra ativa mantém a vigência anterior.
2. No primeiro deploy, mantenha `MERCADO_PAGO_ACCOUNT=legacy` para a aplicação que originou as cobranças existentes. As cobranças sem identificação foram marcadas como `legacy`. Se já houve mais de um recebedor, identifique os pedidos nas respectivas contas e ajuste `merchant_key` com base nos IDs confirmados antes de tirar a conta antiga de operação.
3. Na troca para a igreja, use um identificador novo e estável e configure o Access Token e o segredo do webhook dessa aplicação. Passe as credenciais anteriores em `MERCADO_PAGO_PREVIOUS_ACCOUNTS`, como um array JSON com `key`, `accessToken` e `webhookSecret`. Configure os webhooks de Orders das duas aplicações para a mesma rota. Mantenha acesso às credenciais antigas enquanto houver pedidos pendentes ou possibilidade de atualização de pagamentos anteriores. Nunca reutilize um identificador para outra aplicação.
4. Configure `CRON_SECRET` na Vercel. O cron diário chama `/api/rotinas/pix`, que concilia até 24 pedidos por chamada. Para volumes maiores ou atrasos menores, use um agendamento mais frequente compatível com seu plano ou um agendador externo com o mesmo cabeçalho de autorização. Monitore respostas 503, erros `PIX_RECONCILIATION_*` e reservas vencidas que continuam abertas.
5. Se o provedor continuar indicando processamento ou a busca não encontrar uma tentativa cuja criação ficou incerta, confira a cobrança na conta recebedora pela referência local. Se o Mercado Pago confirmar que a cobrança nunca foi criada, encerre a reserva vencida com a instrução abaixo. Para pedidos encontrados, a conciliação usa o estado informado pelo Mercado Pago.
6. Ao excluir uma conta, o HUB remove o vínculo e os dados de checkout, preservando a referência, o valor, o estado e as datas da cobrança para conciliação. Defina o prazo operacional de retenção desses registros antes de automatizar seu descarte.

```sql
update public.plan_pix_orders
set status = 'failed', status_detail = 'confirmed_not_created', updated_at = now()
where id = '<referência local confirmada pelo recebedor>'::uuid
  and merchant_key = '<recebedor original>'
  and order_id is null and status = 'creating' and expires_at <= now()
returning id;
```

## Backup e recuperação

O banco e os bytes dos buckets precisam de cópias separadas. `scripts/backup.mjs` exporta PostgreSQL e objetos, cria arquivo criptografado com age e permite upload S3. Exige ferramentas externas pg_dump, tar, age e, para destino S3, AWS CLI. Essas ferramentas e destinos não foram configurados nem testados nesta máquina.

Variáveis do job: DATABASE_URL (somente ambiente técnico), NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, BACKUP_AGE_RECIPIENT, BACKUP_OUTPUT_DIR (volume protegido), BACKUP_S3_URI (opcional). Usar arquivo de credenciais/identidade de máquina para AWS, nunca argumentos de senha. Diretório temporário deve ter disco criptografado e controle de acesso. Retenção do destino: 30 dias.

Manter diário externo de exclusões, sem conteúdo dos usuários, para reaplicar remoções após restaurar um backup anterior. O job de cópia não torna backups transacionais com o Storage: para o primeiro ensaio, colocar o sistema em manutenção durante captura/restauração e conferir hashes e referências. Não prometer RPO 24h/RTO 8h até medir restauração completa.

Restaurar em projeto isolado, aplicar migrações compatíveis, restaurar objetos privados, reaplicar exclusões/revogações posteriores ao backup, verificar visibilidade, orçamentos e arquivos, trocar segredos conforme incidente, executar smoke tests e só então reabrir tráfego. Nunca restaurar diretamente sobre produção sem aprovação.

## Smoke tests

Cadastro real e confirmação → perfil com dois serviços e arquivos → revisão por outro administrador sem MFA obrigatório → busca anônima → orçamento real sujeito a honeypot e limites → leitura somente pelo destinatário → suspensão e bloqueio de novas leituras de arquivo → logout sem dados em caches → exclusão/limpeza em ambiente descartável.
