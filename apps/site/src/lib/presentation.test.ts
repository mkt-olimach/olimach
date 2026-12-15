import { describe, expect, it } from "vitest";
import type { SiteCourse } from "../content/courses";
import { courseFacts, groupCourses, validityLabel } from "./presentation";

const course = (over: Partial<SiteCourse>): SiteCourse => ({ slug: "x", name: "X", category: "nr", summary: null, tag: "", ...over });

describe("apresentacao comercial", () => {
  it("agrupa na ordem NR, profissionalizante e parceria, com as NRs pelo numero", () => {
    const groups = groupCourses([
      course({ slug: "tec", name: "Técnico", category: "parceria" }),
      course({ slug: "resgate", name: "Resgate em Altura", tag: "NR-35" }),
      course({ slug: "altura", name: "NR-35 Trabalho em Altura", tag: "NR-35" }),
      course({ slug: "eletrica", name: "Elétrica", tag: "NR-10" }),
      course({ slug: "socorros", name: "Primeiros Socorros", tag: "NR-07" }),
      course({ slug: "pintura", name: "Pintura", category: "profissionalizante" }),
      course({ slug: "almox", name: "Almoxarifado", category: "profissionalizante" }),
    ]);
    expect(groups.map((g) => [g.category, g.courses.map((c) => c.slug)])).toEqual([
      ["nr", ["socorros", "eletrica", "altura", "resgate"]],
      ["profissionalizante", ["almox", "pintura"]],
      ["parceria", ["tec"]],
    ]);
  });

  it("nao mostra grupo vazio", () => {
    expect(groupCourses([course({})]).map((g) => g.category)).toEqual(["nr"]);
    expect(groupCourses([])).toEqual([]);
  });

  it.each([
    [1, "1 mês"],
    [6, "6 meses"],
    [12, "1 ano"],
    [24, "2 anos"],
    [18, "18 meses"],
  ])("validade de %i meses = %s", (months, label) => {
    expect(validityLabel(months)).toBe(label);
  });

  it("lista so os dados que existem", () => {
    expect(courseFacts(course({ workloadHours: 40, modality: "presencial", validityMonths: 24 }))).toEqual(["40 h", "Presencial", "Validade de 2 anos"]);
    expect(courseFacts(course({ workloadHours: 8, modality: "online", validityMonths: null }))).toEqual(["8 h", "Online"]);
    expect(courseFacts(course({}))).toEqual([]);
  });

  it("curso em parceria nao mostra validade: o certificado nao e da escola", () => {
    expect(courseFacts(course({ category: "parceria", workloadHours: 1300, modality: "hibrido", validityMonths: 12 }))).toEqual(["1300 h", "Híbrido"]);
  });
});
