import { z } from "zod";

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set(["youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com"]);

/** Linha devolvida por public.public_portfolio(): video do topo da pagina /apresentacao. */
export const portfolioVideoSchema = z.object({
  youtube_id: z.string().regex(YOUTUBE_ID),
  title: z.string().default(""),
  sound: z.boolean(),
  autoplay: z.boolean(),
  loop: z.boolean(),
  controls: z.boolean(),
  start_seconds: z.number().int().min(0),
  end_seconds: z.number().int().positive().nullable(),
});
export type PortfolioVideo = z.infer<typeof portfolioVideoSchema>;

/** Mesmos padroes da tabela portfolio_settings. */
export const DEFAULT_PORTFOLIO: PortfolioVideo = {
  youtube_id: "",
  title: "",
  sound: false,
  autoplay: true,
  loop: true,
  controls: true,
  start_seconds: 0,
  end_seconds: null,
};

/** Codigo do video e tempo inicial de um link do YouTube. null = nao e um link de video do YouTube. */
export function parseYoutubeUrl(input: string): { id: string; start: number } | null {
  const raw = input.trim();
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  let id: string | null | undefined;
  if (host === "youtu.be") id = parts[0];
  else if (YOUTUBE_HOSTS.has(host)) id = ["shorts", "embed", "live"].includes(parts[0] ?? "") ? parts[1] : url.searchParams.get("v");
  if (!id || !YOUTUBE_ID.test(id)) return null;

  const time = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(url.searchParams.get("t") ?? url.searchParams.get("start") ?? "");
  const [h, m, s] = [1, 2, 3].map((i) => Number(time?.[i] ?? 0)) as [number, number, number];
  return { id, start: h * 3600 + m * 60 + s };
}

/** "1:30", "1:02:03" ou "45" em segundos. Vazio = null; formato invalido = undefined. */
export function parseSeconds(input: string): number | null | undefined {
  const raw = input.trim();
  if (!raw) return null;
  if (!/^\d+(:\d{1,2}){0,2}$/.test(raw)) return undefined;
  const parts = raw.split(":").map(Number);
  if (parts.slice(1).some((part) => part > 59)) return undefined;
  return parts.reduce((total, part) => total * 60 + part, 0);
}

export function formatSeconds(value: number | null): string {
  if (value === null) return "";
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const seconds = String(value % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

/**
 * Endereco do player. Navegadores so deixam um video comecar sozinho se estiver mudo: com inicio automatico
 * e som, ele comeca mudo, e `withSound` monta o endereco usado depois do clique do visitante.
 */
export function youtubeEmbedUrl(video: PortfolioVideo, { withSound = false, allowAutoplay = true } = {}): string {
  const autoplay = withSound || (video.autoplay && allowAutoplay);
  const params = new URLSearchParams({ rel: "0", playsinline: "1", enablejsapi: "1", hl: "pt-BR" });
  if (autoplay) params.set("autoplay", "1");
  if (!withSound && (autoplay || !video.sound)) params.set("mute", "1");
  if (!video.controls) params.set("controls", "0");
  if (video.start_seconds) params.set("start", String(video.start_seconds));
  if (video.end_seconds) params.set("end", String(video.end_seconds));
  return `https://www.youtube-nocookie.com/embed/${video.youtube_id}?${params}`;
}

/** Linha devolvida por public.public_portfolio_texts(). Campo vazio = texto padrao. */
export const portfolioTextsSchema = z.object({
  hero_title: z.string(),
  hero_text: z.string(),
  about_title: z.string(),
  about_text: z.string(),
  certificate_title: z.string(),
  certificate_text: z.string(),
});
export type PortfolioTexts = z.infer<typeof portfolioTextsSchema>;
type CompanyNames = { name: string; cityState: string };

/** Mesmos limites da tabela portfolio_texts. */
export const PORTFOLIO_TEXT_LIMITS: Record<keyof PortfolioTexts, number> = {
  hero_title: 120,
  hero_text: 300,
  about_title: 80,
  about_text: 600,
  certificate_title: 80,
  certificate_text: 600,
};
const TEXT_KEYS = Object.keys(PORTFOLIO_TEXT_LIMITS) as Array<keyof PortfolioTexts>;
const mapTexts = (pick: (key: keyof PortfolioTexts) => string) => Object.fromEntries(TEXT_KEYS.map((key) => [key, pick(key)])) as PortfolioTexts;

export const EMPTY_PORTFOLIO_TEXTS: PortfolioTexts = mapTexts(() => "");

export function defaultPortfolioTexts({ name, cityState }: CompanyNames): PortfolioTexts {
  const place = cityState ? ` em ${cityState}` : "";
  return {
    hero_title: "Treinamentos para a segurança da sua equipe, em terra e no mar",
    hero_text: `Cursos de Normas Regulamentadoras e profissionalizantes para empresas dos setores onshore e offshore${place}.`,
    about_title: `Sobre a ${name}`,
    about_text: `${name} é uma escola de treinamentos${place}. Nosso trabalho é contribuir para uma atuação mais segura, eficiente e preparada, com conteúdo técnico, aplicação prática e foco em prevenção.`,
    certificate_title: "Certificado que se confere na hora",
    certificate_text:
      "Os certificados que emitimos têm QR code e código próprio. Sua empresa confere no site o nome do profissional, o curso, a carga horária, a validade e a situação do certificado.",
  };
}

export function resolvePortfolioTexts(saved: PortfolioTexts | null, company: CompanyNames): PortfolioTexts {
  const defaults = defaultPortfolioTexts(company);
  return mapTexts((key) => saved?.[key].trim() || defaults[key]);
}

/** Texto igual ao padrao e guardado vazio: assim continua acompanhando o nome e a cidade da empresa. */
export function portfolioTextsToSave(texts: PortfolioTexts, company: CompanyNames): PortfolioTexts {
  const defaults = defaultPortfolioTexts(company);
  return mapTexts((key) => (texts[key].trim() === defaults[key] ? "" : texts[key].trim()));
}
