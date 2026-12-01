// Edge Function: administrador define uma nova senha para outro usuario da equipe.
// Usa service_role (trocar a senha de outra conta no Auth exige a chave privada, que nunca vai ao navegador).
// O chamador e validado com o JWT dele (is_admin); a marca de troca obrigatoria e gravada com o JWT do chamador
// (RLS + auditoria registram quem forcou a senha). SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY
// ja existem no ambiente das Edge Functions.
import { createClient } from "@supabase/supabase-js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const respond = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const fail = (status: number, code: string, message: string) => respond(status, { error: message, code });

/** Mesma regra do painel (newPasswordSchema): 8 a 72 caracteres, maiuscula, minuscula, numero e especial. */
function validPassword(p: string): boolean {
  return p.length >= 8 && p.length <= 72 && /[A-Z]/.test(p) && /[a-z]/.test(p) && /[0-9]/.test(p) && /[^A-Za-z0-9]/.test(p);
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return fail(405, "method_not_allowed", "Use POST.");

  const authorization = request.headers.get("Authorization");
  if (!authorization) return fail(401, "unauthorized", "Sessão ausente. Entre novamente.");

  let body: { user_id?: string; password?: string; require_change?: boolean };
  try {
    body = await request.json();
  } catch {
    return fail(400, "invalid_body", "Corpo da requisição inválido.");
  }
  const userId = (body.user_id ?? "").trim();
  const password = typeof body.password === "string" ? body.password : "";
  const requireChange = body.require_change !== false;
  if (!UUID.test(userId)) return fail(400, "invalid_user", "Usuário inválido.");
  if (!validPassword(password)) {
    return fail(400, "invalid_password", "A senha deve ter de 8 a 72 caracteres, com letra maiúscula, letra minúscula, número e caractere especial.");
  }

  const url = Deno.env.get("SUPABASE_URL")!;
  const asCaller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });

  const { data: caller, error: callerError } = await asCaller.auth.getUser();
  if (callerError || !caller.user) return fail(401, "unauthorized", "Sessão expirada. Entre novamente.");
  if (caller.user.id === userId) return fail(400, "self", "Para trocar a sua senha, use Minha conta.");

  const [{ data: isAdmin, error: adminError }, { data: isSuper }] = await Promise.all([asCaller.rpc("is_admin"), asCaller.rpc("is_super_admin")]);
  if (adminError) return fail(500, "check_failed", "Não foi possível verificar a permissão.");
  if (isAdmin !== true) return fail(403, "forbidden", "Somente administradores definem senhas de outros usuários.");

  // Perfil lido com o JWT do chamador (RLS: admin le a equipe).
  const { data: target, error: targetError } = await asCaller.from("profiles").select("id, role").eq("id", userId).maybeSingle();
  if (targetError) return fail(500, "lookup_failed", "Não foi possível localizar o usuário.");
  if (!target) return fail(404, "not_found", "Usuário não encontrado na equipe.");
  if (target.role === "super_admin" && isSuper !== true) return fail(403, "forbidden", "Somente o super administrador altera a senha de outro super administrador.");

  const service = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { error: updateError } = await service.auth.admin.updateUserById(userId, { password });
  if (updateError) {
    const weak = /weak|password/i.test(updateError.message);
    return fail(weak ? 400 : 502, weak ? "weak_password" : "update_failed", weak ? "O Supabase recusou a senha. Tente outra." : "Não foi possível alterar a senha.");
  }

  // Marca (ou limpa) a troca obrigatoria com o JWT do chamador: o audit_log registra quem forcou a senha.
  const { error: flagError } = await asCaller.from("profiles").update({ must_change_password: requireChange }).eq("id", userId);
  if (flagError) return respond(200, { id: userId, require_change: false, warning: "Senha alterada, mas não foi possível exigir a troca no próximo acesso." });

  return respond(200, { id: userId, require_change: requireChange });
});
