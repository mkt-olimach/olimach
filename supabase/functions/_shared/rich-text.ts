// Texto rico do cadastro de cursos (HTML do editor do painel) para o PDF do certificado.
// Sem DOM e sem dependencias (roda no Deno e no Node). Entende so o que o editor produz: <p>, <br>, <strong>/<b>,
// <em>/<i>, <u>, <ul>, <ol>, <li>, text-align, cor do texto (<span style="color">) e realce (<mark>). Qualquer outra marcacao e ignorada (o texto dela e mantido).
// Texto simples (cursos cadastrados antes do editor) vira um paragrafo por linha.
import { rgb } from "pdf-lib";
import type { PDFFont, PDFPage, RGB } from "pdf-lib";

export type Align = "left" | "center" | "right" | "justify";

export interface Style {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  /** Cor do texto (#rrggbb); sem valor = cor padrao do PDF. */
  color?: string;
  /** Cor do realce (marca-texto, #rrggbb). */
  highlight?: string;
}

/** Realce sem cor definida (<mark> simples): amarelo. */
export const DEFAULT_HIGHLIGHT = "#fff3a3";

/** Normaliza #rgb, #rrggbb ou rgb(r, g, b) para #rrggbb; qualquer outro valor (inherit, nomes) vira null. */
export function parseCssColor(value: string | undefined | null): string | null {
  if (!value) return null;
  const v = value.trim().toLowerCase();
  let m = /^#([0-9a-f]{3})$/.exec(v);
  if (m) return `#${m[1]!.split("").map((c) => c + c).join("")}`;
  m = /^#([0-9a-f]{6})$/.exec(v);
  if (m) return `#${m[1]}`;
  m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/.exec(v);
  if (m) return `#${[m[1], m[2], m[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0")).join("")}`;
  return null;
}

export function hexToRgb(hex: string): RGB {
  const n = Number.parseInt(hex.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Cor do texto no atributo style (ignora background-color). */
function textColorOf(attrs: string): string | null {
  return parseCssColor(/(?:^|[\s;"'])color\s*:\s*([^;"']+)/i.exec(attrs)?.[1]);
}

/** Cor do realce: background-color no style ou data-color. */
function highlightOf(attrs: string): string | null {
  return parseCssColor(/background(?:-color)?\s*:\s*([^;"']+)/i.exec(attrs)?.[1]) ?? parseCssColor(/data-color="([^"]+)"/i.exec(attrs)?.[1]);
}

/** Pedaco de texto com um estilo. `space` = ha espaco antes dele; `br` = quebra de linha forcada. */
export interface Atom extends Style {
  text: string;
  space: boolean;
  br?: boolean;
}

export interface Block {
  atoms: Atom[];
  align: Align;
  /** Nivel de lista (0 = paragrafo comum). */
  depth: number;
  /** Marcador da primeira linha ("•", "1.") ou null (paragrafo comum ou continuacao do item). */
  marker: string | null;
}

export interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
  boldItalic: PDFFont;
}

export interface Line {
  atoms: Atom[];
  align: Align;
  /** A ultima linha do paragrafo (ou antes de <br>) nao e justificada. */
  last: boolean;
  indent: number;
  marker: string | null;
  /** Espaco extra acima da linha (entre paragrafos). */
  gapBefore: number;
  /** Origem, para requebrar o restante em outra pagina: bloco e indice do primeiro atomo. */
  block: number;
  atomStart: number;
}

const INDENT = 14;

/** Caracteres fora do WinAnsi (fontes padrao do PDF) viram equivalentes simples ou "?". */
export function toPdfText(text: string): string {
  return text
    .replace(/[‐‑‒]/g, "-")
    .replace(/ /g, " ")
    .replace(/[^ -~¡-ÿ€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/g, "?");
}

export function isRichText(value: string): boolean {
  return /^\s*<(p|ul|ol|div|h\d|strong|em|u|br)\b/i.test(value);
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };

function decode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    const lower = name.toLowerCase();
    if (lower.startsWith("#x")) return String.fromCodePoint(Number.parseInt(lower.slice(2), 16));
    if (lower.startsWith("#")) return String.fromCodePoint(Number.parseInt(lower.slice(1), 10));
    return ENTITIES[lower] ?? whole;
  });
}

function alignOf(attrs: string): Align | null {
  const match = /text-align\s*:\s*(left|center|right|justify)/i.exec(attrs);
  return match ? (match[1]!.toLowerCase() as Align) : null;
}

/** Converte o conteudo (HTML do editor ou texto simples) em blocos. `defaultAlign` vale quando o bloco nao define. */
export function parseRichText(input: string, defaultAlign: Align = "justify"): Block[] {
  const blocks: Block[] = [];
  if (!input.trim()) return blocks;

  if (!isRichText(input)) {
    for (const line of input.split(/\r?\n/)) {
      blocks.push({ atoms: line.trim() ? splitAtoms(line, { bold: false, italic: false, underline: false }, false) : [], align: defaultAlign, depth: 0, marker: null });
    }
    return blocks;
  }

  const marks = { bold: 0, italic: 0, underline: 0 };
  /** Pilhas de <span>/<mark>: cada abertura empilha (mesmo sem cor), cada fechamento desempilha. */
  const colors: Array<string | null> = [];
  const highlights: Array<string | null> = [];
  const top = (stack: Array<string | null>) => {
    for (let i = stack.length - 1; i >= 0; i--) if (stack[i]) return stack[i]!;
    return undefined;
  };
  const lists: Array<{ ordered: boolean; count: number }> = [];
  let current: Block | null = null;
  /** O <li> acabou de abrir: o primeiro <p> dentro dele usa o bloco do item (com marcador). */
  let liFresh = false;
  let pendingSpace = false;

  const style = (): Style => {
    const st: Style = { bold: marks.bold > 0, italic: marks.italic > 0, underline: marks.underline > 0 };
    const color = top(colors);
    const highlight = top(highlights);
    if (color) st.color = color;
    if (highlight) st.highlight = highlight;
    return st;
  };
  const open = (align: Align | null, marker: string | null) => {
    current = { atoms: [], align: align ?? defaultAlign, depth: lists.length, marker };
    blocks.push(current);
    pendingSpace = false;
  };

  const tag = /<(\/?)([a-zA-Z0-9]+)([^>]*)>|([^<]+)/g;
  let match: RegExpExecArray | null;
  while ((match = tag.exec(input))) {
    const [, closing, rawName, attrs = "", rawText] = match;
    if (rawText !== undefined) {
      const text = decode(rawText);
      if (!current) {
        if (!text.trim()) continue; // espaco entre tags de bloco
        open(null, null);
      }
      const block = current as unknown as Block;
      const atoms = splitAtoms(text, style(), pendingSpace || (block.atoms.length > 0 && /^\s/.test(text)));
      pendingSpace = /\s$/.test(text);
      block.atoms.push(...atoms);
      continue;
    }
    const name = rawName!.toLowerCase();
    const isClose = closing === "/";
    switch (name) {
      case "strong":
      case "b":
        marks.bold += isClose ? -1 : 1;
        break;
      case "em":
      case "i":
        marks.italic += isClose ? -1 : 1;
        break;
      case "u":
        marks.underline += isClose ? -1 : 1;
        break;
      case "span":
      case "font":
        if (isClose) colors.pop();
        else colors.push(textColorOf(attrs) ?? parseCssColor(/\bcolor="([^"]+)"/i.exec(attrs)?.[1]));
        break;
      case "mark":
        if (isClose) {
          highlights.pop();
          colors.pop();
        } else {
          highlights.push(highlightOf(attrs) ?? DEFAULT_HIGHLIGHT);
          colors.push(textColorOf(attrs));
        }
        break;
      case "ul":
      case "ol":
        if (isClose) lists.pop();
        else lists.push({ ordered: name === "ol", count: Number.parseInt(/start="?(\d+)/i.exec(attrs)?.[1] ?? "1", 10) - 1 });
        current = null;
        break;
      case "li":
        if (isClose) {
          current = null;
          liFresh = false;
        } else {
          const list = lists[lists.length - 1];
          if (list) list.count++;
          open(alignOf(attrs), list ? (list.ordered ? `${list.count}.` : "•") : "•");
          liFresh = true;
        }
        break;
      case "p":
      case "div":
      case "h1":
      case "h2":
      case "h3":
      case "h4":
      case "h5":
      case "h6":
        if (isClose) {
          current = null;
        } else if (liFresh && current) {
          (current as Block).align = alignOf(attrs) ?? (current as Block).align;
          liFresh = false;
        } else {
          open(alignOf(attrs), null);
          if (name.startsWith("h")) marks.bold++; // titulo (nao vem do editor): negrito
        }
        if (isClose && name.startsWith("h")) marks.bold = Math.max(0, marks.bold - 1);
        break;
      case "br":
        if (!current) open(null, null);
        (current as unknown as Block).atoms.push({ text: "", space: false, br: true, ...style() });
        pendingSpace = false;
        break;
      default:
        break; // marcacao desconhecida: so o texto conta
    }
  }
  return blocks;
}

/** Quebra o texto em palavras com o mesmo estilo; `leadingSpace` = havia espaco antes do texto. */
function splitAtoms(text: string, style: Style, leadingSpace: boolean): Atom[] {
  const atoms: Atom[] = [];
  let space = leadingSpace;
  for (const piece of text.split(/(\s+)/)) {
    if (piece === "") continue;
    if (/^\s+$/.test(piece)) {
      space = true;
      continue;
    }
    atoms.push({ text: toPdfText(piece), space, ...style });
    space = false;
  }
  return atoms;
}

export function fontFor(fonts: Fonts, atom: Style): PDFFont {
  if (atom.bold && atom.italic) return fonts.boldItalic;
  if (atom.bold) return fonts.bold;
  if (atom.italic) return fonts.italic;
  return fonts.regular;
}

const atomWidth = (fonts: Fonts, atom: Atom, size: number) => (atom.br ? 0 : fontFor(fonts, atom).widthOfTextAtSize(atom.text, size));

/** Distribui os blocos em linhas que cabem em `width`. */
export function layoutRichText(blocks: Block[], fonts: Fonts, size: number, width: number, paragraphGap: number): Line[] {
  const lines: Line[] = [];
  const spaceWidth = fonts.regular.widthOfTextAtSize(" ", size);

  blocks.forEach((block, blockIndex) => {
    const indent = block.depth * INDENT;
    const available = width - indent;
    const gap = blockIndex === 0 ? 0 : paragraphGap;
    if (block.atoms.length === 0) {
      lines.push({ atoms: [], align: block.align, last: true, indent, marker: block.marker, gapBefore: gap, block: blockIndex, atomStart: 0 });
      return;
    }

    let line: Atom[] = [];
    let lineStart = 0;
    let lineWidth = 0;
    const flush = (last: boolean, nextStart: number) => {
      lines.push({
        atoms: line,
        align: block.align,
        last,
        indent,
        marker: lines.some((l) => l.block === blockIndex) ? null : block.marker,
        gapBefore: lines.some((l) => l.block === blockIndex) ? 0 : gap,
        block: blockIndex,
        atomStart: lineStart,
      });
      line = [];
      lineWidth = 0;
      lineStart = nextStart;
    };

    let i = 0;
    while (i < block.atoms.length) {
      const atom = block.atoms[i]!;
      if (atom.br) {
        flush(true, i + 1);
        i++;
        continue;
      }
      // Palavra = atomos colados (sem espaco entre eles), ex.: "<b>neg</b>rito".
      let j = i + 1;
      while (j < block.atoms.length && !block.atoms[j]!.space && !block.atoms[j]!.br) j++;
      const word = block.atoms.slice(i, j);
      const wordWidth = word.reduce((sum, a) => sum + atomWidth(fonts, a, size), 0);
      const lead = line.length > 0 ? spaceWidth : 0;
      if (line.length > 0 && lineWidth + lead + wordWidth > available) flush(false, i);
      line.push(...word.map((a, k) => (k === 0 ? { ...a, space: line.length > 0 } : a)));
      lineWidth += (line.length > word.length ? spaceWidth : 0) + wordWidth;
      i = j;
    }
    if (line.length > 0 || lines[lines.length - 1]?.block !== blockIndex) flush(true, block.atoms.length);
    else if (lines.length > 0) lines[lines.length - 1]!.last = true;
  });
  return lines;
}

/** Desenha uma linha com o alinhamento do bloco (justificada exceto a ultima do paragrafo). */
export function drawRichLine(page: PDFPage, line: Line, x: number, y: number, width: number, fonts: Fonts, size: number, color: RGB) {
  const left = x + line.indent;
  const available = width - line.indent;
  if (line.marker) {
    const markerWidth = fonts.regular.widthOfTextAtSize(line.marker, size);
    page.drawText(line.marker, { x: left - 4 - markerWidth, y, size, font: fonts.regular, color });
  }
  if (line.atoms.length === 0) return;

  const spaceWidth = fonts.regular.widthOfTextAtSize(" ", size);
  const gaps = line.atoms.filter((a, i) => i > 0 && a.space).length;
  const natural = line.atoms.reduce((sum, a, i) => sum + atomWidth(fonts, a, size) + (i > 0 && a.space ? spaceWidth : 0), 0);
  let cx = left;
  let space = spaceWidth;
  if (line.align === "center") cx = left + (available - natural) / 2;
  else if (line.align === "right") cx = left + available - natural;
  else if (line.align === "justify" && !line.last && gaps > 0 && natural < available) space = spaceWidth + (available - natural) / gaps;

  // Realce: faixa atras do texto (da descendente ate acima das maiusculas).
  const mark = (fromX: number, w: number, hex: string) => page.drawRectangle({ x: fromX, y: y - size * 0.24, width: w, height: size * 1.12, color: hexToRgb(hex) });
  line.atoms.forEach((atom, i) => {
    const ink = atom.color ? hexToRgb(atom.color) : color;
    if (i > 0 && atom.space) {
      const prev = line.atoms[i - 1]!;
      // realce e sublinhado continuos entre palavras com o mesmo estilo
      if (atom.highlight && prev.highlight === atom.highlight) mark(cx, space, atom.highlight);
      if (atom.underline && prev.underline) {
        page.drawLine({ start: { x: cx, y: y - 1.2 }, end: { x: cx + space, y: y - 1.2 }, thickness: size / 16, color: ink });
      }
      cx += space;
    }
    const font = fontFor(fonts, atom);
    const w = atomWidth(fonts, atom, size);
    if (atom.highlight) mark(cx, w, atom.highlight);
    page.drawText(atom.text, { x: cx, y, size, font, color: ink });
    if (atom.underline) page.drawLine({ start: { x: cx, y: y - 1.2 }, end: { x: cx + w, y: y - 1.2 }, thickness: size / 16, color: ink });
    cx += w;
  });
}

/** Blocos com o conteudo que ainda nao foi desenhado, a partir da linha `from` (para continuar em outra pagina). */
export function remainingBlocks(blocks: Block[], lines: Line[], from: number): Block[] {
  const first = lines[from];
  if (!first) return [];
  const head = blocks[first.block]!;
  const continued: Block = {
    ...head,
    atoms: head.atoms.slice(first.atomStart).map((a, i) => (i === 0 ? { ...a, space: false } : a)),
    marker: first.atomStart === 0 ? head.marker : null,
  };
  return [continued, ...blocks.slice(first.block + 1)];
}

/** Prefixa um rotulo (ex.: "Referencia Tecnica:") no primeiro bloco. */
export function withLabel(blocks: Block[], label: string, style: Partial<Style> = { bold: true }): Block[] {
  if (blocks.length === 0) return blocks;
  const labelAtoms = splitAtoms(label, { bold: false, italic: false, underline: false, ...style }, false);
  const [first, ...rest] = blocks;
  const atoms = first!.atoms.map((a, i) => (i === 0 ? { ...a, space: true } : a));
  return [{ ...first!, atoms: [...labelAtoms, ...atoms] }, ...rest];
}
