// Exportacao do catalogo de treinamentos (aba Treinamentos) em PDF ou XLSX, com todos os dados do cadastro.
// O texto rico (conteudo programatico e referencia tecnica) usa o mesmo parser do certificado:
// no PDF sai formatado; na planilha vira texto simples (listas com marcador, um paragrafo por linha).
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { PDFFont, PDFImage, PDFPage } from "pdf-lib";
import { drawRichLine, layoutRichText, parseRichText } from "../../../../supabase/functions/_shared/rich-text";
import type { Fonts, Line } from "../../../../supabase/functions/_shared/rich-text";
import { buildXlsx } from "./xlsx";

export interface ExportCourse {
  slug: string;
  name: string;
  name_en: string;
  category: "nr" | "profissionalizante" | "parceria";
  nr_code: string | null;
  workload_hours: number;
  theory_hours: number;
  practice_hours: number;
  modality: "presencial" | "online" | "hibrido";
  validity_months: number | null;
  active: boolean;
  description: string;
  syllabus: string;
  syllabus_en: string;
  technical_reference: string;
  technical_reference_en: string;
}

export const CATEGORY_LABEL = { nr: "Norma Regulamentadora", profissionalizante: "Profissionalizante", parceria: "Parceria" } as const;
export const MODALITY_LABEL = { presencial: "Presencial", online: "Online", hibrido: "Híbrido" } as const;

const validity = (c: ExportCourse) => (c.validity_months ? `${c.validity_months} meses` : "Sem validade");
const status = (c: ExportCourse) => (c.active ? "Ativo" : "Inativo");

/** Texto rico (HTML do editor) ou texto simples para texto puro: um paragrafo por linha, listas com marcador. */
export function richToPlain(value: string): string {
  return parseRichText(value ?? "")
    .map((block) => {
      const text = block.atoms
        .map((a, i) => (a.br ? "\n" : `${i > 0 && a.space ? " " : ""}${a.text}`))
        .join("")
        .replace(/\n /g, "\n")
        .trim();
      const indent = block.depth > 1 ? "  ".repeat(block.depth - 1) : "";
      return block.marker ? `${indent}${block.marker} ${text}` : block.depth > 0 ? `${indent}  ${text}` : text;
    })
    .join("\n");
}

const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return { iso: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, br: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` };
};

export function courseExportFileName(extension: "pdf" | "xlsx"): string {
  return `Olimach Treinamentos - catalogo ${today().iso}.${extension}`;
}

// ---------------------------------------------------------------- XLSX

export const XLSX_HEADER = [
  "Treinamento",
  "Identificador (slug)",
  "Categoria",
  "Código da NR",
  "Modalidade",
  "Carga horária (h)",
  "Teórica (h)",
  "Prática (h)",
  "Validade (meses)",
  "Situação",
  "Descrição",
  "Conteúdo programático",
  "Referência técnica",
  "Nome em inglês",
  "Conteúdo programático em inglês",
  "Referência técnica em inglês",
];

export function courseRows(courses: ExportCourse[]): Array<Array<string | number | null>> {
  return courses.map((c) => [
    c.name,
    c.slug,
    CATEGORY_LABEL[c.category],
    c.nr_code ?? "",
    MODALITY_LABEL[c.modality],
    c.workload_hours,
    c.theory_hours,
    c.practice_hours,
    c.validity_months ?? "",
    status(c),
    c.description ?? "",
    richToPlain(c.syllabus),
    richToPlain(c.technical_reference),
    c.name_en ?? "",
    richToPlain(c.syllabus_en),
    richToPlain(c.technical_reference_en),
  ]);
}

export function buildCoursesXlsx(courses: ExportCourse[]): Uint8Array {
  return buildXlsx({
    name: "Treinamentos",
    rows: [XLSX_HEADER, ...courseRows(courses)],
    widths: [42, 30, 22, 12, 13, 12, 10, 10, 12, 10, 50, 70, 40, 42, 70, 40],
  });
}

// ---------------------------------------------------------------- PDF

const PAGE: [number, number] = [595.28, 841.89]; // A4 retrato
const MARGIN = 44;
const LEFT = MARGIN;
const RIGHT = PAGE[0] - MARGIN;
const WIDTH = RIGHT - LEFT;
const TOP = PAGE[1] - 40;
const BOTTOM = 56;
const NAVY = rgb(0x0b / 255, 0x1f / 255, 0x4d / 255);
const ORANGE = rgb(0xf2 / 255, 0x8a / 255, 0x1e / 255);
const GRAY = rgb(0x6b / 255, 0x76 / 255, 0x89 / 255);
const LINE = rgb(0xd5 / 255, 0xdb / 255, 0xe4 / 255);
const SOFT = rgb(0xf5 / 255, 0xf7 / 255, 0xfa / 255);
const INK = rgb(0x1c / 255, 0x24 / 255, 0x33 / 255);

export interface CoursesPdfData {
  companyName: string;
  logo: { bytes: Uint8Array; type: "png" | "jpg" } | null;
  courses: ExportCourse[];
}

/** Fontes padrao do PDF so cobrem WinAnsi. */
const clean = (text: string) =>
  text
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, "...")
    .replace(/[^\t\n -~¡-ÿ•]/g, "?");

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of clean(text).split(/\r?\n/)) {
    let current = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth || !current) current = candidate;
      else {
        lines.push(current);
        current = word;
      }
    }
    lines.push(current);
  }
  return lines;
}

export async function buildCoursesPdf(data: CoursesPdfData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle("Catálogo de treinamentos");
  doc.setAuthor(data.companyName);
  doc.setProducer("Olimach");
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fonts: Fonts = { regular, bold, italic: await doc.embedFont(StandardFonts.HelveticaOblique), boldItalic: await doc.embedFont(StandardFonts.HelveticaBoldOblique) };
  let logo: PDFImage | null = null;
  if (data.logo) {
    try {
      logo = data.logo.type === "png" ? await doc.embedPng(data.logo.bytes) : await doc.embedJpg(data.logo.bytes);
    } catch {
      logo = null;
    }
  }

  const pages: PDFPage[] = [];
  let page!: PDFPage;
  let y = 0;
  const text = (t: string, x: number, ty: number, size: number, font = regular, color = INK) => page.drawText(clean(t), { x, y: ty, size, font, color });

  const newPage = () => {
    page = doc.addPage(PAGE);
    pages.push(page);
    page.drawRectangle({ x: 0, y: PAGE[1] - 6, width: PAGE[0], height: 6, color: NAVY });
    y = TOP;
    if (pages.length > 1) {
      text("Catálogo de treinamentos", LEFT, y, 9, bold, GRAY);
      y -= 9;
      page.drawLine({ start: { x: LEFT, y }, end: { x: RIGHT, y }, thickness: 0.5, color: LINE });
      y -= 20;
    }
  };
  const ensure = (height: number) => {
    if (y - height < BOTTOM) newPage();
  };

  // Capa: logo, titulo e resumo
  newPage();
  if (logo) {
    const h = 44;
    const w = Math.min((logo.width / logo.height) * h, 170);
    page.drawImage(logo, { x: RIGHT - w, y: y - h + 10, width: w, height: (logo.height / logo.width) * w });
  }
  text("Catálogo de treinamentos", LEFT, y - 8, 20, bold, NAVY);
  text(data.companyName, LEFT, y - 26, 9.5, regular, GRAY);
  text(`Gerado em ${today().br}  |  ${data.courses.length} treinamento(s)`, LEFT, y - 40, 8.5, regular, GRAY);
  y -= 56;
  page.drawLine({ start: { x: LEFT, y }, end: { x: RIGHT, y }, thickness: 1.2, color: ORANGE });
  y -= 22;

  /** Linhas ja diagramadas (texto rico), com quebra de pagina entre linhas. */
  const drawRich = (lines: Line[], size: number, lineHeight: number) => {
    let first = true;
    for (const line of lines) {
      ensure(lineHeight + line.gapBefore);
      if (!first) y -= line.gapBefore;
      first = false;
      drawRichLine(page, line, LEFT, y - size, WIDTH, fonts, size, INK);
      y -= lineHeight;
    }
  };

  const section = (label: string, value: string, rich: boolean) => {
    if (!value.trim()) return;
    const size = 8.5;
    const lineHeight = 11.5;
    const lines = rich ? layoutRichText(parseRichText(value), fonts, size, WIDTH, 2.5) : [];
    const plain = rich ? [] : wrap(value, regular, size, WIDTH);
    ensure(14 + lineHeight * 2);
    y -= 4;
    text(label.toUpperCase(), LEFT, y - 7, 7, bold, ORANGE);
    y -= 14;
    if (rich) drawRich(lines, size, lineHeight);
    else
      for (const l of plain) {
        ensure(lineHeight);
        text(l, LEFT, y - size, size, regular, INK);
        y -= lineHeight;
      }
    y -= 4;
  };

  data.courses.forEach((c, i) => {
    const titleLines = wrap(c.name, bold, 12.5, WIDTH - 70).slice(0, 3);
    const enLines = c.name_en.trim() ? wrap(c.name_en, fonts.italic, 9, WIDTH).slice(0, 2) : [];
    const headHeight = 10 + titleLines.length * 15 + enLines.length * 11 + 12 + 44;
    // Titulo, ficha e o inicio do texto ficam juntos (nao separa o titulo do curso no fim da pagina).
    ensure(headHeight + 40);
    if (i > 0) {
      page.drawLine({ start: { x: LEFT, y: y + 8 }, end: { x: RIGHT, y: y + 8 }, thickness: 0.6, color: LINE });
      y -= 6;
    }

    for (const l of titleLines) {
      text(l, LEFT, y - 12, 12.5, bold, NAVY);
      y -= 15;
    }
    const badge = c.active ? "ATIVO" : "INATIVO";
    const bw = bold.widthOfTextAtSize(badge, 7) + 12;
    page.drawRectangle({ x: RIGHT - bw, y: y + 15 - 13, width: bw, height: 13, color: c.active ? rgb(0.88, 0.96, 0.91) : SOFT, borderColor: LINE, borderWidth: c.active ? 0 : 0.5 });
    text(badge, RIGHT - bw + 6, y + 15 - 9.5, 7, bold, c.active ? rgb(0x1f / 255, 0x9d / 255, 0x55 / 255) : GRAY);
    for (const l of enLines) {
      page.drawText(clean(l), { x: LEFT, y: y - 9, size: 9, font: fonts.italic, color: GRAY });
      y -= 11;
    }
    y -= 6;

    // Ficha em duas linhas de quatro colunas
    // Situacao ja aparece no selo ao lado do titulo.
    const cells: Array<[string, string]> = [
      ["Identificador (slug)", c.slug],
      ["Categoria", CATEGORY_LABEL[c.category]],
      ["Código da NR", c.nr_code ?? "-"],
      ["Modalidade", MODALITY_LABEL[c.modality]],
      ["Carga horária", `${c.workload_hours} h`],
      ["Teórica / Prática", `${c.theory_hours} h / ${c.practice_hours} h`],
      ["Validade", validity(c)],
      ["Situação", status(c)],
    ];
    const fractions = [0.4, 0.26, 0.17, 0.17];
    const colX = fractions.map((_, k) => LEFT + 8 + fractions.slice(0, k).reduce((sum, f) => sum + f * WIDTH, 0));
    page.drawRectangle({ x: LEFT, y: y - 44, width: WIDTH, height: 44, color: SOFT });
    cells.forEach(([label, value], k) => {
      const colW = fractions[k % 4]! * WIDTH;
      const cx = colX[k % 4]!;
      const cy = y - 12 - Math.floor(k / 4) * 21;
      text(label.toUpperCase(), cx, cy, 6.2, bold, GRAY);
      let v = clean(value);
      while (v.length > 3 && regular.widthOfTextAtSize(v, 8.5) > colW - 14) v = `${v.slice(0, -4)}...`;
      text(v, cx, cy - 9.5, 8.5, regular, INK);
    });
    y -= 56;

    section("Descrição", c.description ?? "", false);
    section("Conteúdo programático", c.syllabus ?? "", true);
    section("Referência técnica", c.technical_reference ?? "", true);
    section("Conteúdo programático (inglês)", c.syllabus_en ?? "", true);
    section("Referência técnica (inglês)", c.technical_reference_en ?? "", true);
    y -= 14;
  });

  if (data.courses.length === 0) text("Nenhum treinamento cadastrado.", LEFT, y - 10, 10, regular, GRAY);

  pages.forEach((p, i) => {
    const label = `${data.companyName}  |  página ${i + 1} de ${pages.length}`;
    p.drawText(clean(label), { x: RIGHT - regular.widthOfTextAtSize(clean(label), 7.5), y: 30, size: 7.5, font: regular, color: GRAY });
  });
  return doc.save();
}
