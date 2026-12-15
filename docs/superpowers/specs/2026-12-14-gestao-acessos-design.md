# Módulo Gestão: acessos ao site (design)

Data: 2026-12-14. Status: aguardando aprovação do usuário.

## Intenção

O cliente quer saber **quais cursos mais atraem interesse** e **de onde vêm os visitantes** do site. Isso orienta a divulgação e as visitas comerciais (o link da apresentação comercial e o QR code do cartão também devem aparecer como origem). Hoje o site não registra nenhuma visita; o histórico começa no dia em que o módulo entrar no ar.

## Objetivos

- Contar visitas e visitantes únicos estimados por dia.
- Medir interesse por curso: cliques no botão de WhatsApp de cada card de curso (sinal principal) e cliques no WhatsApp geral.
- Mostrar a origem: canal (Google, Instagram, Facebook, WhatsApp, LinkedIn, Bing, Direto, Outros) e campanhas marcadas por `?origem=` (ex.: `qr`, `apresentacao`).
- Mostrar a região: estado e cidade aproximados.
- Exibir tudo num menu novo "Gestão" no painel, com filtro de período.

## Fora do escopo

- Dados anteriores à implantação.
- Dispositivo/navegador detalhado, mapa de calor, gravação de sessão, funil.
- Ferramentas de terceiros (Google Analytics, Plausible etc.).
- Contagem de acessos ao painel admin.

## Antiobjetivos (seria fracasso mesmo funcionando)

- Usar cookies ou identificador persistente, exigindo banner de consentimento.
- Guardar IP, e-mail, CPF ou qualquer dado pessoal; dado pessoal em URL.
- Permitir que qualquer pessoa leia os dados (só admin) ou grave direto na tabela.
- Deixar o site mais lento ou quebrar se a contagem falhar (envio em segundo plano, falha silenciosa).

## Restrições do projeto

- RLS em todas as tabelas; leitura via RPC `security definer` com `search_path` vazio, checando papel.
- `service_role` só em Edge Functions do Supabase.
- Migração aditiva nova em `supabase/migrations`, aplicada pelo usuário no SQL Editor.
- CSP do site já permite `'self'` e `*.supabase.co` em `connect-src`; não abrir para terceiros.
- Textos em pt-BR, sem travessão. Política de privacidade atualizada (LGPD).

## Abordagens consideradas

- **A. Contagem própria no Supabase, exibida no painel (escolhida pelo usuário).** Dados no banco do projeto, sem cookies, sem custo mensal. Custo: construir os gráficos; visitante único é estimativa diária; filtro de robôs básico.
- B. Ferramenta pronta (Plausible/GA4) embutida no painel. Rápida, mas com custo recorrente ou cookies/banner, dados com terceiros e interesse por curso dependente de configuração externa.
- C. Misto (A para cursos, B para tráfego). Divide a informação em dois lugares; descartada.

## Design

### Coleta (site)

1. O site chama `POST /api/track` (mesma origem) com `navigator.sendBeacon` ou `fetch(..., { keepalive: true })`, sem bloquear nada e ignorando erros.
2. Eventos:
   - `page_view`: a cada navegação de rota (`/`, `/validar`, `/galeria`, `/prova/...` etc.), com `path` sem query string e sem o código do certificado (ex.: `/validar/:code` vira `/validar/codigo`; o mesmo vale para rotas de prova com token).
   - `whatsapp_click`: clique em qualquer link do WhatsApp, com `course_slug` quando for o botão do card de curso; vazio quando for o WhatsApp geral (hero, rodapé, contato).
3. Junto vão: `referrer` (o site manda só o host do `document.referrer`, e só se for de outro domínio) e `origem` (lido de `?origem=` ou `utm_source` na URL de entrada e mantido em `sessionStorage` durante a aba, para os eventos seguintes da mesma visita).
4. Desligado em desenvolvimento local (o `vite dev` não serve `/api`), salvo variável explícita.

### Função na Vercel (`apps/site/api/track.ts`)

- Confirmado pelo usuário: o projeto do site na Vercel tem Root Directory `apps/site`, então a função fica em `apps/site/api/track.ts` e o rewrite de `apps/site/vercel.json` precisa deixar `/api/` de fora. A função deve ser autocontida (sem importar pacotes do workspace) para não depender de empacotamento do monorepo.
- O usuário cria `TRACK_SECRET` nas variáveis de ambiente desse projeto e grava o mesmo valor na tabela privada pelo SQL Editor (passo documentado no guia de implantação).

- Lê cabeçalhos de geolocalização da Vercel (`x-vercel-ip-country`, `x-vercel-ip-country-region`, `x-vercel-ip-city`, este último URL-encoded) e o `user-agent`.
- Descarta robôs por padrão de user-agent (bot, crawler, spider, headless, preview de link etc.).
- Calcula `visitor_hash = sha256(ip + user-agent + data do dia + segredo)`. O IP nunca é gravado; como o sal muda por dia, não dá para seguir a mesma pessoa entre dias.
- Valida o corpo (zod): tipo de evento na lista, `path` até 200 caracteres, `course_slug` no formato de slug, `referrer`/`origem` até 100.
- Grava chamando a RPC `public.record_site_event(...)` com a anon key e o segredo `TRACK_SECRET` (variável só no servidor da Vercel, nunca no bundle). A RPC confere o segredo contra um valor guardado numa tabela privada sem acesso a `anon`/`authenticated`. Assim ninguém grava direto no banco a partir do navegador.
- Responde 204 sempre (inclusive quando descarta), sem corpo.

### Banco (migração `2026121400000X_site_analytics.sql`)

- Tabela `site_events`: `id bigint identity`, `created_at timestamptz default now()`, `event text check in ('page_view','whatsapp_click')`, `path text`, `course_slug text null`, `referrer_host text null`, `origem text null`, `country text null`, `region text null`, `city text null`, `visitor_hash text not null`. Índices por `created_at` e `(event, created_at)`.
- RLS ligada, **nenhuma policy** de leitura ou escrita para `anon`/`authenticated`. Acesso só pelas RPCs.
- Tabela privada `site_tracking_secret` (uma linha) com o segredo; sem grants. O usuário define o valor no SQL Editor.
- `record_site_event(p_secret, p_event, p_path, p_course_slug, p_referrer_host, p_origem, p_country, p_region, p_city, p_visitor_hash)`: `security definer`, `search_path` vazio, executável por `anon`; valida o segredo e os tamanhos; insere.
- `site_analytics_summary(p_from date, p_to date)`: `security definer`, só `authenticated` e retorna erro se `not public.is_admin()`. Devolve um JSON com:
  - totais: visualizações, visitantes únicos estimados (soma dos distintos por dia), cliques no WhatsApp (por curso e geral), taxa de cliques por visitante;
  - série diária: visitantes e visualizações;
  - ranking de cursos por cliques, com nome do curso (junção com `courses` por slug; slug sem curso aparece como está);
  - origens: canal calculado a partir de `origem` (prioridade) ou `referrer_host`, com contagem de visitantes;
  - regiões: top estados e top 10 cidades por visitantes;
  - páginas mais vistas.
- Proteção contra inflar números (**decisão do agente**): a RPC ignora silenciosamente eventos acima de 100 por `visitor_hash` por dia (índice em `(visitor_hash, created_at)`). Além disso, o ranking de cursos conta **visitantes distintos que clicaram** em cada curso, não cliques brutos, então repetir cliques não muda a posição.
- Canais (**decisão do agente**): quando há `origem`, valores conhecidos (`google`, `instagram`, `facebook`, `whatsapp`, `linkedin`, `bing`) caem no canal correspondente; qualquer outro valor (ex.: `qr`, `apresentacao`) vira o canal "Campanha" e aparece também na lista de campanhas com o próprio nome. Sem `origem`, o canal vem do `referrer_host`; sem referrer, "Direto".
- Taxa de cliques (**decisão do agente**): fração de visitantes únicos do dia que clicaram no WhatsApp pelo menos uma vez, somada no período. Rótulo: "Visitantes que chamaram no WhatsApp".
- Retenção: manter 12 meses. **Decisão do agente:** o projeto não usa `pg_cron`, então a limpeza é um `delete` manual no SQL Editor, documentado no guia de implantação; sem função de limpeza no banco.

### Painel (`apps/admin`)

- Menu "Gestão" (ícone de gráfico de linha do lucide), rota `/gestao`, visível para admin e super admin; secretaria não vê o menu e a RPC recusa.
- Filtro de período: 7, 30 (padrão) e 90 dias e intervalo personalizado.
- Blocos, nesta ordem:
  1. Cartões: visitantes únicos, visualizações, cliques no WhatsApp, taxa de cliques.
  2. Gráfico de visitantes por dia (barras ou linha em SVG próprio, sem biblioteca nova).
  3. Cursos mais procurados: lista ordenada com barra horizontal proporcional.
  4. De onde vêm: canais (barras) e campanhas `origem`.
  5. Regiões: estados e cidades.
  6. Páginas mais vistas.
- Estado vazio claro ("Ainda não há acessos neste período").
- Texto curto explicando que visitante único é estimativa por dia e que robôs são filtrados.

### Privacidade

- Atualizar `/privacidade` com um parágrafo: o site registra estatísticas de acesso (páginas vistas, cliques, origem e região aproximada) sem cookies e sem guardar o IP, para entender o interesse nos cursos.

## Decisões do agente (para o usuário conferir)

- Coleta via função na Vercel, para obter região sem guardar IP; segredo compartilhado protege a gravação.
- Visitante único por hash diário, sem cookie.
- Sinal de interesse = clique no WhatsApp do curso (o site não tem página por curso).
- Acesso só para admin e super admin.
- Retenção de 12 meses.
- Gráficos em SVG/CSS próprios, sem nova dependência.

## Deixado para o construtor

- Lista exata de padrões de robôs e regras de canal por host.
- Forma do JSON de retorno e componentes do painel.
- Como `vercel.json` do site trata `/api/*` (a regra de rewrite atual manda tudo que não é `assets/` para `index.html` e precisa excluir `/api/`).
- Testes: validação do corpo, classificação de canal, anonimização do path, RPC recusando não-admin.
