// Compressao de imagens no navegador antes do upload. As imagens publicas (capas, galeria e marca) saem pelo CDN do
// Supabase e cada visita conta no "Cached Egress" do plano: arquivos menores = menos consumo e site mais rapido.

export interface ImagePreset {
  /** Lado maior (largura ou altura) maximo, em px. */
  maxSize: number;
  type: "image/webp" | "image/png" | "image/jpeg";
  /** Qualidade (0 a 1) para WebP e JPEG. */
  quality: number;
}

/** Capa do card do curso (aparece com no maximo ~600 px de largura no site). */
export const COVER_PRESET: ImagePreset = { maxSize: 1280, type: "image/webp", quality: 0.8 };
/** Imagem do treinamento na apresentacao: ~500 px na tela e 86 mm no A4 (cerca de 300 dpi). */
export const PORTFOLIO_PRESET: ImagePreset = { maxSize: 1080, type: "image/webp", quality: 0.8 };
/** Foto da galeria (abre ampliada). */
export const GALLERY_PRESET: ImagePreset = { maxSize: 1920, type: "image/webp", quality: 0.8 };
/** Logo: PNG, porque o PDF do certificado nao le WebP. */
export const LOGO_PRESET: ImagePreset = { maxSize: 800, type: "image/png", quality: 1 };
/** Favicon: PNG pequeno. */
export const FAVICON_PRESET: ImagePreset = { maxSize: 256, type: "image/png", quality: 1 };

export const EXTENSION: Record<ImagePreset["type"], string> = { "image/webp": "webp", "image/png": "png", "image/jpeg": "jpg" };

export interface CompressedImage {
  blob: Blob;
  type: string;
  extension: string;
  width: number;
  height: number;
  /** false quando o original ja era menor e foi mantido. */
  changed: boolean;
}

async function decode(source: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(source);
    } catch {
      // alguns navegadores nao decodificam certos formatos via createImageBitmap
    }
  }
  const url = URL.createObjectURL(source);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Redimensiona (sem aumentar) e converte. Se o navegador nao gerar o formato pedido (ex.: WebP em navegador antigo),
 * usa JPEG; se o resultado ficar maior que o original no mesmo formato, mantem o original.
 */
export async function compressImage(source: Blob, preset: ImagePreset): Promise<CompressedImage> {
  const image = await decode(source);
  const naturalWidth = "naturalWidth" in image ? image.naturalWidth : image.width;
  const naturalHeight = "naturalHeight" in image ? image.naturalHeight : image.height;
  const scale = Math.min(1, preset.maxSize / Math.max(naturalWidth, naturalHeight));
  const width = Math.max(1, Math.round(naturalWidth * scale));
  const height = Math.max(1, Math.round(naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas indisponivel");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, width, height);
  if ("close" in image) image.close();

  let blob = await toBlob(canvas, preset.type, preset.quality);
  let type: string = preset.type;
  if (!blob || blob.type !== preset.type) {
    blob = await toBlob(canvas, "image/jpeg", Math.min(preset.quality, 0.85));
    type = "image/jpeg";
  }
  if (!blob) throw new Error("falha ao gerar a imagem");

  if (scale === 1 && source.type === type && source.size <= blob.size) {
    return { blob: source, type, extension: EXTENSION[type as ImagePreset["type"]] ?? "bin", width, height, changed: false };
  }
  return { blob, type, extension: EXTENSION[type as ImagePreset["type"]] ?? "bin", width, height, changed: true };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}
