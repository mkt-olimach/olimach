// Utilitarios de arquivos gerados no navegador (PDF da prova, catalogo de treinamentos).

/** Baixa um Blob com o nome informado. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Logo do White Label (ou a padrao) em PNG/JPG para o pdf-lib, que nao le WebP. Falha vira null. */
export async function loadLogo(url: string | null): Promise<{ bytes: Uint8Array; type: "png" | "jpg" } | null> {
  for (const src of [url, "/assets/brand/logo.png"]) {
    if (!src) continue;
    try {
      const res = await fetch(src);
      if (!res.ok) continue;
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes[0] === 0x89 && bytes[1] === 0x50) return { bytes, type: "png" };
      if (bytes[0] === 0xff && bytes[1] === 0xd8) return { bytes, type: "jpg" };
    } catch {
      // tenta a proxima
    }
  }
  return null;
}
