// Edge Function da equipe (somente administrador): convida um novo usuario e, com action "set_password", define uma
// nova senha para outro usuario (Configuracoes > Equipe > Definir senha).
// Unico ponto do projeto que usa service_role: criar contas no Auth exige a chave privada, que nunca vai ao navegador.
// O chamador e validado com o JWT dele (is_admin); o perfil e gravado com o JWT do chamador (RLS + auditoria).
// Segredo: ADMIN_URL (endereco do painel, ex.: https://admin.olimachtreinamentos.com.br). SUPABASE_URL, SUPABASE_ANON_KEY e
// SUPABASE_SERVICE_ROLE_KEY ja existem no ambiente das Edge Functions.
import { createClient } from "@supabase/supabase-js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROLES = ["admin", "secretaria"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PASSWORD_MESSAGE = "A senha deve ter de 8 a 72 caracteres, com letra maiúscula, letra minúscula, número e caractere especial.";

/** Mesma regra do painel (newPasswordSchema): 8 a 72 caracteres, maiuscula, minuscula, numero e especial. */
const strong = (p: string) => p.length >= 8 && p.length <= 72 && /[A-Z]/.test(p) && /[a-z]/.test(p) && /[0-9]/.test(p) && /[^A-Za-z0-9]/.test(p);

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const respond = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const fail = (status: number, code: string, message: string) => respond(status, { error: message, code });

type Client = ReturnType<typeof createClient>;

/**
 * Define a senha de outro usuario. Regras: chamador admin; nunca a propria senha (use Minha conta); so o super
 * administrador altera outro super administrador. A marca de troca obrigatoria e gravada com o JWT do chamador
 * (RLS + audit_log registram quem forcou a senha). Sessoes ja abertas do usuario nao sao encerradas.
 */
async function setPassword(asCaller: Client, service: () => Client, body: { user_id?: string; password?: string; require_change?: boolean }) {
  const userId = (body.user_id ?? "").trim();
  const password = typeof body.password === "string" ? body.password : "";
  const requireChange = body.require_change !== false;
  if (!UUID.test(userId)) return fail(400, "invalid_user", "Usuário inválido.");
  if (!strong(password)) return fail(400, "invalid_password", PASSWORD_MESSAGE);

  const { data: caller, error: callerError } = await asCaller.auth.getUser();
  if (callerError || !caller.user) return fail(401, "unauthorized", "Sessão expirada. Entre novamente.");
  if (caller.user.id === userId) return fail(400, "self", "Para trocar a sua senha, use Minha conta.");

  const [{ data: isAdmin, error: adminError }, { data: isSuper }] = await Promise.all([asCaller.rpc("is_admin"), asCaller.rpc("is_super_admin")]);
  if (adminError) return fail(500, "check_failed", "Não foi possível verificar a permissão.");
  if (isAdmin !== true) return fail(403, "forbidden", "Somente administradores definem senhas de outros usuários.");

  const { data: target, error: targetError } = await asCaller.from("profiles").select("id, role").eq("id", userId).maybeSingle();
  if (targetError) return fail(500, "lookup_failed", "Não foi possível localizar o usuário.");
  if (!target) return fail(404, "not_found", "Usuário não encontrado na equipe.");
  if ((target as { role: string }).role === "super_admin" && isSuper !== true) {
    return fail(403, "forbidden", "Somente o super administrador altera a senha de outro super administrador.");
  }

  const { error: updateError } = await service().auth.admin.updateUserById(userId, { password });
  if (updateError) {
    const weak = /weak|password/i.test(updateError.message);
    return fail(weak ? 400 : 502, weak ? "weak_password" : "update_failed", weak ? "O Supabase recusou a senha. Tente outra." : "Não foi possível alterar a senha.");
  }

  const { error: flagError } = await asCaller.from("profiles").update({ must_change_password: requireChange }).eq("id", userId);
  if (flagError) return respond(200, { id: userId, require_change: false, warning: "Senha alterada, mas não foi possível exigir a troca no próximo acesso." });
  return respond(200, { id: userId, require_change: requireChange });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return fail(405, "method_not_allowed", "Use POST.");

  const authorization = request.headers.get("Authorization");
  if (!authorization) return fail(401, "unauthorized", "Sessão ausente. Entre novamente.");

  const adminUrl = (Deno.env.get("ADMIN_URL") ?? "").replace(/\/$/, "");

  let body: { action?: string; email?: string; name?: string; role?: string; password?: string; user_id?: string; require_change?: boolean };
  try {
    body = await request.json();
  } catch {
    return fail(400, "invalid_body", "Corpo da requisição inválido.");
  }

  const url = Deno.env.get("SUPABASE_URL")!;
  const asCaller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const service = () => createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  if (body.action === "set_password") return setPassword(asCaller, service, body);
  if (body.action !== undefined && body.action !== "invite") return fail(400, "invalid_action", "Ação inválida.");
  const email = (body.email ?? "").trim().toLowerCase();
  const name = (body.name ?? "").trim();
  const role = body.role as (typeof ROLES)[number];
  if (!EMAIL.test(email) || email.length > 254) return fail(400, "invalid_email", "Informe um e-mail válido.");
  if (name.length < 2 || name.length > 120) return fail(400, "invalid_name", "Informe o nome (2 a 120 caracteres).");
  if (!ROLES.includes(role)) return fail(400, "invalid_role", "Papel inválido.");
  // Senha provisoria (opcional): mesma regra do painel (8 a 72 caracteres, maiuscula, minuscula, numero e especial).
  const password = typeof body.password === "string" && body.password.length > 0 ? body.password : null;
  if (password && !strong(password)) {
    return fail(400, "invalid_password", PASSWORD_MESSAGE);
  }
  if (!password && !adminUrl) return fail(422, "not_configured", "Configure o segredo ADMIN_URL na função antes de convidar.");

  const { data: isAdmin, error: adminError } = await asCaller.rpc("is_admin");
  if (adminError) return fail(500, "check_failed", "Não foi possível verificar a permissão.");
  if (isAdmin !== true) return fail(403, "forbidden", "Somente administradores convidam usuários.");

  const admin = service();
  // Com senha: cria a conta ja confirmada, sem e-mail; o usuario troca a senha no primeiro acesso.
  // Sem senha: convite por e-mail para o proprio usuario definir a senha.
  const { data: invited, error: inviteError } = password
    ? await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name } })
    : await admin.auth.admin.inviteUserByEmail(email, { redirectTo: `${adminUrl}/redefinir-senha`, data: { name } });
  if (inviteError || !invited.user) {
    const taken = /already|registered|exists/i.test(inviteError?.message ?? "");
    const failed = password ? "Não foi possível criar a conta." : "Não foi possível enviar o convite. Verifique o SMTP do Supabase.";
    return fail(taken ? 409 : 502, taken ? "already_registered" : "invite_failed", taken ? "Este e-mail já tem conta." : failed);
  }

  // Perfil gravado com o JWT do chamador: a RLS exige admin e o audit_log registra quem convidou.
  const { error: profileError } = await asCaller.from("profiles").insert({ id: invited.user.id, name, role, must_change_password: Boolean(password) });
  if (profileError) {
    // Convite enviado sem perfil: remove a conta para nao deixar usuario sem acesso e sem registro.
    await admin.auth.admin.deleteUser(invited.user.id);
    return fail(500, "profile_failed", "Não foi possível criar o perfil. Nada foi enviado.");
  }

  return respond(200, { id: invited.user.id, email, role, mode: password ? "password" : "email" });
});
