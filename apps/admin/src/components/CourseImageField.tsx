import { Button } from "@olimach/ui";
import { ImagePlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { Field } from "./ui";

export const COURSE_IMAGE_BUCKET = "course-covers";
/** Limite do arquivo escolhido; antes do envio a imagem e reduzida e convertida para WebP (ver lib/image). */
const MAX_BYTES = 15 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

export function courseImageUrl(path: string | null | undefined): string | null {
  if (!path || !supabase) return null;
  return supabase.storage.from(COURSE_IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Imagem escolhida no formulario. So vai para o Storage ao salvar o treinamento. */
export function useCourseImage(savedPath: string | null) {
  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!file) return setFilePreview(null);
    const url = URL.createObjectURL(file);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return {
    file,
    savedPath,
    /** Caminho a gravar quando nao ha arquivo novo. */
    keptPath: removed ? null : savedPath,
    preview: filePreview ?? (removed ? null : courseImageUrl(savedPath)),
    error,
    pick(next: File | undefined) {
      if (!next) return;
      if (!TYPES.includes(next.type)) return setError("Use uma imagem PNG, JPG ou WebP.");
      if (next.size > MAX_BYTES) return setError("A imagem deve ter até 15 MB.");
      setError("");
      setFile(next);
      setRemoved(false);
    },
    remove() {
      setError("");
      setFile(null);
      setRemoved(true);
    },
  };
}
export type CourseImage = ReturnType<typeof useCourseImage>;

export function CourseImageField({ label, hint, image, disabled }: { label: string; hint: string; image: CourseImage; disabled: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <Field label={label} error={image.error} hint={hint}>
      {(p) => (
        <div className="flex items-center gap-4">
          <div className="grid h-[88px] w-40 shrink-0 place-items-center overflow-hidden rounded-[10px] border border-dashed border-line bg-canvas text-muted">
            {image.preview ? <img src={image.preview} alt={`Pré-visualização: ${label}`} className="h-full w-full object-cover" /> : <ImagePlus size={24} aria-hidden />}
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              {...p}
              ref={input}
              type="file"
              accept={TYPES.join(",")}
              className="sr-only"
              onChange={(e) => {
                image.pick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <Button variant="secondary" onClick={() => input.current?.click()} disabled={disabled}>
              {image.preview ? "Trocar imagem" : "Enviar imagem"}
            </Button>
            {image.preview && (
              <Button variant="secondary" onClick={image.remove} disabled={disabled}>
                Remover
              </Button>
            )}
          </div>
        </div>
      )}
    </Field>
  );
}
