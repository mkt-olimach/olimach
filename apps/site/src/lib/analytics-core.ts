/**
 * Regras da contagem de acessos, usadas pelo site e pela funcao /api/track.
 * Sem dependencias: a funcao da Vercel importa este arquivo direto.
 */
export type TrackEvent = "page_view" | "whatsapp_click";

export interface TrackBody {
  event: TrackEvent;
  path: string;
  course?: string | null;
  referrer?: string | null;
  origem?: string | null;
}

const KNOWN_PATHS = new Set(["/", "/galeria", "/validar", "/privacidade", "/apresentacao"]);

/** Nunca devolve codigo de certificado, token de prova nem endereco desconhecido (pode ter dado pessoal). */
export function sanitizePath(path: string): string {
  const clean = (path.split(/[?#]/)[0] ?? "").toLowerCase().replace(/\/+$/, "") || "/";
  if (clean.startsWith("/validar/")) return "/validar/codigo";
  if (clean.startsWith("/prova/")) return "/prova/token";
  return KNOWN_PATHS.has(clean) ? clean : "/outra";
}

/** undefined = invalido; null = ausente. */
function optionalText(value: unknown, pattern: RegExp): string | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  return typeof value === "string" && pattern.test(value) ? value : undefined;
}

export function parseTrackBody(raw: unknown): TrackBody | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { event, path, ...rest } = raw as Record<string, unknown>;
  if (event !== "page_view" && event !== "whatsapp_click") return null;
  if (typeof path !== "string" || !path.startsWith("/") || path.length > 200) return null;
  const course = optionalText(rest.course, /^[a-z0-9-]{1,120}$/);
  const referrer = optionalText(rest.referrer, /^[a-zA-Z0-9.:-]{1,100}$/);
  const origem = optionalText(rest.origem, /^.{1,100}$/);
  if (course === undefined || referrer === undefined || origem === undefined) return null;
  return { event, path, course, referrer, origem };
}

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|curl|wget|python|node-fetch|^whatsapp\//i;

export function isBot(userAgent: string | null): boolean {
  return !userAgent || BOT.test(userAgent);
}

export function normalizeOrigem(value: string | null): string | null {
  return (value ?? "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40) || null;
}

const CHANNELS: Array<{ name: string; origem: string; host: RegExp }> = [
  { name: "Google", origem: "google", host: /(^|\.)google\.[a-z.]+$/ },
  { name: "Bing", origem: "bing", host: /(^|\.)bing\.com$/ },
  { name: "Instagram", origem: "instagram", host: /(^|\.)instagram\.com$/ },
  { name: "Facebook", origem: "facebook", host: /(^|\.)(facebook|fb)\.com$/ },
  { name: "WhatsApp", origem: "whatsapp", host: /(^|\.)(whatsapp\.com|wa\.me)$/ },
  { name: "LinkedIn", origem: "linkedin", host: /(^|\.)(linkedin\.com|lnkd\.in)$/ },
];

const bareHost = (host: string) => host.toLowerCase().replace(/^www\./, "");

export function classifyChannel(origem: string | null, referrerHost: string | null, siteHost: string): string {
  if (origem) return CHANNELS.find((c) => c.origem === origem)?.name ?? "Campanha";
  if (!referrerHost || bareHost(referrerHost) === bareHost(siteHost)) return "Direto";
  return CHANNELS.find((c) => c.host.test(referrerHost.toLowerCase()))?.name ?? "Outros";
}

export function readGeo(headers: Headers): { country: string | null; region: string | null; city: string | null } {
  let city: string | null = null;
  try {
    city = decodeURIComponent(headers.get("x-vercel-ip-city") ?? "").slice(0, 100) || null;
  } catch {
    // cabecalho malformado: segue sem cidade
  }
  return {
    country: headers.get("x-vercel-ip-country")?.slice(0, 2) || null,
    region: headers.get("x-vercel-ip-country-region")?.slice(0, 10) || null,
    city,
  };
}

/** Identifica o visitante so dentro do dia. O IP entra no calculo e nunca e gravado. */
export async function visitorHash(ip: string, userAgent: string, day: string, secret: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${ip}|${userAgent}|${day}|${secret}`));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function saoPauloDay(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);
}
