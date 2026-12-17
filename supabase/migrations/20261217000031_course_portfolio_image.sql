-- Imagem do portfolio: aparece acima do treinamento na pagina /apresentacao e no PDF. Opcional.
-- Fica no mesmo bucket publico das capas (course-covers), com as mesmas permissoes.
-- O tipo de retorno da vitrine muda, entao recria a funcao. O site anterior ignora o campo novo.

alter table public.courses
  add column portfolio_path text check (portfolio_path is null or length(portfolio_path) <= 200);

drop function public.public_courses();

create function public.public_courses()
returns table (
  slug text,
  name text,
  category public.course_category,
  nr_code text,
  workload_hours integer,
  theory_hours integer,
  practice_hours integer,
  modality text,
  description text,
  cover_path text,
  validity_months integer,
  portfolio_path text
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.slug, c.name, c.category, c.nr_code, c.workload_hours, c.theory_hours, c.practice_hours,
         c.modality, c.description, c.cover_path, c.validity_months, c.portfolio_path
  from public.courses c
  where c.active
  order by c.name;
$$;

revoke all on function public.public_courses() from public;
grant execute on function public.public_courses() to anon, authenticated;
