-- Portfolio: video do YouTube exibido no topo da pagina /apresentacao, configurado no painel.
--
-- * Uma linha so (singleton, como company_settings). Guarda o codigo do video, nao a URL digitada:
--   o site monta o endereco do player, entao nenhum outro site pode ser incorporado por aqui.
-- * Leitura: equipe. Escrita: administradores. O site le so via public.public_portfolio().

create table public.portfolio_settings (
  singleton boolean primary key default true check (singleton),
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  title text not null default '' check (length(title) <= 120),
  sound boolean not null default false,
  autoplay boolean not null default true,
  loop boolean not null default true,
  controls boolean not null default true,
  start_seconds integer not null default 0 check (start_seconds between 0 and 86400),
  end_seconds integer check (end_seconds between 1 and 86400),
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  check (end_seconds is null or end_seconds > start_seconds)
);

alter table public.portfolio_settings enable row level security;

create policy portfolio_settings_select on public.portfolio_settings
  for select to authenticated using ((select public.is_staff()));
create policy portfolio_settings_write on public.portfolio_settings
  for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

grant select, insert, update, delete on public.portfolio_settings to authenticated;

create trigger audit_portfolio_settings
  after insert or update or delete on public.portfolio_settings
  for each row execute function public.audit_row();

create function public.public_portfolio()
returns table (
  youtube_id text,
  title text,
  sound boolean,
  autoplay boolean,
  loop boolean,
  controls boolean,
  start_seconds integer,
  end_seconds integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.youtube_id, p.title, p.sound, p.autoplay, p.loop, p.controls, p.start_seconds, p.end_seconds
  from public.portfolio_settings p
  where p.active;
$$;

revoke all on function public.public_portfolio() from public;
grant execute on function public.public_portfolio() to anon, authenticated;
