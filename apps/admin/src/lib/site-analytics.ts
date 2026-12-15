import { supabase } from "./supabase";

/** Resposta da RPC public.site_analytics_summary. "visitors" e a soma dos visitantes distintos de cada dia. */
export interface AnalyticsSummary {
  totals: { views: number; visitors: number; whatsapp_clicks: number; visitors_who_clicked: number };
  daily: Array<{ day: string; visitors: number; views: number }>;
  courses: Array<{ slug: string; name: string; visitors: number; clicks: number }>;
  channels: Array<{ channel: string; visitors: number }>;
  campaigns: Array<{ origem: string; visitors: number }>;
  regions: Array<{ region: string; visitors: number }>;
  cities: Array<{ city: string; region: string | null; visitors: number }>;
  pages: Array<{ path: string; views: number }>;
}

export type Preset = 7 | 30 | 90;

const DAY = 86_400_000;

export function rangeForPreset(preset: Preset, today: Date): { from: string; to: string } {
  const to = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(today);
  return { from: new Date(Date.parse(to) - (preset - 1) * DAY).toISOString().slice(0, 10), to };
}

/** Mesmos limites da RPC. */
export function rangeError(from: string, to: string): string | null {
  if (!from || !to) return "Informe as duas datas.";
  if (from > to) return "A data inicial precisa ser anterior à final.";
  if ((Date.parse(to) - Date.parse(from)) / DAY >= 366) return "O período pode ter no máximo 366 dias.";
  return null;
}

export function clickRate(totals: AnalyticsSummary["totals"]): number {
  return totals.visitors === 0 ? 0 : totals.visitors_who_clicked / totals.visitors;
}

export function percentLabel(value: number): string {
  return `${(value * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

const PAGES: Record<string, string> = {
  "/": "Página inicial",
  "/galeria": "Galeria",
  "/validar": "Validar certificado",
  "/validar/codigo": "Resultado da validação",
  "/prova/token": "Prova online",
  "/privacidade": "Política de privacidade",
  "/apresentacao": "Apresentação comercial",
  "/outra": "Outros endereços",
};

export const pageLabel = (path: string): string => PAGES[path] ?? path;

export function analyticsErrorMessage(code: string | undefined): string {
  if (code === "PGRST202" || code === "42883") return "Aplique a migração de acessos ao site no Supabase para usar este módulo.";
  if (code === "42501") return "Só administradores podem ver os acessos ao site.";
  return "Não foi possível carregar os acessos. Tente novamente.";
}

/** Lanca Error com mensagem pronta para a tela. */
export async function fetchAnalytics(from: string, to: string): Promise<AnalyticsSummary> {
  if (!supabase) throw new Error("Supabase não configurado neste ambiente.");
  const { data, error } = await supabase.rpc("site_analytics_summary", { p_from: from, p_to: to });
  if (error) throw new Error(analyticsErrorMessage(error.code));
  return data as AnalyticsSummary;
}
