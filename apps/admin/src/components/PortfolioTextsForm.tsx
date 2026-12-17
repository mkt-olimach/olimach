import { PORTFOLIO_TEXT_LIMITS, portfolioTextsSchema, portfolioTextsToSave, resolvePortfolioTexts } from "@olimach/schemas";
import type { PortfolioTexts } from "@olimach/schemas";
import { Button } from "@olimach/ui";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useCompany } from "../lib/company";
import { supabase } from "../lib/supabase";
import { useToast } from "../lib/toast";
import { Field, dbErrorMessage, inputClass } from "./ui";

const GROUPS = [
  { name: "Topo da página", title: "hero_title", text: "hero_text" },
  { name: "Sobre a empresa", title: "about_title", text: "about_text" },
  { name: "Certificado", title: "certificate_title", text: "certificate_text" },
] as const;

/** Textos da pagina /apresentacao. Mostra o que esta no ar; campo apagado volta ao texto padrao. */
export function PortfolioTextsForm() {
  const toast = useToast();
  const { company } = useCompany();
  const [saved, setSaved] = useState<PortfolioTexts | null>(null);
  const [edits, setEdits] = useState<Partial<PortfolioTexts>>({});
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const values = { ...resolvePortfolioTexts(saved, company), ...edits };

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from("portfolio_texts").select(Object.keys(PORTFOLIO_TEXT_LIMITS).join(", ")).maybeSingle();
    if (error) return setStatus("error");
    setSaved(data ? portfolioTextsSchema.parse(data) : null);
    setEdits({});
    setStatus("ready");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase
      .from("portfolio_texts")
      .upsert({ singleton: true, ...portfolioTextsToSave(values, company), updated_at: new Date().toISOString() });
    setBusy(false);
    if (error) return void toast.error(dbErrorMessage(error, {}));
    toast.success("Textos salvos. Já aparecem na apresentação.");
    await load();
  }

  return (
    <section className="mt-5 rounded-[15px] border border-line bg-surface p-5 shadow-sm">
      <h2 className="text-base text-navy-900">Textos da apresentação</h2>
      <p className="mt-1 text-xs text-muted">Valem para a página e para a versão impressa. Para voltar ao texto padrão, apague o campo e salve.</p>
      {status === "loading" && <p className="mt-4 text-sm text-muted">Carregando...</p>}
      {status === "error" && (
        <p role="alert" className="mt-4 text-sm text-danger">
          Não foi possível carregar os textos. Verifique se a migração 29 foi aplicada no Supabase.
        </p>
      )}
      {status === "ready" && (
        <form onSubmit={onSubmit} className="mt-5">
          <div className="grid gap-6 xl:grid-cols-3">
            {GROUPS.map((group) => (
              <fieldset key={group.name} className="min-w-0 space-y-4">
                <legend className="mb-3 text-sm font-extrabold text-navy-900">{group.name}</legend>
                {(["title", "text"] as const).map((part) => {
                  const key = group[part];
                  const limit = PORTFOLIO_TEXT_LIMITS[key];
                  return (
                    <Field key={key} label={part === "title" ? "Título" : "Texto"} hint={`${values[key].length} de ${limit} caracteres`}>
                      {(p) => (
                        <textarea
                          {...p}
                          rows={part === "title" ? 2 : 7}
                          maxLength={limit}
                          className={inputClass}
                          value={values[key]}
                          onChange={(e) => {
                            // Titulo em uma linha so.
                            const value = part === "title" ? e.target.value.replace(/\n/g, " ") : e.target.value;
                            setEdits((current) => ({ ...current, [key]: value }));
                          }}
                        />
                      )}
                    </Field>
                  );
                })}
              </fieldset>
            ))}
          </div>
          <Button type="submit" disabled={busy || Object.keys(edits).length === 0} className="mt-5">
            {busy ? "Salvando..." : "Salvar textos"}
          </Button>
        </form>
      )}
    </section>
  );
}
