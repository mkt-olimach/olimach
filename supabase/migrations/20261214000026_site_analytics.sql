-- Gestao: estatisticas de acesso ao site (visitas, cliques no WhatsApp, origem e regiao).
--
-- * Sem cookies e sem IP: o visitante e um hash que muda todo dia (calculado na funcao /api/track).
-- * Ninguem le nem grava direto nas tabelas. Gravacao: record_site_event, protegida por segredo
--   conhecido so pela funcao da Vercel. Leitura: site_analytics_summary, so admin, so agregados.
-- * Depois de aplicar, grave o segredo (ver docs/IMPLANTACAO_GESTAO.md).

create table public.site_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  event text not null check (event in ('page_view', 'whatsapp_click')),
  path text not null check (char_length(path) <= 200),
  course_slug text check (char_length(course_slug) <= 120),
  channel text not null check (char_length(channel) <= 40),
  referrer_host text check (char_length(referrer_host) <= 100),
  origem text check (char_length(origem) <= 100),
  country text check (char_length(country) <= 2),
  region text check (char_length(region) <= 10),
  city text check (char_length(city) <= 100),
  visitor_hash text not null check (char_length(visitor_hash) = 64)
);

create index site_events_created_at_idx on public.site_events (created_at);
create index site_events_event_idx on public.site_events (event, created_at);
create index site_events_visitor_idx on public.site_events (visitor_hash, created_at);

-- So o SHA-256 da senha: ela tambem entra no hash do visitante, e guardada aqui permitiria refaze-lo.
create table public.site_tracking_secret (
  id boolean primary key default true check (id),
  secret_sha256 text not null check (secret_sha256 ~ '^[0-9a-f]{64}$')
);

-- RLS ligada e sem policy: acesso so pelas funcoes abaixo.
alter table public.site_events enable row level security;
alter table public.site_tracking_secret enable row level security;
revoke all on public.site_events, public.site_tracking_secret from public, anon, authenticated;

create function public.record_site_event(
  p_secret text,
  p_event text,
  p_path text,
  p_course_slug text,
  p_channel text,
  p_referrer_host text,
  p_origem text,
  p_country text,
  p_region text,
  p_city text,
  p_visitor_hash text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.site_tracking_secret t where t.secret_sha256 = encode(sha256(convert_to(p_secret, 'UTF8')), 'hex')) then
    raise exception 'forbidden' using errcode = 'insufficient_privilege';
  end if;

  -- Retencao prometida na politica de privacidade (usa o indice de created_at; quase sempre nao ha o que apagar).
  delete from public.site_events e where e.created_at < now() - interval '12 months';

  -- Teto por visitante: dificulta inflar os numeros.
  if (
    select count(*) from public.site_events e
    where e.visitor_hash = p_visitor_hash
      and e.created_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'
  ) >= 100 then
    return;
  end if;

  insert into public.site_events
    (event, path, course_slug, channel, referrer_host, origem, country, region, city, visitor_hash)
  values
    (p_event, p_path, p_course_slug, p_channel, p_referrer_host, p_origem, p_country, p_region, p_city, p_visitor_hash);
end;
$$;

revoke all on function public.record_site_event(text, text, text, text, text, text, text, text, text, text, text) from public;
grant execute on function public.record_site_event(text, text, text, text, text, text, text, text, text, text, text) to anon, authenticated;

-- "visitors" e sempre a soma, por dia, dos visitantes distintos (o hash muda a cada dia).
create function public.site_analytics_summary(p_from date, p_to date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'insufficient_privilege';
  end if;
  if p_from is null or p_to is null or p_from > p_to or p_to - p_from >= 366 then
    raise exception 'invalid_range' using errcode = 'check_violation';
  end if;

  with ev as (
    select e.*,
           (e.created_at at time zone 'America/Sao_Paulo')::date as day,
           (e.created_at at time zone 'America/Sao_Paulo')::date::text || e.visitor_hash as visitor
    from public.site_events e
    where e.created_at >= p_from::timestamp at time zone 'America/Sao_Paulo'
      and e.created_at < (p_to + 1)::timestamp at time zone 'America/Sao_Paulo'
  )
  select jsonb_build_object(
    'totals', (
      select jsonb_build_object(
        'views', count(*) filter (where event = 'page_view'),
        'visitors', count(distinct visitor),
        'whatsapp_clicks', count(*) filter (where event = 'whatsapp_click'),
        'visitors_who_clicked', count(distinct visitor) filter (where event = 'whatsapp_click')
      ) from ev
    ),
    'daily', (
      select jsonb_agg(jsonb_build_object('day', d.day, 'visitors', coalesce(x.visitors, 0), 'views', coalesce(x.views, 0)) order by d.day)
      from (select p_from + g as day from generate_series(0, p_to - p_from) g) d
      left join (
        select day, count(distinct visitor) as visitors, count(*) filter (where event = 'page_view') as views
        from ev group by day
      ) x on x.day = d.day
    ),
    'courses', coalesce((
      select jsonb_agg(jsonb_build_object('slug', t.slug, 'name', t.name, 'visitors', t.visitors, 'clicks', t.clicks)
                       order by t.visitors desc, t.clicks desc, t.name)
      from (
        select ev.course_slug as slug, coalesce(max(c.name), ev.course_slug) as name,
               count(distinct ev.visitor) as visitors, count(*) as clicks
        from ev left join public.courses c on c.slug = ev.course_slug
        where ev.event = 'whatsapp_click' and ev.course_slug is not null
        group by ev.course_slug
      ) t
    ), '[]'::jsonb),
    'channels', coalesce((
      select jsonb_agg(jsonb_build_object('channel', t.channel, 'visitors', t.visitors) order by t.visitors desc, t.channel)
      from (select channel, count(distinct visitor) as visitors from ev group by channel) t
    ), '[]'::jsonb),
    'campaigns', coalesce((
      select jsonb_agg(jsonb_build_object('origem', t.origem, 'visitors', t.visitors) order by t.visitors desc, t.origem)
      from (select origem, count(distinct visitor) as visitors from ev where origem is not null group by origem) t
    ), '[]'::jsonb),
    'regions', coalesce((
      select jsonb_agg(jsonb_build_object('region', t.region, 'visitors', t.visitors) order by t.visitors desc, t.region)
      from (
        select case when country <> 'BR' then 'Exterior' else region end as region, count(distinct visitor) as visitors
        from ev where region is not null or country <> 'BR' group by 1
      ) t
    ), '[]'::jsonb),
    'cities', coalesce((
      select jsonb_agg(jsonb_build_object('city', t.city, 'region', t.region, 'visitors', t.visitors) order by t.visitors desc, t.city)
      from (
        select city, region, count(distinct visitor) as visitors from ev where city is not null
        group by city, region order by 3 desc, 1 limit 10
      ) t
    ), '[]'::jsonb),
    'pages', coalesce((
      select jsonb_agg(jsonb_build_object('path', t.path, 'views', t.views) order by t.views desc, t.path)
      from (select path, count(*) as views from ev where event = 'page_view' group by path order by 2 desc, 1 limit 10) t
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.site_analytics_summary(date, date) from public, anon;
grant execute on function public.site_analytics_summary(date, date) to authenticated;
