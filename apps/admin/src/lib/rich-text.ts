/** O conteudo e HTML (editor rico) ou texto simples (cursos cadastrados antes do editor). */
export function isRichText(value: string): boolean {
  return /^\s*<(p|ul|ol|div|h\d|strong|em|u|br)\b/i.test(value);
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Texto simples vira paragrafos (uma linha por paragrafo; linha vazia some). HTML passa como esta. */
export function toEditorHtml(value: string): string {
  if (!value.trim()) return "";
  if (isRichText(value)) return value;
  return value
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "")
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join("");
}
