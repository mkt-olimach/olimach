import { portfolioTextsSchema, portfolioVideoSchema } from "@olimach/schemas";
import type { PortfolioTexts, PortfolioVideo } from "@olimach/schemas";
import { useEffect, useState } from "react";

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, "");
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

async function fetchRow(rpc: string): Promise<unknown> {
  if (!url || !anonKey) return null;
  const response = await fetch(`${url}/rest/v1/rpc/${rpc}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: anonKey, Authorization: `Bearer ${anonKey}` },
    body: "{}",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) return null;
  return ((await response.json()) as unknown[])[0] ?? null;
}

export interface PortfolioState {
  /** false enquanto os textos do painel nao chegam (evita mostrar o padrao e trocar em seguida). */
  ready: boolean;
  /** null = textos padrao (nada cadastrado, falha ou antes da migracao 29). */
  texts: PortfolioTexts | null;
  /** null = sem video (nada cadastrado, falha ou antes da migracao 28). */
  video: PortfolioVideo | null;
}

/** Video e textos da apresentacao, configurados no modulo Portfolio do painel. */
export function usePortfolio(): PortfolioState {
  const [state, setState] = useState<PortfolioState>({ ready: false, texts: null, video: null });
  useEffect(() => {
    let active = true;
    const update = (patch: Partial<PortfolioState>) => active && setState((current) => ({ ...current, ...patch }));
    fetchRow("public_portfolio_texts").then(
      (row) => update({ ready: true, texts: portfolioTextsSchema.safeParse(row).data ?? null }),
      () => update({ ready: true }),
    );
    fetchRow("public_portfolio").then(
      (row) => update({ video: portfolioVideoSchema.safeParse(row).data ?? null }),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, []);
  return state;
}
