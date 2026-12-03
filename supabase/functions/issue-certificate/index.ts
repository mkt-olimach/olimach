// Edge Function: emite o certificado (gera o PDF, grava no Storage privado e cria o registro).
// Roda como o usuario que chamou (JWT repassado): RLS e triggers do banco continuam valendo, sem service_role.
// Dados da empresa: modulo White Label (company_settings); segredos SITE_URL, COMPANY_LEGAL_NAME e COMPANY_CNPJ
// servem de reserva (ver docs/OPERATIONS.md). SUPABASE_URL e SUPABASE_ANON_KEY
// ja existem no ambiente das Edge Functions.
import { createClient } from "@supabase/supabase-js";
import { addMonths, buildCertificatePdf, sha256Hex } from "../_shared/certificate-pdf.ts";
import type { Signer } from "../_shared/certificate-pdf.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function respond(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

const fail = (status: number, code: string, message: string) => respond(status, { error: message, code });

function maskCpf(value: string): string {
  const cpf = value.replace(/\D/g, "");
  return cpf.length === 11 ? `***.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-**` : "***.***.***-**";
}

type Client = ReturnType<typeof createClient>;

/** Baixa a imagem da assinatura (so PNG ou JPG; pdf-lib nao le WebP). Falha vira "sem assinatura". */
async function loadImage(client: Client, bucket: string, path: string | null): Promise<Signer["signature"]> {
  if (!path) return null;
  const type = /\.png$/i.test(path) ? "png" : /\.jpe?g$/i.test(path) ? "jpg" : null;
  if (!type) return null;
  const { data, error } = await client.storage.from(bucket).download(path);
  if (error || !data) return null;
  return { bytes: new Uint8Array(await data.arrayBuffer()), type };
}

interface Person {
  name: string;
  qualification: string;
  qualification_en?: string;
  registry: string;
  signature_path: string | null;
  sig_offset_x?: number;
  sig_offset_y?: number;
  sig_scale?: number;
}

async function toSigner(client: Client, person: Person): Promise<Signer> {
  return {
    name: person.name,
    qualification: person.qualification,
    qualificationEn: person.qualification_en ?? "",
    registry: person.registry,
    signature: await loadImage(client, "signatures", person.signature_path),
    adjust: { x: person.sig_offset_x ?? 0, y: person.sig_offset_y ?? 0, scale: person.sig_scale ?? 1 },
  };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return fail(405, "method_not_allowed", "Use POST.");

  const authorization = request.headers.get("Authorization");
  if (!authorization) return fail(401, "unauthorized", "Sessão ausente. Entre novamente.");

  let body: { enrollment_id?: string; issued_on?: string };
  try {
    body = await request.json();
  } catch {
    return fail(400, "invalid_body", "Corpo da requisição inválido.");
  }
  if (!body.enrollment_id || !UUID.test(body.enrollment_id)) {
    return fail(400, "invalid_body", "Informe a matrícula.");
  }

  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });

  // Emissao so por administrador. A secretaria solicita (RPC request_certificate) e o admin aprova aqui.
  // A policy de insert em certificates tambem exige is_admin(): esta checagem so devolve um erro claro.
  const { data: isAdmin } = await client.rpc("is_admin");
  if (isAdmin !== true) {
    return fail(403, "approval_required", "A emissão depende da aprovação de um administrador. Envie uma solicitação.");
  }

  // Dados da empresa: modulo White Label primeiro; segredos da funcao (SITE_URL, COMPANY_*) como reserva.
  const { data: company } = await client
    .from("company_settings")
    .select("company_name, legal_name, cnpj, phone, email, website, address, number, complement, neighborhood, city, state, postal_code, logo_path, logo_gray_path")
    .maybeSingle();
  const companyName = (company?.legal_name || company?.company_name || Deno.env.get("COMPANY_LEGAL_NAME") || "").trim();
  const companyCnpj = (company?.cnpj || Deno.env.get("COMPANY_CNPJ") || "").trim();
  const siteUrl = (Deno.env.get("SITE_URL") || company?.website || "").trim().replace(/\/$/, "");
  if (!siteUrl || !companyName || !companyCnpj) {
    return fail(422, "not_configured", "Informe razão social, CNPJ e site da empresa no módulo White Label (ou os segredos SITE_URL, COMPANY_LEGAL_NAME e COMPANY_CNPJ) antes de emitir.");
  }
  const join = (parts: Array<string | null | undefined>, sep: string) => parts.map((p) => (p ?? "").trim()).filter(Boolean).join(sep);
  const street = join([join([company?.address, company?.number], ", "), company?.complement], " - ");
  const companyContact = join(
    [join([join([street, company?.neighborhood], " - "), join([company?.city, company?.state], "/"), company?.postal_code ? `CEP ${company.postal_code}` : ""], " - "), company?.phone, company?.email, company?.website],
    "  |  ",
  );
  const companyLogo = await loadImage(client, "branding", company?.logo_path ?? null);
  const companyLogoGray = await loadImage(client, "branding", company?.logo_gray_path ?? null);

  // Matricula com turma, curso, aluno e instrutores. A RLS so devolve dados para a equipe.
  // Campos em ingles (migracao 25); sem a migracao (erro 42703), emite so com os textos em portugues.
  const courseColumns = "name, category, workload_hours, theory_hours, practice_hours, technical_reference, syllabus, validity_months";
  const lookup = (columns: string) =>
    client
      .from("enrollments")
      .select(`id, attendance_ok, approved, student:students(full_name, cpf), class:classes(start_date, end_date, location, course:courses(${columns}))`)
      .eq("id", body.enrollment_id!)
      .maybeSingle();
  let lookupResult = await lookup(`${courseColumns}, name_en, syllabus_en, technical_reference_en`);
  if (lookupResult.error?.code === "42703") lookupResult = await lookup(courseColumns);
  const { data: enrollment, error: enrollmentError } = lookupResult;
  if (enrollmentError) return fail(500, "lookup_failed", "Não foi possível consultar a matrícula.");
  if (!enrollment) return fail(404, "not_found", "Matrícula não encontrada ou sem permissão.");

  const row = enrollment as unknown as {
    attendance_ok: boolean;
    approved: boolean;
    student: { full_name: string; cpf: string } | null;
    class: {
      start_date: string;
      end_date: string;
      location: string;
      course: { name: string; name_en?: string; syllabus_en?: string; technical_reference_en?: string; category: string; workload_hours: number; theory_hours: number; practice_hours: number; technical_reference: string | null; syllabus: string | null; validity_months: number | null } | null;
    } | null;
  };
  const student = row.student;
  const klass = row.class;
  const course = klass?.course;
  if (!student || !klass || !course) return fail(404, "not_found", "Dados da matrícula incompletos.");
  if (course.category === "parceria") return fail(422, "partnership", "Cursos de parceria não emitem certificado.");
  if (!row.attendance_ok || !row.approved) return fail(422, "not_eligible", "O certificado exige presença confirmada e aprovação.");

  const { data: existing } = await client.from("certificates").select("id").eq("enrollment_id", body.enrollment_id).eq("status", "valid").limit(1);
  if (existing && existing.length > 0) return fail(409, "already_issued", "Esta matrícula já tem um certificado válido. Revogue-o para reemitir.");

  // Assinaturas padrao (Configuracoes): engenheiro tecnico, diretoria e tecnico em seguranca.
  const signerColumns = "role, name, qualification, registry, signature_path, sig_offset_x, sig_offset_y, sig_scale";
  let signerResult = await client.from("certificate_signers").select(`${signerColumns}, qualification_en`);
  if (signerResult.error?.code === "42703") signerResult = await client.from("certificate_signers").select(signerColumns);
  const { data: signerRows, error: signerError } = signerResult;
  if (signerError) return fail(500, "signers_failed", "Não foi possível consultar as assinaturas padrão.");
  const byRole = new Map((signerRows ?? []).map((r) => [r.role as string, r as Person]));
  // Funcao em portugues e em ingles (certificado bilingue).
  const ROLES: Array<[string, string, string]> = [
    ["engineer", "Engenheiro técnico", "Technical Engineer"],
    ["director", "Diretoria", "Director"],
    ["safety_technician", "Técnico em segurança", "Safety Technician"],
  ];
  const missing = ROLES.filter(([role]) => !byRole.has(role)).map(([, label]) => label);
  if (missing.length > 0) {
    return fail(422, "signers_missing", `Configure as assinaturas padrão em Configurações antes de emitir. Faltam: ${missing.join(", ")}.`);
  }
  const signers: Array<{ role: string; roleEn: string; signer: Signer }> = [];
  for (const [role, label, labelEn] of ROLES) signers.push({ role: label, roleEn: labelEn, signer: await toSigner(client, byRole.get(role)!) });

  const { data: code, error: codeError } = await client.rpc("generate_certificate_code");
  if (codeError || typeof code !== "string") return fail(500, "code_failed", "Não foi possível gerar o código do certificado.");

  // Data de emissao: hoje por padrao; o administrador pode informar uma data passada (YYYY-MM-DD).
  // Nunca futura e nunca antes do fim da turma. Meio-dia UTC mantem o dia estavel em qualquer fuso.
  const today = new Date().toISOString().slice(0, 10);
  let issuedAt = new Date();
  if (body.issued_on !== undefined && body.issued_on !== null && body.issued_on !== "") {
    const day = String(body.issued_on);
    const valid = /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(`${day}T12:00:00Z`)) && new Date(`${day}T12:00:00Z`).toISOString().slice(0, 10) === day;
    if (!valid) return fail(400, "invalid_date", "Data de emissão inválida.");
    if (day > today) return fail(422, "future_date", "A data de emissão não pode ser futura.");
    if (day < klass.end_date) return fail(422, "before_class_end", "A data de emissão não pode ser anterior ao fim da turma.");
    if (day !== today) issuedAt = new Date(`${day}T12:00:00Z`);
  }
  const expiresAt = course.validity_months ? addMonths(issuedAt, course.validity_months) : null;

  let pdf: Uint8Array;
  try {
    pdf = await buildCertificatePdf({
      code,
      studentName: student.full_name,
      cpfMasked: maskCpf(student.cpf),
      courseName: course.name,
      courseNameEn: course.name_en ?? "",
      workloadHours: course.workload_hours,
      theoryHours: course.theory_hours,
      practiceHours: course.practice_hours,
      technicalReference: course.technical_reference ?? "",
      technicalReferenceEn: course.technical_reference_en ?? "",
      startDate: klass.start_date,
      endDate: klass.end_date,
      location: klass.location,
      issuedAt,
      expiresAt,
      syllabus: course.syllabus ?? "",
      syllabusEn: course.syllabus_en ?? "",
      signers,
      companyName,
      companyCnpj,
      companyLogo,
      companyLogoGray,
      companyContact,
      validationUrl: `${siteUrl}/validar/${code}`,
    });
  } catch (error) {
    console.error("pdf generation failed", error);
    return fail(500, "pdf_failed", "Não foi possível gerar o PDF.");
  }

  const pdfPath = `${code}.pdf`;
  const { error: uploadError } = await client.storage.from("certificates").upload(pdfPath, pdf, { contentType: "application/pdf", upsert: false });
  if (uploadError) return fail(500, "upload_failed", "Não foi possível salvar o PDF.");

  const { data: certificate, error: insertError } = await client
    .from("certificates")
    .insert({
      enrollment_id: body.enrollment_id,
      code,
      issued_at: issuedAt.toISOString(),
      pdf_path: pdfPath,
      pdf_sha256: await sha256Hex(pdf),
    })
    .select("id, code, expires_at")
    .single();
  if (insertError || !certificate) {
    // O PDF ja subiu: o Storage nao permite excluir (imutavel), entao fica um arquivo sem registro. Inofensivo (codigo unico).
    console.error("certificate insert failed", insertError);
    return fail(insertError?.code === "23505" ? 409 : 422, "insert_failed", insertError?.message ?? "Não foi possível registrar o certificado.");
  }

  // Se havia solicitacao pendente desta matricula, ela passa a aprovada (falha aqui nao desfaz a emissao).
  const { error: completeError } = await client.rpc("complete_certificate_request", { p_certificate_id: certificate.id });
  if (completeError) console.error("complete_certificate_request failed", completeError);

  return respond(200, { id: certificate.id, code: certificate.code, pdf_path: pdfPath });
});
