import { PASSWORD_RULE_HINT, newPasswordSchema } from "@olimach/schemas";
import { Button } from "@olimach/ui";
import { useState } from "react";
import type { FormEvent } from "react";
import { roleLabel, useAuth } from "../../lib/auth";
import { supabase } from "../../lib/supabase";
import { useToast } from "../../lib/toast";
import { Field, inputClass } from "../ui";

type Errors = Partial<Record<"current" | "password" | "confirm", string>>;

export function AccountTab() {
  const { profile, session, updatePassword } = useAuth();
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const next: Errors = {};
    if (!current) next.current = "Informe a senha atual.";
    const parsed = newPasswordSchema.safeParse(password);
    if (!parsed.success) next.password = parsed.error.issues[0]?.message ?? "Senha inválida.";
    else if (password === current) next.password = "A nova senha deve ser diferente da atual.";
    if (!confirm) next.confirm = "Repita a nova senha.";
    else if (password !== confirm) next.confirm = "As senhas não conferem.";
    setErrors(next);
    if (Object.keys(next).length > 0 || !parsed.success) return;

    const email = session?.user.email;
    if (!supabase || !email) return setErrors({ current: "Sessão expirada. Entre novamente." });
    setBusy(true);
    // Confirma a senha atual antes de trocar.
    const { error: checkError } = await supabase.auth.signInWithPassword({ email, password: current });
    if (checkError) {
      setBusy(false);
      const throttled = /rate|too many/i.test(checkError.message);
      return setErrors({ current: throttled ? "Muitas tentativas. Aguarde alguns minutos e tente de novo." : "Senha atual incorreta." });
    }
    const message = await updatePassword(parsed.data);
    setBusy(false);
    if (message) return setErrors({ password: "Não foi possível atualizar a senha. Tente novamente." });
    setCurrent("");
    setPassword("");
    setConfirm("");
    toast.success("Senha atualizada.");
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="rounded-[15px] border border-line bg-surface p-5 shadow-sm">
        <h2 className="text-base">Minha conta</h2>
        <dl className="mt-4 space-y-3 text-sm">
          <div>
            <dt className="text-xs text-muted">Nome</dt>
            <dd className="font-medium text-ink">{profile?.name ?? "-"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">E-mail</dt>
            <dd className="font-medium text-ink">{session?.user.email ?? "-"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Perfil</dt>
            <dd className="font-medium text-ink">{profile ? roleLabel[profile.role] : "Sem perfil ativo"}</dd>
          </div>
        </dl>
      </section>

      <section className="rounded-[15px] border border-line bg-surface p-5 shadow-sm">
        <h2 className="text-base">Alterar senha</h2>
        <form onSubmit={onSubmit} noValidate className="mt-4 space-y-4">
          <Field label="Senha atual" error={errors.current}>
            {(p) => <input {...p} type="password" autoComplete="current-password" className={inputClass} value={current} onChange={(e) => setCurrent(e.target.value)} />}
          </Field>
          <Field label="Nova senha" error={errors.password} hint={PASSWORD_RULE_HINT}>
            {(p) => <input {...p} type="password" autoComplete="new-password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} />}
          </Field>
          <Field label="Repetir nova senha" error={errors.confirm}>
            {(p) => <input {...p} type="password" autoComplete="new-password" className={inputClass} value={confirm} onChange={(e) => setConfirm(e.target.value)} />}
          </Field>
          <Button type="submit" disabled={busy}>
            {busy ? "Salvando..." : "Salvar nova senha"}
          </Button>
        </form>
      </section>
    </div>
  );
}
