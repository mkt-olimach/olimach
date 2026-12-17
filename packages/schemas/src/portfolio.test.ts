import { describe, expect, it } from "vitest";
import { DEFAULT_PORTFOLIO, EMPTY_PORTFOLIO_TEXTS, defaultPortfolioTexts, formatSeconds, parseSeconds, parseYoutubeUrl, portfolioTextsToSave, resolvePortfolioTexts, youtubeEmbedUrl } from "./portfolio";
import type { PortfolioVideo } from "./portfolio";

const ID = "dQw4w9WgXcQ";
const video = (patch: Partial<PortfolioVideo> = {}): PortfolioVideo => ({ ...DEFAULT_PORTFOLIO, youtube_id: ID, ...patch });
const params = (url: string) => Object.fromEntries(new URL(url).searchParams);

describe("parseYoutubeUrl", () => {
  it("aceita os formatos de link do YouTube", () => {
    for (const link of [
      `https://www.youtube.com/watch?v=${ID}`,
      `https://youtube.com/watch?list=PL1&v=${ID}`,
      `https://m.youtube.com/watch?v=${ID}`,
      `https://youtu.be/${ID}?si=abc`,
      `https://www.youtube.com/shorts/${ID}`,
      `https://www.youtube.com/embed/${ID}`,
      `https://www.youtube.com/live/${ID}`,
      `https://www.youtube-nocookie.com/embed/${ID}`,
      `  youtu.be/${ID} `,
    ])
      expect(parseYoutubeUrl(link)?.id, link).toBe(ID);
  });

  it("le o tempo de inicio do link", () => {
    expect(parseYoutubeUrl(`https://youtu.be/${ID}?t=90`)?.start).toBe(90);
    expect(parseYoutubeUrl(`https://www.youtube.com/watch?v=${ID}&t=1m30s`)?.start).toBe(90);
    expect(parseYoutubeUrl(`https://youtu.be/${ID}`)?.start).toBe(0);
  });

  it("recusa outros sites e links sem video", () => {
    for (const link of ["", "abc", "https://vimeo.com/123", `https://youtube.com.evil.com/watch?v=${ID}`, "https://www.youtube.com/@canal", "https://youtu.be/curto", `javascript:alert("${ID}")`])
      expect(parseYoutubeUrl(link), link).toBeNull();
  });
});

describe("tempo", () => {
  it("le minutos:segundos, horas e segundos", () => {
    expect(parseSeconds("1:30")).toBe(90);
    expect(parseSeconds("1:02:03")).toBe(3723);
    expect(parseSeconds("45")).toBe(45);
    expect(parseSeconds("")).toBeNull();
    for (const bad of ["1:75", "abc", "-5", "1:2:3:4", "1:"]) expect(parseSeconds(bad), bad).toBeUndefined();
  });

  it("mostra em minutos:segundos", () => {
    expect(formatSeconds(90)).toBe("1:30");
    expect(formatSeconds(5)).toBe("0:05");
    expect(formatSeconds(3723)).toBe("1:02:03");
    expect(formatSeconds(null)).toBe("");
  });
});

describe("youtubeEmbedUrl", () => {
  it("usa o dominio sem cookies e so envia o que foi configurado", () => {
    const url = youtubeEmbedUrl(video({ autoplay: false, sound: true, controls: true }));
    expect(url.startsWith(`https://www.youtube-nocookie.com/embed/${ID}?`)).toBe(true);
    const p = params(url);
    expect(p).not.toHaveProperty("autoplay");
    expect(p).not.toHaveProperty("mute");
    expect(p).not.toHaveProperty("start");
    expect(p).not.toHaveProperty("end");
  });

  it("inicio, fim, sem som e sem controles", () => {
    expect(params(youtubeEmbedUrl(video({ start_seconds: 10, end_seconds: 60, sound: false, controls: false, autoplay: false })))).toMatchObject({ start: "10", end: "60", mute: "1", controls: "0" });
  });

  it("inicio automatico comeca mudo, porque o navegador bloqueia som sem clique", () => {
    expect(params(youtubeEmbedUrl(video({ autoplay: true, sound: true })))).toMatchObject({ autoplay: "1", mute: "1" });
  });

  it("depois do clique do visitante toca com som", () => {
    const p = params(youtubeEmbedUrl(video({ autoplay: true, sound: true }), { withSound: true }));
    expect(p.autoplay).toBe("1");
    expect(p).not.toHaveProperty("mute");
  });

  it("sem inicio automatico quando o visitante pede menos movimento", () => {
    expect(params(youtubeEmbedUrl(video({ autoplay: true, sound: true }), { allowAutoplay: false }))).not.toHaveProperty("autoplay");
  });
});

describe("textos da apresentacao", () => {
  const company = { name: "Olimach Consultoria", cityState: "Macaé, RJ" };
  const defaults = defaultPortfolioTexts(company);

  it("sem cadastro usa os textos padrao, com nome e cidade da empresa", () => {
    expect(resolvePortfolioTexts(null, company)).toEqual(defaults);
    expect(defaults.about_title).toBe("Sobre a Olimach Consultoria");
    expect(defaults.hero_text).toContain("em Macaé, RJ");
    expect(defaultPortfolioTexts({ name: "X", cityState: "" }).hero_text).toMatch(/offshore\.$/);
  });

  it("campo vazio volta ao padrao; o preenchido vale", () => {
    const texts = resolvePortfolioTexts({ ...EMPTY_PORTFOLIO_TEXTS, hero_title: " Novo título ", about_text: "  " }, company);
    expect(texts).toEqual({ ...defaults, hero_title: "Novo título" });
  });

  it("texto igual ao padrao e guardado vazio, para acompanhar mudancas no nome da empresa", () => {
    expect(portfolioTextsToSave({ ...defaults, certificate_title: "Outro" }, company)).toEqual({ ...EMPTY_PORTFOLIO_TEXTS, certificate_title: "Outro" });
  });
});
