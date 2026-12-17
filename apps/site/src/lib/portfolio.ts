import { portfolioVideoSchema } from "@olimach/schemas";
import type { PortfolioVideo } from "@olimach/schemas";
import { useEffect, useState } from "react";

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, "");
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Video configurado no modulo Portfolio do painel. Sem video, com falha ou antes da migracao 28: null. */
export function usePortfolioVideo(): PortfolioVideo | null {
  const [video, setVideo] = useState<PortfolioVideo | null>(null);
  useEffect(() => {
    if (!url || !anonKey) return;
    const controller = new AbortController();
    fetch(`${url}/rest/v1/rpc/public_portfolio`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: anonKey, Authorization: `Bearer ${anonKey}` },
      body: "{}",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.ok) setVideo(portfolioVideoSchema.array().parse(await response.json())[0] ?? null);
      })
      .catch(() => {
        /* a pagina funciona sem o video */
      });
    return () => controller.abort();
  }, []);
  return video;
}
