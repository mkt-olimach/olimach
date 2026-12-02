import TextAlign from "@tiptap/extension-text-align";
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
  Italic,
  List,
  ListOrdered,
  Redo2,
  RemoveFormatting,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import type { ReactNode } from "react";
import { useEffect } from "react";
import { toEditorHtml } from "../lib/rich-text";
import "./RichTextEditor.css";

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
 * listas com marcador ou numeradas e alinhamento (padrao: justificado, como no certificado). Sem titulos, links, cores
 * ou imagens. Valor em HTML.
 */
export function RichTextEditor({ id, value, onChange, minHeight = 140, ...aria }: Props) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: false, blockquote: false, code: false, codeBlock: false, horizontalRule: false, strike: false }),
      Underline,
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
      className={`mt-1.5 overflow-hidden rounded-btn-admin border bg-surface transition focus-within:ring-2 ${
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
    <div role="toolbar" aria-label="Formatação" className="flex flex-wrap items-center gap-0.5 border-b border-line bg-canvas px-1.5 py-1">
      {button("Negrito (Ctrl+B)", <Bold size={15} />, editor.isActive("bold"), () => chain().toggleBold().run())}
      {button("Itálico (Ctrl+I)", <Italic size={15} />, editor.isActive("italic"), () => chain().toggleItalic().run())}
      {button("Sublinhado (Ctrl+U)", <UnderlineIcon size={15} />, editor.isActive("underline"), () => chain().toggleUnderline().run())}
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
