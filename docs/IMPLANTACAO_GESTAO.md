# Colocar no ar o módulo Gestão (acessos ao site)

O histórico começa quando estes passos terminam. Não há dados de antes.

## 1. Gerar a senha secreta

```bash
openssl rand -hex 32
```

Guarde num gerenciador de senhas. Não coloque no repositório nem envie por chat. O mesmo valor vai no banco (passo 3) e na Vercel (passo 4).

## 2. Aplicar a migração

No Supabase, abra o SQL Editor, cole o conteúdo de `supabase/migrations/20261214000026_site_analytics.sql` e rode uma vez.

## 3. Gravar a senha no banco

Ainda no SQL Editor, troque `SUA_SENHA` e rode:

```sql
insert into public.site_tracking_secret (secret_sha256)
values (encode(sha256(convert_to('SUA_SENHA', 'UTF8')), 'hex'))
on conflict (id) do update set secret_sha256 = excluded.secret_sha256;
```

O banco guarda só um resumo (SHA-256) da senha, não a senha.

## 4. Configurar a Vercel

No projeto do **site** (Root Directory `apps/site`), em Settings, Environment Variables, ambiente Production:

- crie `TRACK_SECRET` com a mesma senha;
- confira que `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` existem.

A variável só vale a partir da próxima publicação.

## 5. Publicar

Faça o merge do PR de `feat/update` para `main`. A Vercel publica o site e o painel.

## 6. Conferir

1. Abra o site publicado, navegue e clique no WhatsApp de um curso.
2. No painel, entre como administrador e abra Gestão. Os acessos aparecem com estado e cidade.

Se nada aparecer, veja os logs da função `/api/track` na Vercel. A resposta ao navegador é sempre 204, mesmo com erro, então só o log mostra o problema:

| Log | O que fazer |
|---|---|
| `track variaveis de ambiente ausentes` | Falta uma variável do passo 4, ou falta publicar de novo depois de criá-la |
| `track 401` ou `track 403` com `forbidden` | A senha da Vercel é diferente da senha do banco |
| `track 404` | A migração do passo 2 não foi aplicada |

## 7. Marcar os links de divulgação

Acrescente `?origem=` ao endereço do site. Use letras sem acento, números, hífen ou sublinhado:

- QR code do cartão: `https://www.olimachtreinamentos.com.br/?origem=qr`
- Apresentação comercial: `https://www.olimachtreinamentos.com.br/?origem=apresentacao`

Cada nome aparece no bloco Campanhas.

## Como ler os números

- Visitante é uma estimativa por dia: sem cookies, quem volta em outro dia conta de novo.
- "Cursos mais procurados" conta pessoas que clicaram no WhatsApp do curso, não cliques repetidos.
- Registros com mais de 12 meses são apagados automaticamente.
