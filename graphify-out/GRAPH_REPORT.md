# Graph Report - HUB - Igreja  (2026-12-03)

## Corpus Check
- 203 files · ~63,110 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 3, .example 1, .toml 1)

## Summary
- 1014 nodes · 2383 edges · 65 communities (46 shown, 19 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 14 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `b2f5ac2e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- cadastro/page.tsx
- ProfileEditor
- checkout/pix/route.ts
- [id]/page.tsx
- [slug]/page.tsx
- package.json
- react
- Performance Optimization
- steps
- compilerOptions
- dependencies
- workspace.tsx
- performance-optimization/SKILL.md
- backup.mjs
- Find Skills
- next
- dashboard/page.tsx
- README.md
- app/layout.tsx
- Lista de tarefas do HUB da Fé
- vitest
- auth.ts
- scripts
- Evidence, experiments, and rollout
- Banco e migrações
- public.provider_profiles
- Configuração e implantação
- public
- Application security testing
- Database, ORM, and cache playbook
- Domain selection and AI performance
- validate_scenarios.py
- Optional AI Workflow Contract
- Arquitetura
- allowBuilds
- interface
- Cloud, containers, Kubernetes, queues, and APIs
- eslint
- HUB da Fé mobile-first PWA critique
- seguranca/page.tsx
- providers/actions.ts
- Regras implementadas
- Segurança
- @sentry/nextjs
- @playwright/test
- AGENTS.md
- check-release.mjs
- termos/page.tsx
- context-budget-policy.md
- profile-editor.tsx
- service-location.tsx
- postcss.config.mjs
- sw.js
- vercel.json
- ProfileDialog
- profile-changes.ts
- Workflow
- normalize_provider_website
- notifyAdministratorsOfReview

## God Nodes (most connected - your core abstractions)
1. `public.provider_profiles` - 56 edges
2. `public.provider_revisions` - 49 edges
3. `next` - 45 edges
4. `public.service_revisions` - 37 edges
5. `ProfileEditor()` - 30 edges
6. `technicalClient()` - 29 edges
7. `public.file_assets` - 27 edges
8. `public.provider_documents` - 26 edges
9. `public.user_profiles` - 25 edges
10. `public.user_roles` - 25 edges

## Surprising Connections (you probably didn't know these)
- `Fronteiras` --references--> `publicClient()`  [INFERRED]
  docs/ARCHITECTURE.md → src/lib/supabase/server.ts
- `Fronteiras` --references--> `sessionClient()`  [INFERRED]
  docs/ARCHITECTURE.md → src/lib/supabase/server.ts
- `save()` --indirect_call--> `input()`  [INFERRED]
  src/components/profile-editor.tsx → tests/integration/database.test.ts
- `Fronteiras` --references--> `technicalClient()`  [INFERRED]
  docs/ARCHITECTURE.md → src/lib/supabase/server.ts
- `public.account_enabled()` --reads_from--> `public.user_profiles`  [EXTRACTED]
  supabase/migrations/202611220004_hardening.sql → supabase/migrations/202611220001_core.sql

## Import Cycles
- None detected.

## Communities (65 total, 19 thin omitted)

### Community 0 - "cadastro/page.tsx"
Cohesion: 0.18
Nodes (13): metadata, Signup(), Login(), metadata, AuthForm(), submit(), countryOptions, displayNames (+5 more)

### Community 1 - "ProfileEditor"
Cohesion: 0.15
Nodes (20): editableProfile(), formatBrazilianContact(), formatInstagramHandle(), ProfileEditor(), appendServicePhoto(), clearServerErrors(), resetForm(), save() (+12 more)

### Community 2 - "checkout/pix/route.ts"
Cohesion: 0.05
Nodes (86): Fronteiras, @supabase/ssr@0.12.7, server-only, @supabase/ssr, zod, GET(), headers, dynamic (+78 more)

### Community 3 - "[id]/page.tsx"
Cohesion: 0.06
Nodes (52): GrantForm(), notices, Administrator, Administrators(), actionGroups, actionLabels, Audit(), displayValue() (+44 more)

### Community 4 - "[slug]/page.tsx"
Cohesion: 0.08
Nodes (34): pdfjs-dist@^5.7.284, lucide-react, pdfjs-dist, dynamic, Home(), Directory(), dynamic, metadata (+26 more)

### Community 5 - "package.json"
Cohesion: 0.10
Nodes (26): devDependencies, prettier@^3.10.1, tailwindcss@4.3.5, @tailwindcss/postcss@4.3.5, @types/node@^24.0.0, @types/qrcode@^1.5.6, @types/react@^19.0.0, @types/react-dom@^19.0.0 (+18 more)

### Community 6 - "react"
Cohesion: 0.19
Nodes (17): metadata, Subscribe(), ProviderCheckout(), readPlan(), PaymentDevice(), paymentDeviceId(), Window, GuestCheckout() (+9 more)

### Community 7 - "Performance Optimization"
Cohesion: 0.15
Nodes (13): Base Framework, Common failure modes, Completion checklist, Examples, Metric selection, Operating rules, Optional Workflow Integration, Output contract (+5 more)

### Community 8 - "steps"
Cohesion: 0.11
Nodes (18): runs-on, steps, jobs, checks, name, on, pull_request, push (+10 more)

### Community 9 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 10 - "dependencies"
Cohesion: 0.12
Nodes (16): dependencies, lucide-react@^0.468.0, mercadopago@^3.6.2, next@16.4.6, pdf-lib@^1.17.1, qrcode@^1.5.4, react@19.3.1, react-dom@19.3.1 (+8 more)

### Community 11 - "workspace.tsx"
Cohesion: 0.18
Nodes (9): AdminLayout(), dynamic, metadata, ReviewNotification(), adminLinks, memberLinks, previewMemberLinks, Workspace() (+1 more)

### Community 12 - "performance-optimization/SKILL.md"
Cohesion: 0.09
Nodes (12): Frontend performance playbook, Investigation order, Remedies only after attribution, Command-execution policy, Evidence policy, Failure and partial-results policy, Output and findings policy, Quality gate policy (+4 more)

### Community 13 - "backup.mjs"
Cohesion: 0.13
Nodes (8): sharp@^0.35.5, sharp, archive, connection, headers, objects(), output, required

### Community 14 - "Find Skills"
Cohesion: 0.14
Nodes (13): Common Skill Categories, Find Skills, How to Help Users Find Skills, Step 1: Understand What They Need, Step 2: Check the Leaderboard First, Step 3: Search for Skills, Step 4: Verify Quality Before Recommending, Step 5: Present Options to the User (+5 more)

### Community 15 - "next"
Cohesion: 0.12
Nodes (7): config, next, Admin(), reviewFilters, reviewGroups, ReviewFilter(), metadata

### Community 16 - "dashboard/page.tsx"
Cohesion: 0.20
Nodes (14): DashboardLayout(), dynamic, metadata, Dashboard(), metadata, ProviderPlanPage(), PlanBanner(), countdownParts() (+6 more)

### Community 17 - "README.md"
Cohesion: 0.15
Nodes (11): Ainda obrigatórios na integração completa, Arquivos, Banco, Executáveis, Testes, 🧪 Comandos de desenvolvimento, ✨ Como funciona, 🤝 O que é o HUB da Fé? (+3 more)

### Community 18 - "app/layout.tsx"
Cohesion: 0.31
Nodes (8): metadata, RootLayout(), Brand(), BrandMark(), Footer(), Header(), useWorkspace(), Pwa()

### Community 19 - "Lista de tarefas do HUB da Fé"
Cohesion: 0.18
Nodes (10): 1. Painel administrativo e formulário de prestador — concluído, 2. Senha — próxima tarefa, 3. Navegação, 4. Minha conta, 5. Página inicial e identidade, 6. Identificação de papéis, 7. Cliente × prestador — vitrine pública, 8. Revisão de prestadores (+2 more)

### Community 20 - "vitest"
Cohesion: 0.18
Nodes (6): @electric-sql/pglite@^0.3.0, vitest@5.1.1, @electric-sql/pglite, vitest, db, input()

### Community 21 - "auth.ts"
Cohesion: 0.21
Nodes (9): beginRevision(), EditProfile(), Service, ProfileEntry(), publication(), revokeConsent(), requireProvider(), Session (+1 more)

### Community 22 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, build, db:test, db:types, dev, lint, start, test (+2 more)

### Community 23 - "Evidence, experiments, and rollout"
Cohesion: 0.25
Nodes (7): Baseline and experiment template, Causal test design, Evidence, experiments, and rollout, Evidence ladder, Rollout guardrails, Statistical caution, Useful measurement commands

### Community 24 - "Banco e migrações"
Cohesion: 0.25
Nodes (7): Ambiente local completo, Banco e migrações, Link de confirmação de cadastro, Primeiro administrador, Projeto Supabase hospedado, Relacionamentos, Validação

### Community 25 - "public.provider_profiles"
Cohesion: 0.06
Nodes (98): files_provider, on_auth_user_created, one_current_consent, one_open_revision, private.assert_admin(), private.audit(), private.bootstrap_user(), private.can_publish() (+90 more)

### Community 26 - "Configuração e implantação"
Cohesion: 0.29
Nodes (6): Backup e recuperação, Configuração e implantação, Gate de publicação, Pix e troca da conta recebedora, Serviços, Smoke tests

### Community 27 - "public"
Cohesion: 0.05
Nodes (63): public.admin_capabilities, public.is_administrator(), public.request_account_deletion(), public.user_roles, public.admin_metrics(), public.ack_cleanup(), capability_history, private.provision_administrator() (+55 more)

### Community 28 - "Application security testing"
Cohesion: 0.33
Nodes (5): 1. Map the assets, 2. Pick the right test per asset, 3. Consolidate into one plan, 4. Be honest about coverage, Application security testing

### Community 29 - "Database, ORM, and cache playbook"
Cohesion: 0.33
Nodes (5): Caching design checklist, Correctness traps, Database investigation sequence, Database, ORM, and cache playbook, PostgreSQL / Supabase specifics

### Community 30 - "Domain selection and AI performance"
Cohesion: 0.33
Nodes (5): AI/RAG/MCP, Backend stacks, Domain selection and AI performance, GraphQL, Scenario coverage matrix

### Community 32 - "Optional AI Workflow Contract"
Cohesion: 0.33
Nodes (5): Handoff contract, Optional AI Workflow Contract, Runtime layout, Safe workflow behavior, State update protocol

### Community 33 - "Arquitetura"
Cohesion: 0.33
Nodes (5): Arquitetura, Arquivos e PWA, Pesquisa, Publicação, Tipos

### Community 34 - "allowBuilds"
Cohesion: 0.33
Nodes (5): allowBuilds, esbuild, sharp, @tailwindcss/oxide, packages

### Community 35 - "interface"
Cohesion: 0.40
Nodes (4): interface, default_prompt, display_name, short_description

### Community 36 - "Cloud, containers, Kubernetes, queues, and APIs"
Cohesion: 0.40
Nodes (4): APIs and dependencies, Cloud, containers, Kubernetes, queues, and APIs, Containers and Kubernetes, Queues and background work

### Community 37 - "eslint"
Cohesion: 0.40
Nodes (4): eslint@^9.0.0, eslint-config-next@16.4.6, eslint, eslint-config-next

### Community 38 - "HUB da Fé mobile-first PWA critique"
Cohesion: 0.40
Nodes (4): Design health, HUB da Fé mobile-first PWA critique, Prioritized fixes, What works and where people struggle

### Community 39 - "seguranca/page.tsx"
Cohesion: 0.28
Nodes (5): react, Security(), PendingReviews, reviewDate, SecurityPanel()

### Community 40 - "providers/actions.ts"
Cohesion: 0.17
Nodes (15): libphonenumber-js@^1.11.0, libphonenumber-js, profileSaveError(), contactLink(), safeError(), fieldLabels, fieldMessage(), email (+7 more)

### Community 41 - "Regras implementadas"
Cohesion: 0.50
Nodes (3): Privacidade, Regras implementadas, Retenção

### Community 42 - "Segurança"
Cohesion: 0.50
Nodes (3): Controles, Limitações e revisão antes do lançamento, Segurança

### Community 51 - "profile-editor.tsx"
Cohesion: 0.19
Nodes (13): uploadInput, EditorAsset, ImageSlot, UploadStatus, ImageUpload(), Photo, ProfileImageAsset, ProfileImagePreview() (+5 more)

### Community 52 - "service-location.tsx"
Cohesion: 0.39
Nodes (5): citySearchKey(), ServiceLocation(), addCity(), brazilStates, normalizeState()

### Community 59 - "profile-changes.ts"
Cohesion: 0.33
Nodes (4): changedProfileFields(), Service, serviceChanges(), textFields

### Community 60 - "Workflow"
Cohesion: 0.33
Nodes (6): 1. Frame and baseline, 2. Locate the limiting resource, 3. Inspect the relevant layers, 4. Design and implement safely, 5. Benchmark, validate, and roll out, Workflow

## Knowledge Gaps
- **19 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `next` to `cadastro/page.tsx`, `checkout/pix/route.ts`, `[id]/page.tsx`, `[slug]/page.tsx`, `package.json`, `react`, `seguranca/page.tsx`, `providers/actions.ts`, `dependencies`, `workspace.tsx`, `dashboard/page.tsx`, `app/layout.tsx`, `profile-editor.tsx`, `service-location.tsx`, `auth.ts`?**
  _High betweenness centrality (0.083) - this node is a cross-community bridge._
- **Should `checkout/pix/route.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.052023988005997 - nodes in this community are weakly interconnected._
- **Why does `react` connect `seguranca/page.tsx` to `cadastro/page.tsx`, `[id]/page.tsx`, `[slug]/page.tsx`, `package.json`, `react`, `dependencies`, `next`, `dashboard/page.tsx`, `app/layout.tsx`, `profile-editor.tsx`, `service-location.tsx`, `auth.ts`, `ProfileDialog`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._
- **Should `[id]/page.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.056692242114237 - nodes in this community are weakly interconnected._
- **Why does `zod` connect `checkout/pix/route.ts` to `[id]/page.tsx`, `package.json`, `providers/actions.ts`, `dependencies`, `profile-editor.tsx`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._
- **Should `[slug]/page.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08235294117647059 - nodes in this community are weakly interconnected._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.09971509971509972 - nodes in this community are weakly interconnected._