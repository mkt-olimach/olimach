-- Certificado bilingue (portugues / ingles): textos do cadastro em ingles, opcionais.
-- Vazio = o certificado usa o texto em portugues. Aditiva: so colunas novas com padrao ''.

alter table public.courses
  add column if not exists name_en text not null default '' check (length(name_en) <= 200),
  add column if not exists syllabus_en text not null default '',
  add column if not exists technical_reference_en text not null default '' check (length(technical_reference_en) <= 1000);

alter table public.certificate_signers
  add column if not exists qualification_en text not null default '' check (length(qualification_en) <= 200);
