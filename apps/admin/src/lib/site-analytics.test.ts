import { describe, expect, it } from "vitest";
import { analyticsErrorMessage, clickRate, pageLabel, percentLabel, rangeError, rangeForPreset } from "./site-analytics";

const totals = { views: 0, visitors: 0, whatsapp_clicks: 0, visitors_who_clicked: 0 };

describe("acessos ao site no painel", () => {
  it("periodo rapido inclui hoje, no fuso de Sao Paulo", () => {
    expect(rangeForPreset(7, new Date("2026-12-14T12:00:00-03:00"))).toEqual({ from: "2026-12-08", to: "2026-12-14" });
    expect(rangeForPreset(30, new Date("2026-12-15T01:00:00Z"))).toEqual({ from: "2026-11-15", to: "2026-12-14" });
  });

  it("taxa e zero sem visitantes", () => {
    expect(clickRate(totals)).toBe(0);
    expect(clickRate({ ...totals, visitors: 8, visitors_who_clicked: 2 })).toBe(0.25);
  });

  it("porcentagem em pt-BR", () => {
    expect(percentLabel(0.1234)).toBe("12,3%");
    expect(percentLabel(0)).toBe("0%");
  });

  it("valida o periodo escolhido antes de consultar", () => {
    expect(rangeError("2026-12-01", "2026-12-14")).toBeNull();
    expect(rangeError("2025-12-14", "2026-12-14")).toBeNull();
    expect(rangeError("2025-12-13", "2026-12-14")).toMatch(/366 dias/);
    expect(rangeError("2026-12-14", "2026-12-01")).toMatch(/data inicial/);
    expect(rangeError("", "2026-12-01")).toMatch(/Informe/);
  });

  it("explica os erros conhecidos", () => {
    expect(analyticsErrorMessage("PGRST202")).toMatch(/migração/);
    expect(analyticsErrorMessage("42501")).toMatch(/administradores/);
    expect(analyticsErrorMessage(undefined)).toMatch(/Não foi possível/);
  });

  it("da nome as paginas do site", () => {
    expect(pageLabel("/")).toBe("Página inicial");
    expect(pageLabel("/apresentacao")).toBe("Apresentação comercial");
    expect(pageLabel("/nova")).toBe("/nova");
  });
});
