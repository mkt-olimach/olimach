import { describe, expect, it } from "vitest";
import { classifyChannel, isBot, normalizeOrigem, parseTrackBody, readGeo, sanitizePath, saoPauloDay, visitorHash } from "./analytics-core";

describe("regras da coleta de acessos", () => {
  it("sanitizePath esconde codigos e tokens e descarta query e hash", () => {
    expect(sanitizePath("/")).toBe("/");
    expect(sanitizePath("/validar")).toBe("/validar");
    expect(sanitizePath("/validar/")).toBe("/validar");
    expect(sanitizePath("/apresentacao?origem=qr")).toBe("/apresentacao");
    expect(sanitizePath("/privacidade?x=1#y")).toBe("/privacidade");
    expect(sanitizePath("/validar/AB12CD34EF?x=1#y")).toBe("/validar/codigo");
    expect(sanitizePath("/prova/tok123")).toBe("/prova/token");
  });

  it("sanitizePath nao guarda endereco desconhecido (poderia ter dado pessoal)", () => {
    expect(sanitizePath("/maria@exemplo.com")).toBe("/outra");
    expect(sanitizePath("/VALIDAR/AB12CD34EF")).toBe("/validar/codigo");
  });

  it("parseTrackBody aceita so o formato esperado", () => {
    expect(parseTrackBody({ event: "whatsapp_click", path: "/", course: "nr-35", referrer: "google.com", origem: "qr", extra: 1 })).toEqual({
      event: "whatsapp_click",
      path: "/",
      course: "nr-35",
      referrer: "google.com",
      origem: "qr",
    });
    expect(parseTrackBody({ event: "page_view", path: "/" })).toEqual({ event: "page_view", path: "/", course: null, referrer: null, origem: null });
    for (const raw of [
      "lixo",
      null,
      [],
      { event: "hack", path: "/" },
      { event: "page_view", path: "validar" },
      { event: "page_view", path: `/${"x".repeat(300)}` },
      { event: "page_view", path: "/", course: "NR 10; drop" },
      { event: "page_view", path: "/", referrer: "x".repeat(101) },
      { event: "page_view", path: "/", origem: 5 },
    ]) {
      expect(parseTrackBody(raw), JSON.stringify(raw)).toBeNull();
    }
  });

  it("isBot reconhece robos e previas de link, nao navegadores", () => {
    expect(isBot("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/130 Safari/537.36")).toBe(false);
    expect(isBot("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true);
    expect(isBot("WhatsApp/2.23.20")).toBe(true);
    expect(isBot("")).toBe(true);
    expect(isBot(null)).toBe(true);
  });

  it("normalizeOrigem limpa o valor da campanha", () => {
    expect(normalizeOrigem(" QR Cartão! ")).toBe("qrcarto");
    expect(normalizeOrigem("a".repeat(60))).toHaveLength(40);
    expect(normalizeOrigem("!!")).toBeNull();
    expect(normalizeOrigem(null)).toBeNull();
  });

  it.each([
    [null, "www.google.com.br", "Google"],
    [null, "bing.com", "Bing"],
    [null, "l.instagram.com", "Instagram"],
    [null, "m.facebook.com", "Facebook"],
    [null, "wa.me", "WhatsApp"],
    [null, "lnkd.in", "LinkedIn"],
    [null, "olimach.com.br", "Direto"],
    [null, "www.olimach.com.br", "Direto"],
    [null, null, "Direto"],
    [null, "exemplo.com", "Outros"],
    [null, "naogoogle.com", "Outros"],
    [null, "notfb.com", "Outros"],
    ["qr", "www.google.com", "Campanha"],
    ["instagram", null, "Instagram"],
  ])("classifyChannel(%s, %s) = %s", (origem, referrer, channel) => {
    expect(classifyChannel(origem, referrer, "olimach.com.br")).toBe(channel);
  });

  it("readGeo decodifica a cidade e tolera ausencia ou valor invalido", () => {
    const h = { "x-vercel-ip-city": "S%C3%A3o%20Paulo", "x-vercel-ip-country-region": "SP", "x-vercel-ip-country": "BR" };
    expect(readGeo(new Headers(h))).toEqual({ country: "BR", region: "SP", city: "São Paulo" });
    expect(readGeo(new Headers({ ...h, "x-vercel-ip-city": "%E0%A4%A" })).city).toBeNull();
    expect(readGeo(new Headers())).toEqual({ country: null, region: null, city: null });
  });

  it("visitorHash e estavel no dia, muda no dia seguinte e nao contem o IP", async () => {
    const a = await visitorHash("200.1.2.3", "UA", "2026-12-14", "s");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await visitorHash("200.1.2.3", "UA", "2026-12-14", "s")).toBe(a);
    expect(await visitorHash("200.1.2.3", "UA", "2026-12-15", "s")).not.toBe(a);
  });

  it("saoPauloDay usa o dia de Sao Paulo", () => {
    expect(saoPauloDay(new Date("2026-12-15T02:30:00Z"))).toBe("2026-12-14");
  });
});
