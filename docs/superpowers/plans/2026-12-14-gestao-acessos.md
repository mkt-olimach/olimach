# Módulo Gestão (acessos ao site): plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** contar visitas, interesse por curso, origem e região dos visitantes do site e mostrar isso no menu "Gestão" do painel, só para administradores.

**Architecture:** o site envia eventos para uma função da Vercel (`apps/site/api/track.ts`, mesma origem). A função filtra robôs, lê a região pelos cabeçalhos da Vercel, calcula um hash diário do visitante (sem guardar IP) e grava pela RPC `record_site_event`, protegida por um segredo compartilhado. O painel lê agregados pela RPC `site_analytics_summary`, que exige `is_admin()`.

**Tech Stack:** Postgres/Supabase (RLS, RPC `security definer`), Vercel Functions (Node, handler Fetch API), React 18 + Vite, Vitest + PGlite.

**Spec:** `docs/superpowers/specs/2026-12-14-gestao-acessos-design.md`

## Global Constraints

- Sem cookies, sem `localStorage` para identificar visitante; só `sessionStorage` para a `origem` da aba.
- Nunca gravar IP, e-mail, CPF, código de certificado ou token de prova. `/validar/:code` vira `/validar/codigo`; `/prova/:token` vira `/prova/token`.
- `site_events` com RLS e nenhuma policy; acesso só por RPC `security definer` com `set search_path = ''`.
- `record_site_event` executável por `anon`; `site_analytics_summary` só `authenticated` e exige `public.is_admin()`.
- Teto: 100 eventos por `visitor_hash` por dia; acima disso a RPC ignora sem erro.
- Ranking de cursos e taxa contam visitantes distintos por dia, não cliques brutos.
- Dias contados no fuso `America/Sao_Paulo`. Período máximo de consulta: 366 dias.
- Retenção 12 meses: limpeza manual por SQL no SQL Editor (o projeto não usa `pg_cron`); sem função de limpeza no banco.
- Migração aditiva `supabase/migrations/20261214000026_site_analytics.sql`; aplicada pelo usuário no SQL Editor.
- A função da Vercel não importa pacotes do workspace; só `node:crypto` e o módulo puro `apps/site/src/lib/analytics-core.ts` por caminho relativo.
- Textos em pt-BR, sem travessão. Sem dependência nova (gráficos em SVG/CSS).
- Comandos: `COREPACK_ENABLE_DOWNLOAD_PROMPT=0 corepack pnpm@10.28.2 ...`; testes `./node_modules/.bin/vitest run`; typecheck `./node_modules/.bin/tsc --noEmit -p apps/site` e `-p apps/admin`.

## Review Focus

1. Falha na contagem (função fora, segredo errado, rede) nunca pode quebrar ou atrasar o site: envio por `sendBeacon`/`keepalive`, erros engolidos. Teste: `sendEvent` não lança quando `fetch` rejeita (Task 4).
2. Cabeçalho de cidade vem URL-encoded (`S%C3%A3o%20Paulo`) e pode faltar: decodificar com segurança, `null` se ausente ou inválido. Teste em `readGeo` (Task 2).
3. Referrer do próprio domínio (navegação interna) não pode virar canal "Outros": tratar como ausente. Teste em `classifyChannel` (Task 2).
4. Período sem dados e slug de curso apagado do cadastro: o resumo devolve listas vazias e o slug cru como nome. Teste no PGlite (Task 1).
5. Corpo malformado, evento desconhecido ou campos gigantes: a função responde 204 e não grava. Teste em `parseTrackBody` (Task 2).

---

### Task 1: Migração, RPCs e testes de banco

**Files:**
- Create: `supabase/migrations/20261214000026_site_analytics.sql`
- Modify: `supabase/tests/migrations.test.ts` (novo `describe("acessos ao site")`)

**Interfaces:**
- Produces:
  - tabela `public.site_events(id bigint identity pk, created_at timestamptz not null default now(), event text not null check (event in ('page_view','whatsapp_click')), path text not null check (char_length(path) <= 200), course_slug text null check (char_length(course_slug) <= 120), channel text not null check (char_length(channel) <= 40), referrer_host text null (<=100), origem text null (<=100), country text null (<=2), region text null (<=10), city text null (<=100), visitor_hash text not null check (char_length(visitor_hash) = 64))`; índices `(created_at)`, `(event, created_at)`, `(visitor_hash, created_at)`.
  - tabela `public.site_tracking_secret(id boolean primary key default true check (id), secret text not null check (char_length(secret) >= 32))`, RLS ligada, sem policy, `revoke all` de `anon, authenticated`.
  - `public.record_site_event(p_secret text, p_event text, p_path text, p_course_slug text, p_channel text, p_referrer_host text, p_origem text, p_country text, p_region text, p_city text, p_visitor_hash text) returns void`: lança `exception 'forbidden'` se o segredo não confere; ignora (return) se já houver 100 eventos do hash no dia (`America/Sao_Paulo`); senão insere. Grant só a `anon, authenticated`.
  - `public.site_analytics_summary(p_from date, p_to date) returns jsonb`: lança `'forbidden'` se `not public.is_admin()`; `'invalid_range'` se `p_from > p_to` ou intervalo > 366 dias. Formato:
    ```
    { totals: { views, visitors, whatsapp_clicks, visitors_who_clicked },
      daily: [{ day: 'YYYY-MM-DD', visitors, views }]   -- todos os dias do intervalo, zeros incluídos
      courses: [{ slug, name, visitors, clicks }]       -- ordenado por visitors desc; name = courses.name ou o slug
      channels: [{ channel, visitors }],
      campaigns: [{ origem, visitors }],                -- só eventos com origem
      regions: [{ region, visitors }],
      cities: [{ city, region, visitors }],             -- top 10
      pages: [{ path, views }] }                        -- top 10, só page_view
    ```
    `visitors` sempre = soma, por dia, de `count(distinct visitor_hash)`.

- [ ] **Step 1: Escrever os testes que falham** em `migrations.test.ts`, usando os helpers `as()` e `q()` existentes e `insert into public.site_tracking_secret (secret) values (repeat('s', 40))` no setup do `describe`:
  - `anon nao le site_events nem o segredo`: `select` em ambas como `anon` lança erro de permissão.
  - `record_site_event exige o segredo`: com segredo errado lança `forbidden`; com o certo insere 1 linha.
  - `ignora acima de 100 eventos por visitante por dia`: 105 chamadas com o mesmo hash, `count(*) = 100`.
  - `secretaria e anon nao leem o resumo`: `site_analytics_summary` lança `forbidden` para `SECRETARIA` e `anon`.
  - `resumo agrega por visitante distinto`: inserir (como superuser, `created_at` controlado) 3 page_view do hash A e 1 do hash B no mesmo dia, 2 whatsapp_click do A no curso `nr-10` e 1 do B no slug inexistente `curso-apagado`; esperar `totals.views = 4`, `totals.visitors = 2`, `totals.whatsapp_clicks = 3`, `totals.visitors_who_clicked = 2`, `courses[0] = { slug: 'nr-10', visitors: 1, clicks: 2, name: <nome do seed> }` e um item `{ slug: 'curso-apagado', name: 'curso-apagado' }`.
  - `periodo sem dados devolve listas vazias e dias zerados`: 7 dias sem eventos, `daily.length = 7`, `courses = []`.
  - `intervalo invalido`: `p_from > p_to` lança `invalid_range`.
- [ ] **Step 2: Rodar e ver falhar.** `./node_modules/.bin/vitest run supabase/tests/migrations.test.ts` → falha com `relation "public.site_events" does not exist`.
- [ ] **Step 3: Escrever a migração** com as tabelas, índices, RLS, as três funções (`language plpgsql`, `security definer`, `set search_path = ''`, nomes de tabela qualificados) e os `revoke`/`grant` acima. Comentários em pt-BR.
- [ ] **Step 4: Rodar e ver passar** (o arquivo inteiro, para garantir que as migrações antigas seguem verdes).
- [ ] **Step 5: Commit** `git add -- supabase/migrations/20261214000026_site_analytics.sql supabase/tests/migrations.test.ts && git commit -m "Gestão: tabela e RPCs de acessos ao site"`

### Task 2: Regras puras da coleta

**Files:**
- Create: `apps/site/src/lib/analytics-core.ts`
- Test: `apps/site/src/lib/analytics-core.test.ts`

**Interfaces:**
- Produces (todas puras, sem import de pacote):
  - `type TrackEvent = "page_view" | "whatsapp_click"`
  - `interface TrackBody { event: TrackEvent; path: string; course?: string | null; referrer?: string | null; origem?: string | null }`
  - `parseTrackBody(raw: unknown): TrackBody | null`: `null` se evento fora da lista, `path` não começa com `/` ou > 200, `course` fora de `/^[a-z0-9-]{1,120}$/`, `referrer`/`origem` > 100.
  - `sanitizePath(path: string): string`: remove query e hash; `/validar/<qualquer>` → `/validar/codigo`; `/prova/<qualquer>` → `/prova/token`; corta em 200.
  - `isBot(userAgent: string | null): boolean`: vazio ou contém (sem caixa) `bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|curl|wget|python|node-fetch`, ou começa com `WhatsApp/` (robô de prévia de link; o navegador interno do WhatsApp usa user-agent de navegador e conta como visita).
  - `normalizeOrigem(value: string | null): string | null`: minúsculas, só `[a-z0-9_-]`, máx. 40, vazio vira `null`.
  - `classifyChannel(origem: string | null, referrerHost: string | null, siteHost: string): string`: retorna um de `Google | Bing | Instagram | Facebook | WhatsApp | LinkedIn | Campanha | Outros | Direto`. Origem conhecida (`google, bing, instagram, facebook, whatsapp, linkedin`) mapeia para o canal; outra origem → `Campanha`; sem origem, host do referrer por sufixo (`google.`, `bing.com`, `instagram.com`, `facebook.com`/`fb.com`/`m.facebook.com`, `whatsapp.com`/`wa.me`, `linkedin.com`/`lnkd.in`); referrer igual ao `siteHost` ou ausente → `Direto`; outro → `Outros`.
  - `readGeo(headers: Headers): { country: string | null; region: string | null; city: string | null }`: lê `x-vercel-ip-country`, `x-vercel-ip-country-region`, `x-vercel-ip-city` (decodifica com `decodeURIComponent` em `try`, `null` se falhar ou vazio).
  - `visitorHash(ip: string, userAgent: string, day: string, secret: string): Promise<string>`: SHA-256 hex de `${ip}|${userAgent}|${day}|${secret}` via `crypto.subtle` (disponível no Node 24 e no navegador, então o arquivo não importa `node:crypto`).
  - `saoPauloDay(now: Date): string`: `YYYY-MM-DD` no fuso `America/Sao_Paulo` (`Intl.DateTimeFormat("en-CA", { timeZone })`).

- [ ] **Step 1: Testes que falham**, um `it` por função, incluindo:
  - `sanitizePath("/validar/AB12CD34EF?x=1#y") === "/validar/codigo"`, `sanitizePath("/prova/tok123") === "/prova/token"`, `sanitizePath("/") === "/"`.
  - `parseTrackBody({ event: "hack", path: "/" }) === null`; `parseTrackBody({ event: "page_view", path: "x".repeat(300) }) === null`; `parseTrackBody("lixo") === null`; corpo válido devolve o objeto.
  - `isBot("Mozilla/5.0 ... Chrome/130") === false`, `isBot("WhatsApp/2.23") === true`, `isBot(null) === true`.
  - `classifyChannel(null, "www.google.com.br", "olimach.com.br") === "Google"`; `classifyChannel(null, "olimach.com.br", "olimach.com.br") === "Direto"`; `classifyChannel("qr", "www.google.com", "x") === "Campanha"`; `classifyChannel("instagram", null, "x") === "Instagram"`; `classifyChannel(null, "exemplo.com", "x") === "Outros"`.
  - `readGeo(new Headers({ "x-vercel-ip-city": "S%C3%A3o%20Paulo", "x-vercel-ip-country-region": "SP", "x-vercel-ip-country": "BR" }))` devolve `{ country: "BR", region: "SP", city: "São Paulo" }`; `"%E0%A4%A"` como cidade devolve `city: null`.
  - `visitorHash` devolve 64 caracteres hex, igual para a mesma entrada e diferente quando muda o dia.
  - `saoPauloDay(new Date("2026-12-15T02:30:00Z")) === "2026-12-14"`.
- [ ] **Step 2: Rodar e ver falhar.** `./node_modules/.bin/vitest run apps/site/src/lib/analytics-core.test.ts`.
- [ ] **Step 3: Implementar** as funções acima.
- [ ] **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit** `"Gestão: regras de coleta (path, canal, robôs, região, hash)"`.

### Task 3: Função `/api/track` na Vercel

**Files:**
- Create: `apps/site/src/lib/track-handler.ts` (lógica, sem `process`)
- Create: `apps/site/api/track.ts` (casca fina: lê `process.env` e chama `handleTrack`)
- Create: `apps/site/tsconfig.api.json` (estende `../../tsconfig.base.json`, `types: ["node"]`, `include: ["api"]`) e incluir no script `typecheck` do `apps/site/package.json` (`tsc --noEmit && tsc --noEmit -p tsconfig.api.json`)
- Modify: `apps/site/vercel.json` (rewrite passa a ser `"/((?!assets/|api/).*)"`)
- Test: `apps/site/src/lib/track-handler.test.ts`

**Interfaces:**
- Consumes: tudo de `analytics-core.ts` (Task 2); RPC `record_site_event` (Task 1).
- Produces: em `src/lib/track-handler.ts`, `handleTrack(request: Request, env: TrackEnv | null, fetchImpl: typeof fetch = fetch): Promise<Response>` com `TrackEnv = { supabaseUrl: string; anonKey: string; secret: string }` (`env = null` quando falta variável → descarta). O host do site vem de `new URL(request.url).host`. Em `api/track.ts`, `export async function POST(request: Request)` (formato Web da Vercel; outros métodos a Vercel já responde 405) monta `TrackEnv` de `process.env.VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` e `TRACK_SECRET`.
- Comportamento: só `POST` (outros métodos → 405). Sempre 204 para POST. Descarta sem gravar se: env incompleto, `isBot`, corpo inválido. IP de `x-real-ip` ou primeiro item de `x-forwarded-for`. Chama `${supabaseUrl}/rest/v1/rpc/record_site_event` com `apikey` e `Authorization: Bearer <anon>`; se a resposta não for ok, `console.error("track", status)` e segue 204. Body máximo lido: 2 KB.

- [ ] **Step 1: Testes que falham** (importando `./track-handler`, com `fetchImpl` falso que registra chamadas):
  - `GET devolve 405` (o handler também confere o método).
  - `env nulo nao grava`: 204 e 0 chamadas.
  - `POST valido grava uma vez com path anonimizado, canal e regiao`: request com UA de Chrome, `x-real-ip`, cabeçalhos de região e corpo `{ event: "page_view", path: "/validar/ABC", referrer: "www.google.com" }`; esperar 204, 1 chamada com `p_path: "/validar/codigo"`, `p_channel: "Google"`, `p_region: "SP"`, `p_visitor_hash` de 64 caracteres e `p_secret` igual ao do env; o corpo enviado não contém o IP.
  - `robo nao grava` e `corpo invalido nao grava`: 204 e 0 chamadas.
  - `falha do Supabase nao derruba`: `fetchImpl` rejeita; ainda 204.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** `api/track.ts`, o tsconfig e o rewrite.
- [ ] **Step 4: Rodar testes e `./node_modules/.bin/tsc --noEmit -p apps/site/tsconfig.api.json`.**
- [ ] **Step 5: Commit** `"Gestão: função /api/track na Vercel"`.

### Task 4: Envio de eventos pelo site

**Files:**
- Create: `apps/site/src/lib/track.ts`
- Test: `apps/site/src/lib/track.test.ts`
- Modify: `apps/site/src/components/SiteLayout.tsx` (efeito de `page_view` por `pathname`; um listener de clique no `document`)
- Modify: `apps/site/src/pages/Home.tsx` (atributo `data-course={course.slug}` nos dois links de WhatsApp de curso, linhas ~206 e ~323)
- Modify: `apps/site/src/vite-env.d.ts` (tipar `VITE_TRACK_IN_DEV?: string`)

**Interfaces:**
- Consumes: formato `TrackBody` (Task 2).
- Produces:
  - `captureOrigem(search: string, storage: Pick<Storage, "getItem" | "setItem">): string | null`: lê `origem` ou `utm_source` da query; se houver, normaliza (`normalizeOrigem`) e guarda em `sessionStorage` na chave `olimach.origem`; senão devolve o guardado.
  - `externalReferrerHost(referrer: string, siteHost: string): string | null`.
  - `sendEvent(body: TrackBody): void`: no-op se `import.meta.env.DEV && import.meta.env.VITE_TRACK_IN_DEV !== "1"`; usa `navigator.sendBeacon("/api/track", new Blob([json], { type: "application/json" }))` e, se indisponível ou `false`, `fetch(..., { method: "POST", keepalive: true })` com `.catch(() => {})`. Nunca lança.
  - `trackWhatsappClick(target: EventTarget | null): void`: sobe até o `a` mais próximo; se `href` contém `wa.me` ou `api.whatsapp.com`, envia `whatsapp_click` com `course` = `dataset.course ?? null` e `path` atual.
- No `SiteLayout`: o `referrer` externo só vai no primeiro `page_view` da aba (flag em memória); `origem` vai em todos os eventos.

- [ ] **Step 1: Testes que falham** (`environment` padrão node; criar `storage` falso e mockar `navigator`/`fetch` via `vi.stubGlobal`):
  - `captureOrigem("?origem=QR", s)` devolve `"qr"` e grava; depois `captureOrigem("", s)` devolve `"qr"`.
  - `externalReferrerHost("https://olimach.com.br/x", "olimach.com.br") === null`; `("https://l.instagram.com/", ...) === "l.instagram.com"`; `("", ...) === null`.
  - `sendEvent` não lança quando `sendBeacon` não existe e `fetch` rejeita.
  - `trackWhatsappClick` em `<a href="https://wa.me/55..." data-course="nr-35"><span/></a>` (clicando no `span`) envia `{ event: "whatsapp_click", course: "nr-35" }`; em link comum não envia. (Usar objetos falsos com `closest`, sem DOM real.)
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** `track.ts` e ligar no `SiteLayout` e no `Home`.
- [ ] **Step 4: Rodar testes, typecheck do site e `vite build` do site.**
- [ ] **Step 5: Commit** `"Gestão: site envia visitas e cliques no WhatsApp"`.

### Task 5: Tela Gestão no painel

**Files:**
- Create: `apps/admin/src/lib/site-analytics.ts`
- Test: `apps/admin/src/lib/site-analytics.test.ts`
- Create: `apps/admin/src/pages/Management.tsx`
- Modify: `apps/admin/src/App.tsx` (rota `/gestao`), `apps/admin/src/components/AdminLayout.tsx` (item "Gestão", ícone `ChartLine`, depois de "Relatórios", só quando `isAdminRole(profile?.role)`)

**Interfaces:**
- Consumes: RPC `site_analytics_summary` (Task 1) e o formato JSON da Task 1.
- Produces:
  - `type AnalyticsSummary` espelhando o JSON da Task 1.
  - `rangeForPreset(preset: 7 | 30 | 90, today: Date): { from: string; to: string }` (inclusivo, `to` = hoje em `America/Sao_Paulo`).
  - `clickRate(s: AnalyticsSummary["totals"]): number` (0 quando `visitors = 0`; senão `visitors_who_clicked / visitors`).
  - `percentLabel(value: number): string` (`0.1234 → "12,3%"`, pt-BR).
  - `fetchAnalytics(from: string, to: string): Promise<AnalyticsSummary>` via `supabase.rpc`.
- Tela: `PageHeader` "Gestão" com subtítulo "Acessos ao site"; seletor 7/30/90 dias e intervalo personalizado (dois `input type="date"`); blocos na ordem do spec (cartões; gráfico diário em SVG com barras de visitantes; cursos mais procurados com barra proporcional; canais e campanhas; estados e cidades; páginas). Estado vazio "Ainda não há acessos neste período". Nota: "Visitante único é estimado por dia, sem cookies. Robôs são filtrados." Se a rota for aberta por quem não é admin, `Navigate` para `/`. Erro `forbidden` mostra aviso, erro de função inexistente (migração não aplicada) mostra "Aplique a migração de acessos no Supabase".

- [ ] **Step 1: Testes que falham:** `rangeForPreset(7, new Date("2026-12-14T12:00:00-03:00"))` → `{ from: "2026-12-08", to: "2026-12-14" }`; `clickRate({ visitors: 0, ... }) === 0`; `clickRate({ visitors: 8, visitors_who_clicked: 2, ... }) === 0.25`; `percentLabel(0.1234) === "12,3%"`.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** a lib, a página, a rota e o item de menu, seguindo os componentes de `../components/ui` e `@olimach/ui` usados em `Reports.tsx`.
- [ ] **Step 4: Rodar testes, typecheck e `vite build` do admin; abrir `/gestao` no preview `olimach-admin` logado como admin e conferir estado vazio sem erros no console.**
- [ ] **Step 5: Commit** `"Gestão: tela de acessos ao site no painel"`.

### Task 6: Privacidade, guia de implantação e verificação final

**Files:**
- Modify: `apps/site/src/pages/Privacy.tsx` (parágrafo novo)
- Create: `docs/IMPLANTACAO_GESTAO.md`

- [ ] **Step 1:** Em `Privacy.tsx`, nova seção "Estatísticas de acesso": "Registramos estatísticas de uso do site, como páginas visitadas, cliques no WhatsApp, origem do acesso e região aproximada (estado e cidade), para entender o interesse nos nossos cursos. Não usamos cookies para isso e não guardamos seu endereço IP. Esses registros são mantidos por até 12 meses."
- [ ] **Step 2:** Escrever `docs/IMPLANTACAO_GESTAO.md` com o passo a passo da seção "Implantação" abaixo.
- [ ] **Step 3:** Rodar a verificação completa na raiz: `vitest run`, `tsc --noEmit -p apps/site`, `tsc --noEmit -p apps/site/tsconfig.api.json`, `tsc --noEmit -p apps/admin`, `eslint .` (só erros novos importam; os antigos estão listados no histórico) e `vite build` em `apps/site` e `apps/admin`.
- [ ] **Step 4: Commit** `"Gestão: política de privacidade e guia de implantação"`.

## Implantação (para o usuário, vai em `docs/IMPLANTACAO_GESTAO.md`)

1. **Gerar o segredo** no terminal: `openssl rand -hex 32`. Guarde o valor (não comitar, não mandar por chat).
2. **Supabase, SQL Editor:** colar e rodar `supabase/migrations/20261214000026_site_analytics.sql`.
3. **Supabase, SQL Editor:** `insert into public.site_tracking_secret (secret) values ('<SEGREDO>') on conflict (id) do update set secret = excluded.secret;`
4. **Vercel, projeto do site** (Root Directory `apps/site`) → Settings → Environment Variables: criar `TRACK_SECRET` = `<SEGREDO>` em Production (e Preview, se quiser testar lá). Conferir que `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` já existem.
5. **Publicar o código:** commit e push em `feat/update`, abrir o PR `feat/update` → `main` e fazer o merge. A Vercel publica site e painel a partir de `main`.
6. **Conferir o site:** abrir o site, navegar e clicar no WhatsApp de um curso. No navegador (F12 → Rede) a chamada `/api/track` deve responder 204. Na Vercel → Logs, não pode aparecer `track 401`/`forbidden` (se aparecer, o segredo da Vercel e o do banco estão diferentes).
7. **Conferir o painel:** entrar como administrador → menu Gestão → os acessos de teste aparecem (a região só vem em produção na Vercel).
8. **Links de campanha:** usar `?origem=qr` no QR code do cartão e `?origem=apresentacao` no link da apresentação comercial.
9. **Manutenção:** de tempos em tempos, no SQL Editor: `delete from public.site_events where created_at < now() - interval '12 months';`
