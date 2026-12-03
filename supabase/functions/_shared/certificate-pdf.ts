// Gerador do PDF do certificado (A4 retrato: conteudo na primeira pagina, continuacao do conteudo programatico na segunda).
// Certificado bilingue: os textos fixos saem em portugues e ingles ("CERTIFICADO / CERTIFICATE"); os textos do cadastro
// (nome do curso, conteudo programatico, referencia tecnica, qualificacao) saem em ingles quando preenchidos. Sem dependencias de runtime alem de
// pdf-lib e qrcode (mapeadas em supabase/functions/deno.json para Deno e em package.json para os testes).
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { PDFFont, PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import { LOGO_PNG_BASE64 } from "./logo.ts";
import { drawRichLine, layoutRichText, parseRichText, remainingBlocks, withLabel } from "./rich-text.ts";
import type { Fonts, Line } from "./rich-text.ts";
import { LOGO_GRAY_PNG_BASE64 } from "./logo-gray.ts";

export interface Signer {
  name: string;
  qualification: string;
  /** Qualificacao em ingles (opcional; linha extra em italico). */
  qualificationEn?: string;
  registry: string;
  signature?: { bytes: Uint8Array; type: "png" | "jpg" } | null;
  /** Ajuste da assinatura (pt) em relacao a posicao padrao: x e y (y positivo sobe) e multiplicador de tamanho. */
  adjust?: { x: number; y: number; scale: number } | null;
}

export interface CertificateData {
  code: string;
  studentName: string;
  /** CPF ja mascarado (***.456.789-**). Nunca o CPF completo. */
  cpfMasked: string;
  courseName: string;
  /** Nome do curso em ingles (opcional). */
  courseNameEn?: string;
  workloadHours: number;
  theoryHours: number;
  practiceHours: number;
  /** Normas e padroes de referencia (pode ser vazio). */
  technicalReference: string;
  technicalReferenceEn?: string;
  /** yyyy-mm-dd */
  startDate: string;
  endDate: string;
  location: string;
  issuedAt: Date;
  expiresAt: Date | null;
  syllabus: string;
  /** Conteudo programatico em ingles (opcional): sai em pagina propria, depois do conteudo em portugues. */
  syllabusEn?: string;
  /** Engenheiro tecnico, diretoria e tecnico em seguranca (assinaturas padrao). Mais o campo em branco do aluno. */
  signers: Array<{ role: string; roleEn?: string; signer: Signer }>;
  companyName: string;
  companyCnpj: string;
  /** Logo e logo em cinza (marca d'agua) do White Label. Sem elas, usa a logo padrao. */
  companyLogo?: { bytes: Uint8Array; type: "png" | "jpg" } | null;
  companyLogoGray?: { bytes: Uint8Array; type: "png" | "jpg" } | null;
  /** Endereco, telefone, e-mail e site para o rodape (uma linha; pode ser vazio). */
  companyContact?: string;
  validationUrl: string;
}

const PAGE: [number, number] = [595.28, 841.89]; // A4 retrato
const NAVY = rgb(0x0b / 255, 0x1f / 255, 0x4d / 255);
const ORANGE = rgb(0xf2 / 255, 0x8a / 255, 0x1e / 255);
const GRAY = rgb(0x6b / 255, 0x76 / 255, 0x89 / 255);
const INK = rgb(0x1c / 255, 0x24 / 255, 0x33 / 255);
const MARGIN = 36;

/** Rotulo bilingue: "Periodo / Period". */
export const bi = (pt: string, en: string) => `${pt} / ${en}`;

/** Soma meses em UTC com o dia limitado ao fim do mes (igual ao make_interval do Postgres). */
export function addMonths(date: Date, months: number): Date {
  const result = new Date(date.getTime());
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

const pad = (n: number) => String(n).padStart(2, "0");
export const formatDate = (d: Date) => `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
export const formatDay = (iso: string) => {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
};

/** As fontes padrao do PDF so cobrem WinAnsi: troca o que fica fora por equivalentes simples. */
export function toWinAnsi(text: string): string {
  return text
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/•/g, "-")
    .replace(/[^\t\n\u0020-\u007e\u00a1-\u00ff]/g, "?");
}

/** Quebra o texto em linhas que cabem em maxWidth (respeita quebras de linha existentes). */
export function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of toWinAnsi(text).split(/\r?\n/)) {
    if (paragraph.trim() === "") {
      lines.push("");
      continue;
    }
    let current = "";
    for (const word of paragraph.split(/\s+/)) {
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

function drawCentered(page: PDFPage, text: string, y: number, font: PDFFont, size: number, color = INK, spacing = 0) {
  const clean = toWinAnsi(text);
  const width = font.widthOfTextAtSize(clean, size) + spacing * Math.max(0, clean.length - 1);
  page.drawText(clean, { x: (PAGE[0] - width) / 2, y, size, font, color, ...(spacing ? { characterSpacing: spacing } : {}) });
}

/** Reduz o corpo da fonte ate o texto caber em maxWidth (minimo minSize). */
function fitSize(text: string, font: PDFFont, size: number, maxWidth: number, minSize = 12): number {
  let current = size;
  while (current > minSize && font.widthOfTextAtSize(toWinAnsi(text), current) > maxWidth) current -= 0.5;
  return current;
}

function drawFrame(page: PDFPage) {
  page.drawRectangle({ x: 18, y: 18, width: PAGE[0] - 36, height: PAGE[1] - 36, borderColor: NAVY, borderWidth: 1.2 });
  page.drawRectangle({ x: 18, y: PAGE[1] - 26, width: 120, height: 8, color: ORANGE });
  page.drawRectangle({ x: PAGE[0] - 138, y: 18, width: 120, height: 8, color: ORANGE });
}

function drawQr(page: PDFPage, text: string, x: number, y: number, size: number) {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const count = qr.modules.size;
  const cell = size / count;
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (qr.modules.get(row, col)) {
        page.drawRectangle({ x: x + col * cell, y: y + size - (row + 1) * cell, width: cell + 0.15, height: cell + 0.15, color: NAVY });
      }
    }
  }
}

/** Campo de assinatura (igual a pre-visualizacao do painel): imagem sobre a linha; nome, qualificacao, registro e funcao abaixo. */
async function drawSigner(doc: PDFDocument, page: PDFPage, signer: Signer | null, centerX: number, lineY: number, bold: PDFFont, regular: PDFFont, italic: PDFFont, role: string) {
  const width = 215;
  const draw = (text: string, y: number, font: PDFFont, size: number, color = INK) => {
    const clean = toWinAnsi(text);
    page.drawText(clean, { x: centerX - font.widthOfTextAtSize(clean, size) / 2, y, size, font, color });
  };
  page.drawLine({ start: { x: centerX - width / 2, y: lineY }, end: { x: centerX + width / 2, y: lineY }, thickness: 0.7, color: GRAY });
  let ty = lineY - 13;
  if (signer) {
    draw(signer.name, ty, bold, fitSize(signer.name, bold, 9.5, width + 30, 7.5));
    ty -= 11;
    const lines: Array<[string, PDFFont, number]> = [
      [signer.qualification, regular, 8],
      [signer.qualificationEn ?? "", italic, 7.5],
      [signer.registry, regular, 8],
    ];
    for (const [line, font, size] of lines) {
      if (!line.trim()) continue;
      draw(line, ty, font, fitSize(line, font, size, width + 30, 6.5), GRAY);
      ty -= size < 8 ? 9.5 : 10;
    }
  }
  const roleText = role.toUpperCase();
  draw(roleText, ty - 1, bold, fitSize(roleText, bold, 7, width + 30, 5.5), NAVY);
  // Assinatura por ultimo: fica em primeiro plano e pode cobrir a linha e os textos.
  if (signer?.signature) {
    const image = signer.signature.type === "png" ? await doc.embedPng(signer.signature.bytes) : await doc.embedJpg(signer.signature.bytes);
    const adjust = signer.adjust ?? { x: 0, y: 0, scale: 1 };
    const scale = Math.min(190 / image.width, 46 / image.height) * adjust.scale;
    const w = image.width * scale;
    const h = image.height * scale;
    page.drawImage(image, { x: centerX + adjust.x - w / 2, y: lineY + 4 + adjust.y, width: w, height: h });
  }
}

export async function buildCertificatePdf(data: CertificateData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Certificado ${data.code}`);
  doc.setAuthor(data.companyName);
  doc.setSubject(`Certificado de conclusão: ${data.courseName}`);
  doc.setProducer("Olimach");
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const fonts: Fonts = {
    regular,
    bold,
    italic: await doc.embedFont(StandardFonts.HelveticaOblique),
    boldItalic: await doc.embedFont(StandardFonts.HelveticaBoldOblique),
  };
  const embedImage = async (image: { bytes: Uint8Array; type: "png" | "jpg" } | null | undefined) => {
    if (!image) return null;
    try {
      return image.type === "png" ? await doc.embedPng(image.bytes) : await doc.embedJpg(image.bytes);
    } catch {
      return null; // imagem invalida: cai na logo padrao
    }
  };
  const customLogo = await embedImage(data.companyLogo);
  const logo = customLogo ?? (await doc.embedPng(Uint8Array.from(atob(LOGO_PNG_BASE64), (c) => c.charCodeAt(0))));

  const watermark =
    (await embedImage(data.companyLogoGray)) ?? customLogo ?? (await doc.embedPng(Uint8Array.from(atob(LOGO_GRAY_PNG_BASE64), (c) => c.charCodeAt(0))));
  const drawWatermark = (page: PDFPage) => {
    const width = 470;
    const height = (watermark.height / watermark.width) * width;
    page.drawImage(watermark, { x: (PAGE[0] - width) / 2, y: (PAGE[1] - height) / 2, width, height, opacity: 0.07 });
  };

  // ---------------------------------------------------------------- frente
  const front = doc.addPage(PAGE);
  drawWatermark(front);
  drawFrame(front);
  const left = MARGIN + 24;
  const right = PAGE[0] - MARGIN - 24;
  const textWidth = right - left;

  // Topo: codigo e QR a esquerda, titulo ao centro, logo a direita
  const qrSize = 58;
  const qrX = left - 14;
  const qrY = PAGE[1] - 52 - qrSize;
  front.drawText(toWinAnsi(`${bi("Certificado", "Certificate")}: ${data.code}`), { x: qrX, y: PAGE[1] - 44, size: 7.5, font: bold, color: NAVY });
  drawQr(front, data.validationUrl, qrX, qrY, qrSize);
  const logoHeight = 54;
  const logoWidth = (logo.width / logo.height) * logoHeight;
  front.drawImage(logo, { x: right + 14 - logoWidth, y: PAGE[1] - 40 - logoHeight, width: logoWidth, height: logoHeight });
  drawCentered(front, "CERTIFICADO", PAGE[1] - 88, bold, 24, GRAY, 1.5);
  drawCentered(front, "CERTIFICATE", PAGE[1] - 102, bold, 10, GRAY, 3);
  drawCentered(front, data.companyName, PAGE[1] - 116, regular, 8.5, GRAY);

  drawCentered(front, bi("Certificamos que", "This is to certify that"), PAGE[1] - 146, regular, 10, GRAY);
  drawCentered(front, data.studentName, PAGE[1] - 166, bold, fitSize(data.studentName, bold, 18, textWidth, 11), INK);
  drawCentered(front, `CPF ${data.cpfMasked}`, PAGE[1] - 179, regular, 8, GRAY);
  drawCentered(front, bi("concluiu com aproveitamento o treinamento", "has successfully completed the training"), PAGE[1] - 196, regular, 10, GRAY);

  const courseNameEn = (data.courseNameEn ?? "").trim();
  const courseLines = wrapText(`${data.courseName} - ${data.workloadHours}h`, bold, 14, textWidth).slice(0, 3);
  let y = PAGE[1] - 218;
  for (const line of courseLines) {
    drawCentered(front, line, y, bold, fitSize(line, bold, 14, textWidth, 10), NAVY);
    y -= 17;
  }
  if (courseNameEn) {
    for (const line of wrapText(courseNameEn, fonts.italic, 10.5, textWidth).slice(0, 2)) {
      drawCentered(front, line, y + 2, fonts.italic, fitSize(line, fonts.italic, 10.5, textWidth, 8), NAVY);
      y -= 13;
    }
  }
  y -= 10;

  // Conteudo programatico (texto rico do cadastro); o que nao couber continua na segunda pagina.
  const bodySize = 8.5;
  const lineHeight = 11;
  const blocks = parseRichText(data.syllabus.trim() || "Conteúdo programático não informado.");
  const lines = layoutRichText(blocks, fonts, bodySize, textWidth, 2.5);
  const refSize = 8;
  const refLineHeight = 10;
  const refPt = data.technicalReference.trim();
  const refEn = (data.technicalReferenceEn ?? "").trim();
  const refBlocks = [
    ...(refPt ? withLabel(parseRichText(refPt), refEn ? "Referência Técnica:" : `${bi("Referência Técnica", "Technical Reference")}:`) : []),
    ...(refEn ? withLabel(parseRichText(refEn), "Technical Reference:") : []),
  ];
  const refLines = layoutRichText(refBlocks, fonts, refSize, textWidth, 2);
  const refHeight = refLines.reduce((sum, l) => sum + l.gapBefore + refLineHeight, 0);
  // bloco de carga horaria, referencia tecnica e datas (altura) + margem acima da grade de assinaturas
  const infoHeight = 14 + (refLines.length ? refHeight + 8 : 0) + 26 + 14 + 10;
  const frontFloor = 320 + infoHeight;
  const syllabusEn = (data.syllabusEn ?? "").trim();
  front.drawText(toWinAnsi(`${bi("CONTEÚDO", "SYLLABUS")}:`), { x: left, y, size: 9, font: bold, color: INK });
  y -= 14;
  let index = 0;
  while (index < lines.length && y - lines[index]!.gapBefore > frontFloor) {
    const line = lines[index]!;
    y -= line.gapBefore;
    drawRichLine(front, line, left, y, textWidth, fonts, bodySize, INK);
    y -= lineHeight;
    index++;
  }
  const overflow = index < lines.length;
  const note = overflow
    ? bi("Continua na página seguinte.", "Continued on the next page.")
    : syllabusEn
      ? bi("Conteúdo em inglês na página seguinte.", "English syllabus on the next page.")
      : "";
  if (note) {
    front.drawText(toWinAnsi(note), { x: left, y: Math.max(y, frontFloor - 4), size: 7.5, font: regular, color: GRAY });
    if (overflow) y = frontFloor - 16;
    else y -= 12;
  }

  // Carga horaria e datas, logo abaixo do conteudo
  y -= 10;
  const hours = (n: number) => (n > 0 ? `${String(n).padStart(2, "0")}h` : "N/A");
  front.drawText(toWinAnsi(`${bi("Teoria", "Theory")}: ${hours(data.theoryHours)}`), { x: left, y, size: 9, font: regular, color: INK });
  front.drawText(toWinAnsi(`${bi("Prática", "Practical")}: ${hours(data.practiceHours)}`), { x: left + 150, y, size: 9, font: regular, color: INK });
  const workload = toWinAnsi(`${bi("Carga Horária", "Workload")}: ${hours(data.workloadHours)}`);
  front.drawText(workload, { x: right - regular.widthOfTextAtSize(workload, 9), y, size: 9, font: regular, color: INK });
  y -= 14;
  if (refLines.length) {
    y -= 4;
    for (const line of refLines) {
      y -= line.gapBefore;
      drawRichLine(front, line, left, y, textWidth, fonts, refSize, INK);
      y -= refLineHeight;
    }
    y -= 4;
  }
  y -= 12;
  const dots = (d: Date) => formatDate(d).replace(/\//g, ".");
  const dotsDay = (iso: string) => formatDay(iso).replace(/\//g, ".");
  const period = data.startDate === data.endDate ? dotsDay(data.startDate) : `${dotsDay(data.startDate)} a/to ${dotsDay(data.endDate)}`;
  front.drawText(toWinAnsi(`${bi("Período", "Period")}: ${period}`), { x: left, y, size: 9, font: bold, color: INK });
  const emitted = toWinAnsi(`${bi("Emitido", "Issued")}: ${dots(data.issuedAt)}`);
  front.drawText(emitted, { x: right - bold.widthOfTextAtSize(emitted, 9), y, size: 9, font: bold, color: INK });
  y -= 14;
  front.drawText(toWinAnsi(data.expiresAt ? `${bi("Válido até", "Valid until")}: ${dots(data.expiresAt)}` : bi("Sem prazo de validade definido", "No expiry date")), { x: left, y, size: 9, font: bold, color: INK });
  const place = toWinAnsi(`${bi("Local", "Venue")}: ${data.location}`);
  const placeSize = fitSize(place, regular, 8.5, textWidth / 2 - 10, 6.5);
  front.drawText(place, { x: right - regular.widthOfTextAtSize(place, placeSize), y, size: placeSize, font: regular, color: GRAY });

  // Assinaturas em grade 2x2 (ordem do modelo): diretoria, engenheiro tecnico, tecnico em seguranca e aluno
  const leftX = PAGE[0] / 4 + 6;
  const rightX = (PAGE[0] * 3) / 4 - 6;
  const rowTop = 252;
  const rowBottom = 132;
  const byOrder = [data.signers[1], data.signers[0], data.signers[2]];
  const spots: Array<[number, number]> = [
    [leftX, rowTop],
    [rightX, rowTop],
    [leftX, rowBottom],
  ];
  for (let i = 0; i < byOrder.length; i++) {
    const item = byOrder[i];
    const spot = spots[i];
    if (item && spot) await drawSigner(doc, front, item.signer, spot[0], spot[1], bold, regular, fonts.italic, item.roleEn ? bi(item.role, item.roleEn) : item.role);
  }
  const student: Signer = { name: data.studentName, qualification: `CPF ${data.cpfMasked}`, registry: "", signature: null };
  await drawSigner(doc, front, student, rightX, rowBottom, bold, regular, fonts.italic, bi("Assinatura do aluno", "Student signature"));

  front.drawLine({ start: { x: left - 14, y: 64 }, end: { x: right + 14, y: 64 }, thickness: 0.6, color: GRAY });
  drawCentered(front, toWinAnsi(`${data.companyName}  |  CNPJ ${data.companyCnpj}`), 52, regular, 8, GRAY);
  const contact = (data.companyContact ?? "").trim();
  if (contact) {
    const size = fitSize(contact, regular, 7.5, PAGE[0] - 2 * (MARGIN + 6), 6);
    drawCentered(front, contact, 42, regular, size, GRAY);
  }
  drawCentered(front, toWinAnsi(`${bi("Valide em", "Verify at")} ${data.validationUrl}`), 32, regular, 7, GRAY);

  // ------------------------------------------------- paginas seguintes
  // 1) restante do conteudo em portugues (so se nao coube na frente); 2) conteudo em ingles (se cadastrado).
  // As secoes correm uma depois da outra: o conteudo em ingles comeca na mesma pagina em que o portugues termina,
  // se ainda houver espaco. O texto e requebrado no corpo e na largura da continuacao.
  const nextSize = 10;
  const nextLineHeight = 14;
  const pageTop = PAGE[1] - 64;
  const pageBottom = 70;
  /** Altura do cabecalho de secao (titulo, subtitulo, curso, linha) ate a primeira linha de texto. */
  const headerHeight = 62;
  let pageNumber = 1;
  let page: PDFPage | null = null;
  let ty = 0;
  const addPage = () => {
    page = doc.addPage(PAGE);
    pageNumber++;
    drawWatermark(page);
    drawFrame(page);
    page.drawText(toWinAnsi(`${bi("Certificado", "Certificate")} ${data.code}  |  ${bi("página", "page")} ${pageNumber}`), { x: left, y: 34, size: 8, font: regular, color: GRAY });
    ty = pageTop;
  };
  const section = (title: string, subtitle: string, courseLabel: string, rest: Line[]) => {
    if (rest.length === 0) return;
    // Continua na pagina atual se couber o cabecalho e ao menos tres linhas; senao, pagina nova.
    if (page && ty - 26 - headerHeight - nextLineHeight * 3 > pageBottom) ty -= 26;
    else addPage();
    const header = (target: PDFPage, top: number) => {
      target.drawText(toWinAnsi(title), { x: left, y: top, size: 14, font: bold, color: NAVY });
      target.drawText(toWinAnsi(subtitle), { x: left, y: top - 14, size: 9.5, font: fonts.italic, color: GRAY });
      target.drawText(toWinAnsi(wrapText(courseLabel, regular, 10, textWidth)[0] ?? ""), { x: left, y: top - 30, size: 10, font: regular, color: GRAY });
      target.drawLine({ start: { x: left, y: top - 40 }, end: { x: right, y: top - 40 }, thickness: 0.7, color: ORANGE });
    };
    header(page!, ty);
    ty -= headerHeight;
    let firstOnPage = true;
    for (const line of rest) {
      if (ty < pageBottom) {
        addPage();
        firstOnPage = true;
      }
      if (!firstOnPage) ty -= line.gapBefore;
      firstOnPage = false;
      drawRichLine(page!, line, left, ty, textWidth, fonts, nextSize, INK);
      ty -= nextLineHeight;
    }
  };
  if (overflow) {
    section(
      "CONTEÚDO PROGRAMÁTICO (continuação)",
      "Syllabus (continued)",
      data.courseName,
      layoutRichText(remainingBlocks(blocks, lines, index), fonts, nextSize, textWidth, 3.5),
    );
  }
  if (syllabusEn) {
    section("SYLLABUS", "Conteúdo programático em inglês", courseNameEn || data.courseName, layoutRichText(parseRichText(syllabusEn), fonts, nextSize, textWidth, 3.5));
  }

  return doc.save();
}

/** SHA-256 em hexadecimal (Web Crypto: Deno e Node). */
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

