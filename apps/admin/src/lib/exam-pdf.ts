// PDF da prova para aplicacao impressa: folha do aluno (questoes + folha de respostas) ou gabarito para correcao.
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { PDFFont, PDFImage, PDFPage } from "pdf-lib";

export interface ExamPdfOption {
  text: string;
  is_correct: boolean;
}

export interface ExamPdfQuestion {
  text: string;
  options: ExamPdfOption[];
}

export interface ExamPdfData {
  title: string;
  courseName: string;
  instructions: string;
  passingScore: number;
  timeLimitMinutes: number | null;
  companyName: string;
  /** PNG ou JPG; sem logo, o cabecalho fica so com o nome da empresa. */
  logo: { bytes: Uint8Array; type: "png" | "jpg" } | null;
  questions: ExamPdfQuestion[];
}

export type ExamPdfVariant = "student" | "answer-key";

const PAGE: [number, number] = [595.28, 841.89]; // A4 retrato
const MARGIN = 50;
const LEFT = MARGIN;
const RIGHT = PAGE[0] - MARGIN;
const WIDTH = RIGHT - LEFT;
const BOTTOM = 60;
const NAVY = rgb(0x0b / 255, 0x1f / 255, 0x4d / 255);
const ORANGE = rgb(0xf2 / 255, 0x8a / 255, 0x1e / 255);
const GRAY = rgb(0x6b / 255, 0x76 / 255, 0x89 / 255);
const LINE = rgb(0xd5 / 255, 0xdb / 255, 0xe4 / 255);
const INK = rgb(0x1c / 255, 0x24 / 255, 0x33 / 255);
const GREEN = rgb(0x1f / 255, 0x9d / 255, 0x55 / 255);
const LETTERS = "ABCDEFGHIJ";

/** As fontes padrao do PDF so cobrem WinAnsi: troca o que fica fora por equivalentes simples. */
export function toWinAnsi(text: string): string {
  return text
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/•/g, "-")
    .replace(/…/g, "...")
    .replace(/[^\t\n -~¡-ÿ]/g, "?");
}

/** Quebra o texto em linhas que cabem em maxWidth (respeita quebras de linha; palavra longa e cortada). */
export function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of toWinAnsi(text).split(/\r?\n/)) {
    if (paragraph.trim() === "") {
      lines.push("");
      continue;
    }
    let current = "";
    for (const raw of paragraph.split(/\s+/).filter(Boolean)) {
      let word = raw;
      while (font.widthOfTextAtSize(word, size) > maxWidth) {
        let cut = word.length - 1;
        while (cut > 1 && font.widthOfTextAtSize(word.slice(0, cut), size) > maxWidth) cut--;
        if (current) lines.push(current);
        lines.push(word.slice(0, cut));
        current = "";
        word = word.slice(cut);
      }
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) current = candidate;
      else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

/** Nome do arquivo: "Prova - <titulo>.pdf" ou "Gabarito - <titulo>.pdf". */
export function examPdfFileName(title: string, variant: ExamPdfVariant): string {
  const clean = title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim() || "Prova";
  return `${variant === "student" ? "Prova" : "Gabarito"} - ${clean}.pdf`;
}

export async function buildExamPdf(data: ExamPdfData, variant: ExamPdfVariant): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${variant === "student" ? "Prova" : "Gabarito"} - ${data.title}`);
  doc.setAuthor(data.companyName);
  doc.setProducer("Olimach");
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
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

  const text = (t: string, x: number, ty: number, size: number, font = regular, color = INK) => page.drawText(toWinAnsi(t), { x, y: ty, size, font, color });

  /** Cabecalho compacto das paginas seguintes. */
  const newPage = () => {
    page = doc.addPage(PAGE);
    pages.push(page);
    page.drawRectangle({ x: 0, y: PAGE[1] - 6, width: PAGE[0], height: 6, color: NAVY });
    y = PAGE[1] - 40;
    if (pages.length > 1) {
      text(toWinAnsi(wrap(data.title, bold, 9, WIDTH)[0] ?? ""), LEFT, y, 9, bold, GRAY);
      y -= 10;
      page.drawLine({ start: { x: LEFT, y }, end: { x: RIGHT, y }, thickness: 0.5, color: LINE });
      y -= 22;
    }
  };

  /** Garante espaco para `height`; senao, abre nova pagina. */
  const ensure = (height: number) => {
    if (y - height < BOTTOM) newPage();
  };

  // ------------------------------------------------------------ cabecalho
  newPage();
  if (logo) {
    const h = 42;
    const w = Math.min((logo.width / logo.height) * h, 150);
    page.drawImage(logo, { x: RIGHT - w, y: y - h + 12, width: w, height: (logo.height / logo.width) * w });
  }
  text(data.companyName, LEFT, y, 9, regular, GRAY);
  y -= 22;
  text(variant === "student" ? "AVALIAÇÃO" : "GABARITO", LEFT, y, 9, bold, ORANGE);
  y -= 18;
  for (const line of wrap(data.title, bold, 17, WIDTH - 160)) {
    text(line, LEFT, y, 17, bold, NAVY);
    y -= 21;
  }
  for (const line of wrap(data.courseName, regular, 10, WIDTH - 160)) {
    text(line, LEFT, y, 10, regular, GRAY);
    y -= 13;
  }
  y -= 8;
  page.drawRectangle({ x: LEFT, y, width: WIDTH, height: 2, color: ORANGE });
  y -= 24;

  const meta = [
    `Questões: ${data.questions.length}`,
    `Nota mínima: ${data.passingScore}%`,
    data.timeLimitMinutes ? `Tempo: ${data.timeLimitMinutes} min` : "Tempo: sem limite",
  ];

  if (variant === "student") {
    // Identificacao do aluno
    const field = (label: string, x: number, width: number) => {
      text(label, x, y, 8, bold, GRAY);
      page.drawLine({ start: { x, y: y - 16 }, end: { x: x + width, y: y - 16 }, thickness: 0.6, color: GRAY });
    };
    field("NOME DO ALUNO", LEFT, WIDTH);
    y -= 34;
    field("CPF", LEFT, 150);
    field("DATA", LEFT + 170, 110);
    field("TURMA", LEFT + 300, WIDTH - 300);
    y -= 34;
    field("ASSINATURA", LEFT, WIDTH * 0.55);
    field("NOTA", LEFT + WIDTH * 0.55 + 20, WIDTH * 0.45 - 20);
    y -= 34;
    text(meta.join("   |   "), LEFT, y, 9, regular, INK);
    y -= 20;

    const instructions = data.instructions.trim();
    const guide = `${instructions ? `${instructions}\n` : ""}Marque apenas uma alternativa por questão e transcreva as respostas para a folha de respostas ao final, preenchendo o círculo da letra escolhida.`;
    const guideLines = wrap(guide, regular, 9, WIDTH - 24);
    const boxHeight = 22 + guideLines.length * 12;
    page.drawRectangle({ x: LEFT, y: y - boxHeight + 10, width: WIDTH, height: boxHeight, color: rgb(0.96, 0.97, 0.98), borderColor: LINE, borderWidth: 0.6 });
    text("Instruções", LEFT + 12, y - 4, 9, bold, NAVY);
    let gy = y - 18;
    for (const line of guideLines) {
      if (line) text(line, LEFT + 12, gy, 9);
      gy -= 12;
    }
    y -= boxHeight + 14;

    // Questoes
    data.questions.forEach((q, qi) => {
      const label = `${qi + 1}.`;
      const labelWidth = bold.widthOfTextAtSize(label, 10.5) + 6;
      const qLines = wrap(q.text, bold, 10.5, WIDTH - labelWidth);
      const optionBlocks = q.options.map((o) => wrap(o.text, regular, 10, WIDTH - 44));
      const firstOption = optionBlocks[0]?.length ?? 1;
      // Mantem o enunciado junto com ao menos a primeira alternativa.
      ensure(qLines.length * 14 + firstOption * 13 + 10);
      text(label, LEFT, y, 10.5, bold, NAVY);
      qLines.forEach((line, i) => {
        if (line) text(line, LEFT + labelWidth, y, 10.5, bold);
        if (i < qLines.length - 1) y -= 14;
      });
      y -= 19;
      optionBlocks.forEach((lines, oi) => {
        ensure(lines.length * 13 + 4);
        page.drawCircle({ x: LEFT + 22, y: y + 3.5, size: 6, borderColor: GRAY, borderWidth: 0.8 });
        const letter = LETTERS[oi] ?? "?";
        text(letter, LEFT + 22 - bold.widthOfTextAtSize(letter, 7) / 2, y + 1, 7, bold, GRAY);
        lines.forEach((line, i) => {
          if (line) text(line, LEFT + 36, y, 10);
          if (i < lines.length - 1) y -= 13;
        });
        y -= 17;
      });
      y -= 8;
    });

    // Folha de respostas
    newPage();
    text("FOLHA DE RESPOSTAS", LEFT, y, 14, bold, NAVY);
    y -= 16;
    text(data.title, LEFT, y, 9, regular, GRAY);
    y -= 22;
    text("NOME DO ALUNO", LEFT, y, 8, bold, GRAY);
    page.drawLine({ start: { x: LEFT, y: y - 16 }, end: { x: RIGHT, y: y - 16 }, thickness: 0.6, color: GRAY });
    y -= 40;
    const maxOptions = Math.max(2, ...data.questions.map((q) => q.options.length));
    const colWidth = 26 + maxOptions * 20;
    const columns = Math.max(1, Math.floor((WIDTH + 20) / (colWidth + 20)));
    const rowHeight = 20;
    const startY = y;
    let col = 0;
    let rowY = startY;
    data.questions.forEach((q, qi) => {
      if (rowY < BOTTOM) {
        col++;
        rowY = startY;
        if (col >= columns) {
          newPage();
          col = 0;
          rowY = y;
        }
      }
      const x = LEFT + col * (colWidth + 20);
      const n = String(qi + 1).padStart(2, "0");
      page.drawText(n, { x, y: rowY, size: 9, font: bold, color: NAVY });
      q.options.forEach((_, oi) => {
        const cx = x + 30 + oi * 20;
        page.drawCircle({ x: cx, y: rowY + 3.5, size: 7, borderColor: GRAY, borderWidth: 0.8 });
        const letter = LETTERS[oi] ?? "?";
        page.drawText(letter, { x: cx - bold.widthOfTextAtSize(letter, 7) / 2, y: rowY + 1, size: 7, font: bold, color: GRAY });
      });
      rowY -= rowHeight;
    });
  } else {
    text(meta.join("   |   "), LEFT, y, 9, regular, INK);
    y -= 18;
    text("Uso exclusivo do instrutor. Não entregue ao aluno.", LEFT, y, 9, bold, ORANGE);
    y -= 26;

    // Tabela resumida: numero e letra correta
    const cell = 52;
    const perRow = Math.floor(WIDTH / cell);
    data.questions.forEach((q, qi) => {
      if (qi % perRow === 0) {
        if (qi > 0) y -= 34;
        ensure(34);
      }
      const x = LEFT + (qi % perRow) * cell;
      const correct = q.options.map((o, oi) => (o.is_correct ? (LETTERS[oi] ?? "?") : null)).filter(Boolean).join(", ") || "-";
      page.drawRectangle({ x, y: y - 12, width: cell - 6, height: 28, borderColor: LINE, borderWidth: 0.6 });
      page.drawText(String(qi + 1).padStart(2, "0"), { x: x + 5, y: y + 5, size: 7, font: regular, color: GRAY });
      page.drawText(correct, { x: x + (cell - 6) / 2 - bold.widthOfTextAtSize(correct, 12) / 2, y: y - 7, size: 12, font: bold, color: GREEN });
    });
    y -= 44;

    // Questoes com a alternativa correta destacada
    ensure(30);
    text("Questões e respostas", LEFT, y, 11, bold, NAVY);
    y -= 20;
    data.questions.forEach((q, qi) => {
      const label = `${qi + 1}.`;
      const labelWidth = bold.widthOfTextAtSize(label, 10) + 6;
      const qLines = wrap(q.text, bold, 10, WIDTH - labelWidth);
      ensure(qLines.length * 13 + 16);
      text(label, LEFT, y, 10, bold, NAVY);
      qLines.forEach((line, i) => {
        if (line) text(line, LEFT + labelWidth, y, 10, bold);
        if (i < qLines.length - 1) y -= 13;
      });
      y -= 17;
      q.options.forEach((o, oi) => {
        const lines = wrap(`${LETTERS[oi] ?? "?"}) ${o.text}${o.is_correct ? "  (correta)" : ""}`, o.is_correct ? bold : regular, 9.5, WIDTH - 20);
        ensure(lines.length * 12 + 4);
        lines.forEach((line, i) => {
          if (line) text(line, LEFT + 20, y, 9.5, o.is_correct ? bold : regular, o.is_correct ? GREEN : INK);
          if (i < lines.length - 1) y -= 12;
        });
        y -= 15;
      });
      y -= 8;
    });
  }

  // Rodape com paginacao
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: LEFT, y: 40 }, end: { x: RIGHT, y: 40 }, thickness: 0.5, color: LINE });
    const footer = toWinAnsi(`${data.companyName}  |  ${variant === "student" ? "Prova" : "Gabarito"}: ${data.title}`);
    const size = 7.5;
    let shown = footer;
    while (shown.length > 10 && regular.widthOfTextAtSize(shown, size) > WIDTH - 80) shown = `${shown.slice(0, -4)}...`;
    p.drawText(shown, { x: LEFT, y: 28, size, font: regular, color: GRAY });
    const num = `Página ${i + 1} de ${pages.length}`;
    p.drawText(toWinAnsi(num), { x: RIGHT - regular.widthOfTextAtSize(toWinAnsi(num), size), y: 28, size, font: regular, color: GRAY });
  });

  return doc.save();
}
