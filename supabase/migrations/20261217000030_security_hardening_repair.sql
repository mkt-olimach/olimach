-- Reparo do endurecimento de seguranca (substitui, em producao, a migration 21).
--
-- A migration 19 foi aplicada em producao antes de o arquivo receber request_client_ip() e o limite de tamanho das
-- respostas, e a 21 nao chegou a ser aplicada. Rodar so a 21 la quebraria validate_certificate, que depende dessa
-- funcao. Esta migration leva qualquer um dos dois estados ao mesmo resultado e pode rodar mais de uma vez.

-- 0) funcoes da migration 19 na versao atual
create or replace function public.request_client_ip()
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_headers json;
  v_xff text;
begin
  begin
    v_headers := pg_catalog.current_setting('request.headers', true)::json;
  exception when others then
    v_headers := null;
  end;
  v_xff := v_headers ->> 'x-forwarded-for';
  return pg_catalog.btrim(coalesce(
    nullif(v_headers ->> 'cf-connecting-ip', ''),
    nullif(v_headers ->> 'x-real-ip', ''),
    nullif((pg_catalog.string_to_array(coalesce(v_xff, ''), ','))[pg_catalog.array_length(pg_catalog.string_to_array(coalesce(v_xff, ''), ','), 1)], ''),
    'unknown'
  ));
end;
$$;
revoke all on function public.request_client_ip() from public, anon, authenticated;

create or replace function public.exam_rate_limited()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_hits integer;
begin
  delete from public.validation_rate_limit where window_start < now() - interval '1 hour';
  insert into public.validation_rate_limit as r (ip_hash, window_start, hits)
  values (encode(sha256(convert_to('exam:' || public.request_client_ip(), 'UTF8')), 'hex'), date_trunc('minute', now()), 1)
  on conflict (ip_hash, window_start) do update set hits = r.hits + 1
  returning r.hits into v_hits;
  return v_hits > 40; -- 40 chamadas por IP por minuto
end;
$$;
revoke all on function public.exam_rate_limited() from public, anon, authenticated;

create or replace function public.exam_submit(p_attempt_key text, p_answers jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  att public.exam_attempts%rowtype;
  a public.exam_assignments%rowtype;
  e public.exams%rowtype;
  v_total integer;
  v_correct integer := 0;
  v_score numeric(5, 1);
  v_late boolean;
  v_answers jsonb := case when jsonb_typeof(p_answers) = 'object' then p_answers else '{}'::jsonb end;
begin
  if public.exam_rate_limited() then
    return jsonb_build_object('status', 'rate_limited');
  end if;
  -- limite de tamanho: um aluno nao grava um payload arbitrariamente grande
  if pg_column_size(v_answers) > 65536 then
    return jsonb_build_object('status', 'invalid');
  end if;
  select * into att from public.exam_attempts
    where key_hash = encode(sha256(convert_to(coalesce(p_attempt_key, ''), 'UTF8')), 'hex');
  if not found then
    return jsonb_build_object('status', 'invalid');
  end if;
  select * into a from public.exam_assignments where id = att.assignment_id;
  select * into e from public.exams where id = a.exam_id;

  -- ja enviada: devolve o resultado gravado (idempotente)
  if att.finished_at is not null then
    return jsonb_build_object('status', 'ok', 'score', att.score, 'passed', att.passed, 'correct', att.correct_count,
                              'total', att.total_count, 'passing_score', e.passing_score, 'late', att.late);
  end if;

  select count(*) into v_total from public.exam_questions where exam_id = e.id;
  v_late := att.deadline_at is not null and now() > att.deadline_at + interval '30 seconds';
  if not v_late then
    select count(*) into v_correct
    from public.exam_questions q
    join public.exam_options o on o.question_id = q.id and o.is_correct
    where q.exam_id = e.id and (v_answers ->> q.id::text) = o.id::text;
  end if;
  v_score := case when v_total = 0 then 0 else round(100.0 * v_correct / v_total, 1) end;

  update public.exam_attempts
    set finished_at = now(), score = v_score, passed = (v_score >= e.passing_score),
        correct_count = v_correct, total_count = v_total, late = v_late, answers = v_answers
    where id = att.id;

  return jsonb_build_object('status', 'ok', 'score', v_score, 'passed', v_score >= e.passing_score, 'correct', v_correct,
                            'total', v_total, 'passing_score', e.passing_score, 'late', v_late);
end;
$$;
revoke all on function public.exam_submit(text, jsonb) from public;
grant execute on function public.exam_submit(text, jsonb) to anon, authenticated;

-- 1) anon sem acesso a tabelas
revoke all on all tables in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;

-- 2) URLs seguras
alter table public.company_settings drop constraint if exists company_settings_urls_http;
alter table public.company_settings
  add constraint company_settings_urls_http check (
    (website = '' or website ~* '^https?://')
    and (facebook = '' or facebook ~* '^https?://')
    and (instagram = '' or instagram ~* '^https?://')
    and (linkedin = '' or linkedin ~* '^https?://')
    and (youtube = '' or youtube ~* '^https?://')
  ) not valid;

-- 3) rate limit com IP confiavel
create or replace function public.validate_certificate(p_code text)
returns table (
  status text,
  student_name text,
  cpf_masked text,
  course_name text,
  workload_hours integer,
  issued_at timestamptz,
  expires_at timestamptz
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c_limit constant integer := 20;           -- tentativas por IP por minuto
  v_code text := pg_catalog.upper(pg_catalog.btrim(coalesce(p_code, '')));
  v_bucket timestamptz := pg_catalog.date_trunc('minute', now());
  v_hits integer;
begin
  delete from public.validation_rate_limit where window_start < now() - interval '1 hour';

  insert into public.validation_rate_limit as r (ip_hash, window_start, hits)
  values (
    pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(public.request_client_ip(), 'UTF8')), 'hex'),
    v_bucket,
    1
  )
  on conflict (ip_hash, window_start) do update set hits = r.hits + 1
  returning r.hits into v_hits;

  if v_hits > c_limit then
    -- nao usa raise: a excecao desfaria o incremento do contador
    return query select 'rate_limited'::text, null::text, null::text, null::text,
                        null::integer, null::timestamptz, null::timestamptz;
    return;
  end if;

  if v_code !~ '^[2-9A-HJ-NP-Z]{10}$' then
    return; -- formato invalido: nao consulta, nao ha linha
  end if;

  return query
    select
      case
        when c.status = 'revoked' then 'revoked'
        when c.expires_at is not null and c.expires_at < now() then 'expired'
        else 'valid'
      end::text,
      s.full_name,
      '***.' || pg_catalog.substr(s.cpf, 4, 3) || '.' || pg_catalog.substr(s.cpf, 7, 3) || '-**',
      co.name,
      co.workload_hours,
      c.issued_at,
      c.expires_at
    from public.certificates c
    join public.enrollments e on e.id = c.enrollment_id
    join public.students s on s.id = e.student_id
    join public.classes cl on cl.id = e.class_id
    join public.courses co on co.id = cl.course_id
    where c.code = v_code;
end;
$$;

revoke all on function public.validate_certificate(text) from public;
grant execute on function public.validate_certificate(text) to anon, authenticated;

-- 4) limites de upload nos buckets (colunas existem no Supabase; ignora em ambientes sem elas)
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'storage' and table_name = 'buckets' and column_name = 'allowed_mime_types'
  ) then
    update storage.buckets set file_size_limit = 2097152, allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'] where id = 'course-covers';
    update storage.buckets set file_size_limit = 2097152, allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'image/x-icon', 'image/vnd.microsoft.icon'] where id = 'branding';
    update storage.buckets set file_size_limit = 5242880, allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'] where id = 'gallery';
    update storage.buckets set file_size_limit = 1048576, allowed_mime_types = array['image/png', 'image/jpeg'] where id = 'signatures';
    update storage.buckets set file_size_limit = 10485760, allowed_mime_types = array['application/pdf'] where id = 'certificates';
  end if;
end;
$$;
