-- Apresentacao comercial: a vitrine publica passa a devolver a validade do certificado (meses).
-- O tipo de retorno muda, entao recria a funcao. O site anterior ignora o campo novo.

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
  validity_months integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.slug, c.name, c.category, c.nr_code, c.workload_hours, c.theory_hours, c.practice_hours,
         c.modality, c.description, c.cover_path, c.validity_months
  from public.courses c
  where c.active
  order by c.name;
$$;

revoke all on function public.public_courses() from public;
grant execute on function public.public_courses() to anon, authenticated;
