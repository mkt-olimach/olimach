import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { buildCertificatePdf } from "../functions/_shared/certificate-pdf";
import { isRichText, layoutRichText, parseCssColor, parseRichText, remainingBlocks, withLabel } from "../functions/_shared/rich-text";
import type { Fonts } from "../functions/_shared/rich-text";

const text = (blocks: ReturnType<typeof parseRichText>) => blocks.map((b) => b.atoms.map((a) => a.text).join(" "));

async function fonts(): Promise<Fonts> {
  const doc = await PDFDocument.create();
  return {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    italic: await doc.embedFont(StandardFonts.HelveticaOblique),
    boldItalic: await doc.embedFont(StandardFonts.HelveticaBoldOblique),
  };
}

describe("parseRichText", () => {
  it("texto simples vira um paragrafo por linha, justificado", () => {
    const blocks = parseRichText("1. Introdução\n2. Riscos");
    expect(isRichText("1. Introdução")).toBe(false);
    expect(text(blocks)).toEqual(["1. Introdução", "2. Riscos"]);
    expect(blocks.every((b) => b.align === "justify" && b.marker === null)).toBe(true);
  });

  it("le cor do texto e realce (HTML do TipTap), aninhados e com fechamento", () => {
    const html =
      '<p>A <span style="color: #D64545">vermelho <mark data-color="#fff3a3" style="background-color: #fff3a3; color: inherit">realce</mark></span> ' +
      '<mark>amarelo</mark> <span style="color: rgb(30, 99, 199)">azul</span> fim</p>';
    const [block] = parseRichText(html);
    const by = (t: string) => block!.atoms.find((a) => a.text === t)!;
    expect(by("A").color).toBeUndefined();
    expect(by("vermelho").color).toBe("#d64545");
    expect(by("vermelho").highlight).toBeUndefined();
    expect(by("realce")).toMatchObject({ color: "#d64545", highlight: "#fff3a3" });
    expect(by("amarelo").highlight).toBe("#fff3a3");
    expect(by("azul").color).toBe("#1e63c7");
    expect(by("fim").color).toBeUndefined();
    expect(by("fim").highlight).toBeUndefined();
    expect([parseCssColor("#abc"), parseCssColor("inherit"), parseCssColor("red")]).toEqual(["#aabbcc", null, null]);
  });

  it("gera o PDF com cor e realce", async () => {
    const syllabus = '<p><mark data-color="#d3f2de" style="background-color: #d3f2de; color: inherit">Módulo 1</mark> <span style="color: #1F9D55"><strong>destaque</strong></span></p>';
    const doc = await PDFDocument.load(
      await buildCertificatePdf({
        code: "A1", studentName: "Aluno", cpfMasked: "***", courseName: "Curso", workloadHours: 8, theoryHours: 4, practiceHours: 4, technicalReference: "",
        startDate: "2026-01-01", endDate: "2026-01-01", location: "Macaé", issuedAt: new Date(), expiresAt: null, syllabus, signers: [],
        companyName: "Empresa", companyCnpj: "0", validationUrl: "https://x/validar/A1",
      }),
    );
    expect(doc.getPageCount()).toBe(1);
  });

  it("le negrito, italico, sublinhado, alinhamento e entidades", () => {
    const [block] = parseRichText('<p style="text-align: center">A <strong>forte</strong> e <em><u>sub</u></em> &amp; neg<b>rito</b></p>');
    expect(block!.align).toBe("center");
    const atoms = block!.atoms;
    expect(atoms.map((a) => a.text)).toEqual(["A", "forte", "e", "sub", "&", "neg", "rito"]);
    expect(atoms[1]!.bold).toBe(true);
    expect(atoms[3]!.italic && atoms[3]!.underline).toBe(true);
    // "neg" + "rito" coladas: mesma palavra
    expect(atoms[6]!.space).toBe(false);
    expect(atoms[2]!.space).toBe(true);
  });

  it("listas com marcador e numeradas, com nivel", () => {
    const blocks = parseRichText("<ul><li><p>um</p></li><li><p>dois</p><ol><li><p>sub</p></li></ol></li></ul><ol><li><p>a</p></li><li><p>b</p></li></ol>");
    expect(blocks.map((b) => [b.marker, b.depth, b.atoms[0]?.text])).toEqual([
      ["•", 1, "um"],
      ["•", 1, "dois"],
      ["1.", 2, "sub"],
      ["1.", 1, "a"],
      ["2.", 1, "b"],
    ]);
  });

  it("ignora marcacao desconhecida mas mantem o texto", () => {
    expect(text(parseRichText('<p>ver <a href="x">link</a><script>x</script></p>'))).toEqual(["ver link x"]);
  });

  it("rotulo no primeiro bloco", () => {
    const [block] = withLabel(parseRichText("<p>NR-33</p>"), "Referência Técnica:");
    expect(block!.atoms.map((a) => [a.text, a.bold])).toEqual([
      ["Referência", true],
      ["Técnica:", true],
      ["NR-33", false],
    ]);
  });
});

describe("layoutRichText", () => {
  it("quebra em linhas que cabem e marca a ultima do paragrafo", async () => {
    const f = await fonts();
    const blocks = parseRichText(`<p>${"palavra ".repeat(60)}</p><p>fim</p>`);
    const lines = layoutRichText(blocks, f, 10, 200, 3);
    expect(lines.length).toBeGreaterThan(3);
    for (const line of lines) {
      const width = line.atoms.reduce((s, a, i) => s + f.regular.widthOfTextAtSize(a.text, 10) + (i > 0 ? f.regular.widthOfTextAtSize(" ", 10) : 0), 0);
      expect(width).toBeLessThanOrEqual(200 + 0.01);
    }
    const firstBlock = lines.filter((l) => l.block === 0);
    expect(firstBlock.map((l) => l.last)).toEqual([...Array(firstBlock.length - 1).fill(false), true]);
    expect(lines[lines.length - 1]!.gapBefore).toBe(3);
  });

  it("o restante continua do ponto exato, sem repetir o marcador", async () => {
    const f = await fonts();
    const blocks = parseRichText(`<ul><li><p>${"item longo ".repeat(40)}</p></li></ul><p>depois</p>`);
    const lines = layoutRichText(blocks, f, 10, 150, 3);
    const rest = remainingBlocks(blocks, lines, 2);
    expect(rest[0]!.marker).toBeNull();
    expect(rest[0]!.atoms.length).toBe(blocks[0]!.atoms.length - lines[2]!.atomStart);
    expect(rest[1]!.atoms[0]!.text).toBe("depois");
  });
});

describe("certificado com conteudo rico", () => {
  it("gera o PDF com HTML no conteudo e na referencia", async () => {
    const syllabus = `<p><strong>Módulo 1:</strong> introdução</p><ul><li><p>Riscos <em>físicos</em></p></li><li><p>Riscos <u>químicos</u></p></li></ul><ol><li><p>PET</p></li></ol><p style="text-align: center">${"Conteúdo extenso para continuar na segunda página. ".repeat(120)}</p>`;
    const pdf = await buildCertificatePdf({
      code: "A7K3M9XQ2P",
      studentName: "Maria",
      cpfMasked: "***.982.247-**",
      courseName: "NR-33",
      workloadHours: 16,
      theoryHours: 10,
      practiceHours: 6,
      technicalReference: "<p><strong>NR-33</strong>; NBR 16577</p>",
      startDate: "2026-11-03",
      endDate: "2026-11-04",
      location: "Macaé",
      issuedAt: new Date(Date.UTC(2026, 10, 10, 12)),
      expiresAt: null,
      syllabus,
      signers: [],
      companyName: "Empresa",
      companyCnpj: "00.000.000/0001-00",
      validationUrl: "https://exemplo.com.br/validar/A7K3M9XQ2P",
    });
    const doc = await PDFDocument.load(pdf);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
  });
});
