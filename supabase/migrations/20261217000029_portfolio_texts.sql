-- Portfolio: textos da pagina /apresentacao editaveis no painel (topo, sobre a empresa e certificado).
--
-- * Uma linha so. Campo vazio = o site usa o texto padrao, com o nome e a cidade da empresa.
-- * Leitura: equipe. Escrita: administradores. O site le so via public.public_portfolio_texts().

create table public.portfolio_texts (
  singleton boolean primary key default true check (singleton),
  hero_title text not null default '' check (length(hero_title) <= 120),
  hero_text text not null default '' check (length(hero_text) <= 300),
  about_title text not null default '' check (length(about_title) <= 80),
  about_text text not null default '' check (length(about_text) <= 600),
  certificate_title text not null default '' check (length(certificate_title) <= 80),
  certificate_text text not null default '' check (length(certificate_text) <= 600),
  updated_at timestamptz not null default now()
);

alter table public.portfolio_texts enable row level security;

create policy portfolio_texts_select on public.portfolio_texts
  for select to authenticated using ((select public.is_staff()));
create policy portfolio_texts_write on public.portfolio_texts
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on public.portfolio_texts from anon;
grant select, insert, update, delete on public.portfolio_texts to authenticated;

create trigger audit_portfolio_texts
  after insert or update or delete on public.portfolio_texts
  for each row execute function public.audit_row();

create function public.public_portfolio_texts()
returns table (
  hero_title text,
  hero_text text,
  about_title text,
  about_text text,
  certificate_title text,
  certificate_text text
)
language sql
stable
security definer
set search_path = ''
as $$
  select t.hero_title, t.hero_text, t.about_title, t.about_text, t.certificate_title, t.certificate_text
  from public.portfolio_texts t;
$$;

revoke all on function public.public_portfolio_texts() from public;
grant execute on function public.public_portfolio_texts() to anon, authenticated;
