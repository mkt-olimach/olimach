import { Button } from "@olimach/ui";
import { ImageDown } from "lucide-react";
import { useState } from "react";
import { isSuperAdminRole, useAuth } from "../../lib/auth";
import { useCompany } from "../../lib/company";
import { COVER_PRESET, FAVICON_PRESET, GALLERY_PRESET, LOGO_PRESET, compressImage, formatBytes } from "../../lib/image";
import type { ImagePreset } from "../../lib/image";
import { supabase } from "../../lib/supabase";
import { useToast } from "../../lib/toast";

/** So reprocessa quando a economia for de pelo menos 15% (evita trocar arquivos ja otimizados). */
const MIN_SAVING = 0.85;

interface Item {
  label: string;
  bucket: "course-covers" | "gallery" | "branding";
  path: string;
  preset: ImagePreset;
  /** Nome do novo arquivo (sem extensao). */
  baseName: string;
  /** Grava o novo caminho (e dimensoes) no registro. */
  save: (path: string, size: { width: number; height: number }) => Promise<boolean>;
}

interface Report {
  checked: number;
  optimized: number;
  failed: string[];
  before: number;
  after: number;
}

const stamp = () => Date.now().toString(36);

export function ImagesTab() {
  const { profile } = useAuth();
  const { reload: reloadCompany } = useCompany();
  const toast = useToast();
  const isSuper = isSuperAdminRole(profile?.role);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; current: string } | null>(null);
  const [report, setReport] = useState<Report | null>(null);

  async function collect(): Promise<Item[]> {
    if (!supabase) return [];
    const client = supabase;
    const items: Item[] = [];

    const courses = await client.from("courses").select("id, slug, name, cover_path").not("cover_path", "is", null);
    if (courses.error) throw courses.error;
    for (const c of courses.data as Array<{ id: string; slug: string; name: string; cover_path: string }>) {
      items.push({
        label: `Capa: ${c.name}`,
        bucket: "course-covers",
        path: c.cover_path,
        preset: COVER_PRESET,
        baseName: `${c.slug}-${stamp()}`,
        save: async (path) => !(await client.from("courses").update({ cover_path: path }).eq("id", c.id)).error,
      });
    }

    const gallery = await client.from("gallery_images").select("id, path, title");
    if (gallery.error) throw gallery.error;
    for (const g of gallery.data as Array<{ id: string; path: string; title: string }>) {
      items.push({
        label: `Galeria: ${g.title || g.path}`,
        bucket: "gallery",
        path: g.path,
        preset: GALLERY_PRESET,
        baseName: crypto.randomUUID(),
        save: async (path, size) => !(await client.from("gallery_images").update({ path, width: size.width, height: size.height }).eq("id", g.id)).error,
      });
    }

    if (isSuper) {
      const company = await client.from("company_settings").select("logo_path, logo_gray_path, favicon_path").maybeSingle();
      if (company.error) throw company.error;
      const row = company.data as { logo_path: string | null; logo_gray_path: string | null; favicon_path: string | null } | null;
      const brand = (label: string, column: "logo_path" | "logo_gray_path" | "favicon_path", preset: ImagePreset, prefix: string) => {
        const path = row?.[column];
        if (!path || /\.ico$/i.test(path)) return;
        items.push({
          label,
          bucket: "branding",
          path,
          preset,
          baseName: `${prefix}-${stamp()}`,
          save: async (next) => !(await client.from("company_settings").update({ [column]: next }).eq("singleton", true)).error,
        });
      };
      brand("Logo", "logo_path", LOGO_PRESET, "logo");
      brand("Logo da marca d'água", "logo_gray_path", LOGO_PRESET, "logo-gray");
      brand("Favicon", "favicon_path", FAVICON_PRESET, "favicon");
    }
    return items;
  }

  async function run() {
    if (!supabase) return;
    const client = supabase;
    setRunning(true);
    setReport(null);
    const result: Report = { checked: 0, optimized: 0, failed: [], before: 0, after: 0 };
    try {
      const items = await collect();
      setProgress({ done: 0, total: items.length, current: "" });
      for (const item of items) {
        setProgress((p) => (p ? { ...p, current: item.label } : p));
        try {
          const url = client.storage.from(item.bucket).getPublicUrl(item.path).data.publicUrl;
          const response = await fetch(url, { cache: "no-store" });
          if (!response.ok) throw new Error(String(response.status));
          const original = await response.blob();
          result.checked++;
          result.before += original.size;
          const image = await compressImage(original, item.preset);
          if (!image.changed || image.blob.size > original.size * MIN_SAVING) {
            result.after += original.size;
          } else {
            const path = `${item.baseName}.${image.extension}`;
            const upload = await client.storage.from(item.bucket).upload(path, image.blob, { contentType: image.type, cacheControl: "31536000" });
            if (upload.error) throw upload.error;
            if (!(await item.save(path, { width: image.width, height: image.height }))) {
              await client.storage.from(item.bucket).remove([path]);
              throw new Error("registro");
            }
            await client.storage.from(item.bucket).remove([item.path]);
            result.optimized++;
            result.after += image.blob.size;
          }
        } catch {
          result.failed.push(item.label);
        }
        setProgress((p) => (p ? { ...p, done: p.done + 1 } : p));
      }
      if (isSuper) await reloadCompany();
      setReport(result);
      if (result.failed.length) toast.error(`${result.failed.length} imagem(ns) não puderam ser otimizadas.`);
      else toast.success(result.optimized ? `${result.optimized} imagem(ns) otimizadas.` : "As imagens já estavam otimizadas.");
    } catch {
      toast.error("Não foi possível listar as imagens. Tente novamente.");
    } finally {
      setRunning(false);
      setProgress(null);
    }
  }

  const percent = (r: Report) => (r.before > 0 ? Math.round((1 - r.after / r.before) * 100) : 0);

  return (
    <section className="max-w-2xl rounded-[15px] border border-line bg-surface p-5 shadow-sm">
      <h2 className="text-base">Otimizar imagens</h2>
      <p className="mt-2 text-sm text-muted">
        As capas dos cursos, as fotos da galeria{isSuper ? " e a logo" : ""} são baixadas por cada visitante do site e contam no limite de tráfego do
        Supabase. Esta ação reduz as imagens já enviadas (capas até 1280 px e fotos até 1920 px em WebP; logo em PNG até 800 px) e apaga os
        arquivos antigos. Novos envios já são otimizados automaticamente.
      </p>
      {!isSuper && <p className="mt-2 text-xs text-muted">A logo e o favicon só são otimizados pelo super administrador.</p>}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button onClick={() => void run()} disabled={running}>
          <ImageDown size={16} aria-hidden /> {running ? "Otimizando..." : "Otimizar imagens"}
        </Button>
        {progress && (
          <p className="text-xs text-muted" role="status">
            {progress.done}/{progress.total} {progress.current && `· ${progress.current}`}
          </p>
        )}
      </div>

      {report && (
        <div className="mt-4 rounded-xl border border-line bg-canvas p-4 text-sm" role="status">
          <p className="font-semibold text-navy-900">
            {report.optimized} de {report.checked} imagens otimizadas
          </p>
          <p className="mt-1 text-muted">
            Total: {formatBytes(report.before)} → {formatBytes(report.after)} ({percent(report)}% menor)
          </p>
          {report.failed.length > 0 && <p className="mt-2 text-xs text-danger">Não otimizadas: {report.failed.join(", ")}.</p>}
        </div>
      )}
    </section>
  );
}
