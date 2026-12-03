import Color from "@tiptap/extension-color";
import Highlight from "@tiptap/extension-highlight";
import TextAlign from "@tiptap/extension-text-align";
import TextStyle from "@tiptap/extension-text-style";
import Underline from "@tiptap/extension-underline";
import { EditorContent, useEditor } from "@tiptap/react";
import type { Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  ChevronDown,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Redo2,
  RemoveFormatting,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { toEditorHtml } from "../lib/rich-text";
import "./RichTextEditor.css";

/** Cores do texto: tons da marca e cores de alerta, legiveis no certificado impresso. */
export const TEXT_COLORS: Array<{ name: string; value: string }> = [
  { name: "Azul-marinho", value: "#0b1f4d" },
  { name: "Azul", value: "#1e63c7" },
  { name: "Laranja", value: "#d9730d" },
  { name: "Vermelho", value: "#d64545" },
  { name: "Verde", value: "#1f9d55" },
  { name: "Cinza", value: "#6b7689" },
];
/** Cores de realce (marca-texto): claras, para o texto continuar legivel. */
export const HIGHLIGHT_COLORS: Array<{ name: string; value: string }> = [
  { name: "Amarelo", value: "#fff3a3" },
  { name: "Verde", value: "#d3f2de" },
  { name: "Azul", value: "#dce8fa" },
  { name: "Laranja", value: "#fde2c4" },
  { name: "Rosa", value: "#f9d6d6" },
];

/** Justificado e o padrao (no editor e no PDF): nao precisa ser gravado em cada paragrafo. */
const compact = (html: string) => html.replace(/ style="text-align: ?justify;?"/g, "");

interface Props {
  id: string;
  value: string;
  onChange: (html: string) => void;
  /** Altura minima da area de texto (px). */
  minHeight?: number;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

/**
 * Editor de texto rico (TipTap) limitado ao que o PDF do certificado sabe desenhar: negrito, italico, sublinhado,
 * cor do texto e realce (paletas fixas), listas com marcador ou numeradas e alinhamento (padrao: justificado, como no
 * certificado). Sem titulos, links ou imagens. Valor em HTML.
 */
export function RichTextEditor({ id, value, onChange, minHeight = 140, ...aria }: Props) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: false, blockquote: false, code: false, codeBlock: false, horizontalRule: false, strike: false }),
      Underline,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ["paragraph"], alignments: ["left", "center", "right", "justify"], defaultAlignment: "justify" }),
    ],
    content: toEditorHtml(value),
    editorProps: {
      attributes: {
        id,
        role: "textbox",
        "aria-multiline": "true",
        ...(aria["aria-invalid"] ? { "aria-invalid": "true" } : {}),
        ...(aria["aria-describedby"] ? { "aria-describedby": aria["aria-describedby"] } : {}),
        class: "rte-content px-3 py-2.5 text-sm text-ink outline-none",
        style: `min-height:${minHeight}px`,
      },
    },
    onUpdate: ({ editor: e }) => onChange(e.isEmpty ? "" : compact(e.getHTML())),
  });

  // Valor trocado por fora (ex.: abrir outro curso no mesmo formulario).
  useEffect(() => {
    if (!editor) return;
    const current = editor.isEmpty ? "" : compact(editor.getHTML());
    if (value !== current) editor.commands.setContent(toEditorHtml(value), false);
  }, [editor, value]);

  return (
    <div
      className={`mt-1.5 rounded-btn-admin border bg-surface transition focus-within:ring-2 ${
        aria["aria-invalid"] ? "border-red-400 focus-within:ring-red-400/20" : "border-line focus-within:border-brand-500 focus-within:ring-brand-500/20"
      }`}
    >
      {editor && <Toolbar editor={editor} />}
      <EditorContent editor={editor} />
    </div>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const button = (label: string, icon: ReactNode, active: boolean, run: () => void, disabled = false) => (
    <button
      key={label}
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
      className={`rounded-md p-1.5 transition disabled:opacity-30 ${active ? "bg-navy-900 text-white" : "text-navy-900 hover:bg-line/60"}`}
    >
      {icon}
    </button>
  );
  const sep = (key: string) => <span key={key} className="mx-1 h-5 w-px bg-line" aria-hidden />;
  const chain = () => editor.chain().focus();
  const align = (a: "left" | "center" | "right" | "justify") => editor.isActive({ textAlign: a });

  return (
    <div role="toolbar" aria-label="Formatação" className="flex flex-wrap items-center gap-0.5 rounded-t-btn-admin border-b border-line bg-canvas px-1.5 py-1">
      {button("Negrito (Ctrl+B)", <Bold size={15} />, editor.isActive("bold"), () => chain().toggleBold().run())}
      {button("Itálico (Ctrl+I)", <Italic size={15} />, editor.isActive("italic"), () => chain().toggleItalic().run())}
      {button("Sublinhado (Ctrl+U)", <UnderlineIcon size={15} />, editor.isActive("underline"), () => chain().toggleUnderline().run())}
      <ColorMenu
        label="Cor do texto"
        icon={
          <span className="flex flex-col items-center leading-none">
            <span className="text-[13px] font-bold">A</span>
            <span className="mt-px h-[3px] w-3.5 rounded-sm" style={{ background: (editor.getAttributes("textStyle").color as string | undefined) ?? "#1c2433" }} />
          </span>
        }
        colors={TEXT_COLORS}
        current={editor.getAttributes("textStyle").color as string | undefined}
        clearLabel="Cor padrão"
        onPick={(c) => (c ? chain().setColor(c).run() : chain().unsetColor().run())}
      />
      <ColorMenu
        label="Realce"
        icon={<Highlighter size={15} />}
        colors={HIGHLIGHT_COLORS}
        current={editor.isActive("highlight") ? ((editor.getAttributes("highlight").color as string | undefined) ?? HIGHLIGHT_COLORS[0]!.value) : undefined}
        clearLabel="Sem realce"
        onPick={(c) => (c ? chain().setHighlight({ color: c }).run() : chain().unsetHighlight().run())}
      />
      {sep("s1")}
      {button("Lista com marcadores", <List size={15} />, editor.isActive("bulletList"), () => chain().toggleBulletList().run())}
      {button("Lista numerada", <ListOrdered size={15} />, editor.isActive("orderedList"), () => chain().toggleOrderedList().run())}
      {sep("s2")}
      {button("Alinhar à esquerda", <AlignLeft size={15} />, align("left"), () => chain().setTextAlign("left").run())}
      {button("Centralizar", <AlignCenter size={15} />, align("center"), () => chain().setTextAlign("center").run())}
      {button("Alinhar à direita", <AlignRight size={15} />, align("right"), () => chain().setTextAlign("right").run())}
      {button("Justificar", <AlignJustify size={15} />, align("justify"), () => chain().setTextAlign("justify").run())}
      {sep("s3")}
      {button("Limpar formatação", <RemoveFormatting size={15} />, false, () => chain().unsetAllMarks().unsetTextAlign().run())}
      {button("Desfazer (Ctrl+Z)", <Undo2 size={15} />, false, () => chain().undo().run(), !editor.can().undo())}
      {button("Refazer (Ctrl+Shift+Z)", <Redo2 size={15} />, false, () => chain().redo().run(), !editor.can().redo())}
    </div>
  );
}

/** Botao com paleta de cores (abre abaixo do botao; fecha ao escolher, ao clicar fora ou com Esc). */
function ColorMenu({
  label,
  icon,
  colors,
  current,
  clearLabel,
  onPick,
}: {
  label: string;
  icon: ReactNode;
  colors: Array<{ name: string; value: string }>;
  current: string | undefined;
  clearLabel: string;
  onPick: (color: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc, true);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc, true);
    };
  }, [open]);

  const pick = (color: string | null) => {
    onPick(color);
    setOpen(false);
  };
  const active = Boolean(current);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        title={label}
        aria-label={label}
        aria-haspopup="true"
        aria-expanded={open}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-0.5 rounded-md p-1.5 transition ${active ? "bg-line/70 text-navy-900" : "text-navy-900 hover:bg-line/60"}`}
      >
        {icon}
        <ChevronDown size={11} aria-hidden />
      </button>
      {open && (
        <div role="menu" aria-label={label} className="absolute left-0 top-full z-20 mt-1 w-44 rounded-lg border border-line bg-surface p-2 shadow-lg">
          <p className="mb-1.5 text-[11px] font-semibold text-muted">{label}</p>
          <div className="grid grid-cols-6 gap-1.5">
            {colors.map((c) => (
              <button
                key={c.value}
                type="button"
                role="menuitem"
                title={c.name}
                aria-label={c.name}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(c.value)}
                className={`h-5 w-5 rounded-full border transition hover:scale-110 ${current?.toLowerCase() === c.value ? "border-navy-900 ring-2 ring-navy-900/30" : "border-black/10"}`}
                style={{ background: c.value }}
              />
            ))}
          </div>
          <button
            type="button"
            role="menuitem"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => pick(null)}
            className="mt-2 w-full rounded-md px-2 py-1 text-left text-[11px] text-navy-900 hover:bg-canvas"
          >
            {clearLabel}
          </button>
        </div>
      )}
    </div>
  );
}
