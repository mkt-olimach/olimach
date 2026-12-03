import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { XLSX_HEADER, buildCoursesPdf, buildCoursesXlsx, courseRows, richToPlain } from "./course-export";
import type { ExportCourse } from "./course-export";
import { columnName, crc32, xmlEscape } from "./xlsx";

const course = (over: Partial<ExportCourse> = {}): ExportCourse => ({
  slug: "nr-35-trabalho-em-altura",
  name: "NR-35 Trabalho em Altura",
  name_en: "NR-35 Work at Height",
  category: "nr",
  nr_code: "NR-35",
  workload_hours: 8,
  theory_hours: 4,
  practice_hours: 4,
  modality: "presencial",
  validity_months: 24,
  active: true,
  description: "Treinamento & reciclagem <obrigatório>.",
  syllabus: "<p><strong>Módulo 1</strong></p><ul><li><p>Normas</p></li><li><p>EPI</p></li></ul>",
  syllabus_en: "",
  technical_reference: "NR-35",
  technical_reference_en: "",
  ...over,
});

describe("xlsx", () => {
  it("nomes de coluna, escape e crc32", () => {
    expect([0, 25, 26, 27, 701, 702].map(columnName)).toEqual(["A", "Z", "AA", "AB", "ZZ", "AAA"]);
    expect(xmlEscape('a & <b> "c"\u0001')).toBe("a &amp; &lt;b&gt; &quot;c&quot;");
    expect(crc32(new TextEncoder().encode("123456789")).toString(16)).toBe("cbf43926");
  });

  it("gera um ZIP valido com as partes do XLSX", () => {
    const bytes = buildCoursesXlsx([course(), course({ slug: "b", name: "Outro", active: false })]);
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    const text = new TextDecoder().decode(bytes);
    for (const part of ["[Content_Types].xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml", "xl/styles.xml"]) expect(text).toContain(part);
    expect(text).toContain("Treinamento &amp; reciclagem &lt;obrigatório&gt;.");
    expect(text).toContain('<autoFilter ref="A1:P3"/>');
  });
});

describe("course-export", () => {
  it("texto rico vira texto simples com marcadores", () => {
    expect(richToPlain("<p><strong>Módulo 1</strong></p><ul><li><p>Normas</p></li><li><p>EPI</p></li></ul>")).toBe("Módulo 1\n• Normas\n• EPI");
    expect(richToPlain("linha 1\nlinha 2")).toBe("linha 1\nlinha 2");
    expect(richToPlain("")).toBe("");
  });

  it("uma linha por curso com todas as colunas", () => {
    const rows = courseRows([course()]);
    expect(rows[0]).toHaveLength(XLSX_HEADER.length);
    expect(rows[0]!.slice(0, 10)).toEqual(["NR-35 Trabalho em Altura", "nr-35-trabalho-em-altura", "Norma Regulamentadora", "NR-35", "Presencial", 8, 4, 4, 24, "Ativo"]);
  });

  it("PDF com varias paginas quando o catalogo e grande", async () => {
    const long = Array.from({ length: 40 }, (_, i) => `<p>Tópico ${i + 1} do conteúdo programático com texto suficiente para quebrar a linha no PDF.</p>`).join("");
    const many = Array.from({ length: 8 }, (_, i) => course({ slug: `c${i}`, name: `Curso ${i}`, syllabus: long, syllabus_en: i % 2 ? long : "" }));
    const bytes = await buildCoursesPdf({ companyName: "Empresa", logo: null, courses: many });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(3);
    const empty = await PDFDocument.load(await buildCoursesPdf({ companyName: "Empresa", logo: null, courses: [] }));
    expect(empty.getPageCount()).toBe(1);
  });
});
