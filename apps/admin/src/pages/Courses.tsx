import { courseInputSchema, slugify } from "@olimach/schemas";
import type { CourseCategory } from "@olimach/schemas";
import { Badge, Button, cn } from "@olimach/ui";
import { FileDown, FileSpreadsheet, ImagePlus, Languages, Pencil, Plus, Power, Search, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { ConfirmDialog, Field, Modal, PageHeader, dbErrorMessage, inputClass } from "../components/ui";
import { isAdminRole, useAuth } from "../lib/auth";
import { supabase } from "../lib/supabase";
import { useToast } from "../lib/toast";
import { RichTextEditor } from "../components/RichTextEditor";
import { COVER_PRESET, compressImage } from "../lib/image";
import type { CompressedImage } from "../lib/image";
import { useCompany } from "../lib/company";
import { downloadBlob, loadLogo } from "../lib/download";

interface CourseRow {
  id: string;
  slug: string;
  name: string;
  category: CourseCategory;
  nr_code: string | null;
  workload_hours: number;
  theory_hours: number;
  practice_hours: number;
  syllabus: string;
  technical_reference: string;
  name_en: string;
  syllabus_en: string;
  technical_reference_en: string;
  description: string;
  cover_path: string | null;
  modality: "presencial" | "online" | "hibrido";
  validity_months: number | null;
  active: boolean;
}

const COVER_BUCKET = "course-covers";
/** Limite do arquivo escolhido; antes do envio a imagem e reduzida e convertida para WebP (ver lib/image). */
const COVER_MAX_BYTES = 15 * 1024 * 1024;
const COVER_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

function coverUrl(path: string | null): string | null {
  if (!path || !supabase) return null;
  return supabase.storage.from(COVER_BUCKET).getPublicUrl(path).data.publicUrl;
}

const categoryLabel: Record<CourseCategory, string> = {
  nr: "Norma Regulamentadora",
  profissionalizante: "Profissionalizante",
  parceria: "Parceria",
};
const modalityLabel = { presencial: "Presencial", online: "Online", hibrido: "Híbrido" } as const;
const BASE_COLUMNS = "id, slug, name, category, nr_code, workload_hours, theory_hours, practice_hours, syllabus, technical_reference, description, cover_path, modality, validity_months, active";
/** Campos em ingles (migracao 25). Sem a migracao aplicada, o painel segue funcionando sem eles. */
const EN_COLUMNS = "name_en, syllabus_en, technical_reference_en";
const EN_KEYS = ["name_en", "syllabus_en", "technical_reference_en"] as const;

interface FormState {
  name: string;
  slug: string;
  category: CourseCategory;
  nr_code: string;
  theory_hours: string;
  practice_hours: string;
  modality: CourseRow["modality"];
  validity_months: string;
  syllabus: string;
  technical_reference: string;
  name_en: string;
  syllabus_en: string;
  technical_reference_en: string;
  description: string;
  active: boolean;
}

const blank: FormState = {
  name: "",
  slug: "",
  category: "nr",
  nr_code: "",
  theory_hours: "",
  practice_hours: "",
  modality: "presencial",
  validity_months: "",
  syllabus: "",
  technical_reference: "",
  name_en: "",
  syllabus_en: "",
  technical_reference_en: "",
  description: "",
  active: true,
};

const fromRow = (c: CourseRow): FormState => ({
  name: c.name,
  slug: c.slug,
  category: c.category,
  nr_code: c.nr_code ?? "",
  theory_hours: String(c.theory_hours),
  practice_hours: String(c.practice_hours),
  modality: c.modality,
  validity_months: c.validity_months != null ? String(c.validity_months) : "",
  syllabus: c.syllabus,
  technical_reference: c.technical_reference,
  name_en: c.name_en ?? "",
  syllabus_en: c.syllabus_en ?? "",
  technical_reference_en: c.technical_reference_en ?? "",
  description: c.description,
  active: c.active,
});

function CourseForm({
  course,
  existingSlugs,
  hasEnglish,
  onSaved,
  onClose,
}: {
  course: CourseRow | null;
  existingSlugs: Set<string>;
  hasEnglish: boolean;
  onSaved: () => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const [values, setValues] = useState<FormState>(course ? fromRow(course) : blank);
  const [slugTouched, setSlugTouched] = useState(Boolean(course));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [removeCover, setRemoveCover] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!coverFile) return setCoverPreview(null);
    const url = URL.createObjectURL(coverFile);
    setCoverPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [coverFile]);

  const currentCover = coverPreview ?? (removeCover ? null : coverUrl(course?.cover_path ?? null));

  function pickCover(file: File | undefined) {
    if (!file) return;
    if (!COVER_TYPES[file.type]) return setErrors((e) => ({ ...e, cover: "Use uma imagem PNG, JPG ou WebP." }));
    if (file.size > COVER_MAX_BYTES) return setErrors((e) => ({ ...e, cover: "A imagem deve ter até 15 MB." }));
    setErrors((e) => ({ ...e, cover: "" }));
    setCoverFile(file);
    setRemoveCover(false);
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setValues((v) => ({ ...v, [key]: value }));

  const theoryHours = values.theory_hours === "" ? Number.NaN : Number(values.theory_hours);
  const practiceHours = values.practice_hours === "" ? Number.NaN : Number(values.practice_hours);
  const totalHours = Number.isFinite(theoryHours) && Number.isFinite(practiceHours) ? theoryHours + practiceHours : Number.NaN;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    const parsed = courseInputSchema.safeParse({
      slug: values.slug.trim(),
      name: values.name,
      category: values.category,
      nr_code: values.category === "nr" ? values.nr_code.trim().toUpperCase() || null : null,
      workload_hours: totalHours,
      theory_hours: theoryHours,
      practice_hours: practiceHours,
      syllabus: values.syllabus,
      technical_reference: values.technical_reference,
      name_en: values.name_en,
      syllabus_en: values.syllabus_en,
      technical_reference_en: values.technical_reference_en,
      description: values.description,
      modality: values.modality,
      validity_months: values.validity_months === "" ? null : Number(values.validity_months),
      active: values.active,
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      return;
    }
    if (!course && existingSlugs.has(parsed.data.slug)) {
      setErrors({ slug: "Já existe um treinamento com este identificador." });
      return;
    }
    setErrors({});
    setBusy(true);

    const previousCover = course?.cover_path ?? null;
    let coverPath = removeCover ? null : previousCover;
    let uploaded: string | null = null;
    if (coverFile) {
      let image: CompressedImage;
      try {
        image = await compressImage(coverFile, COVER_PRESET);
      } catch {
        setBusy(false);
        toast.error("Não foi possível ler a imagem de capa. Tente outro arquivo.");
        return;
      }
      const path = `${parsed.data.slug}-${Date.now()}.${image.extension}`;
      const { error: uploadError } = await supabase.storage.from(COVER_BUCKET).upload(path, image.blob, { contentType: image.type, cacheControl: "31536000" });
      if (uploadError) {
        setBusy(false);
        toast.error("Não foi possível enviar a imagem de capa. Tente novamente.");
        return;
      }
      uploaded = path;
      coverPath = path;
    }

    const data: Partial<typeof parsed.data> = { ...parsed.data };
    if (!hasEnglish) for (const key of EN_KEYS) delete data[key];
    const payload = { ...data, cover_path: coverPath };
    const { error } = course
      ? await supabase.from("courses").update(payload).eq("id", course.id)
      : await supabase.from("courses").insert(payload);
    setBusy(false);
    if (error) {
      // nao deixa arquivo orfao quando o cadastro falha
      if (uploaded) await supabase.storage.from(COVER_BUCKET).remove([uploaded]);
      toast.error(dbErrorMessage(error, { unique: "Já existe um treinamento com este identificador." }));
      return;
    }
    if (previousCover && previousCover !== coverPath) await supabase.storage.from(COVER_BUCKET).remove([previousCover]);
    toast.success(course ? "Treinamento atualizado." : "Treinamento cadastrado.");
    onSaved();
  }

  return (
    <Modal
      wide
      title={course ? "Editar treinamento" : "Novo treinamento"}
      description="Conteúdo programático e carga horária aparecem no certificado."
      onClose={onClose}
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <Field label="Nome do treinamento" error={errors.name}>
          {(p) => (
            <input
              {...p}
              className={inputClass}
              value={values.name}
              onChange={(e) => {
                set("name", e.target.value);
                if (!slugTouched) set("slug", slugify(e.target.value));
              }}
              placeholder="Ex.: NR-35 Trabalho em Altura"
            />
          )}
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Categoria" error={errors.category}>
            {(p) => (
              <select {...p} className={inputClass} value={values.category} onChange={(e) => set("category", e.target.value as CourseCategory)}>
                <option value="nr">Norma Regulamentadora</option>
                <option value="profissionalizante">Profissionalizante</option>
                <option value="parceria">Parceria (não emite certificado)</option>
              </select>
            )}
          </Field>
          <Field label="Modalidade" error={errors.modality}>
            {(p) => (
              <select {...p} className={inputClass} value={values.modality} onChange={(e) => set("modality", e.target.value as FormState["modality"])}>
                {Object.entries(modalityLabel).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>

        {values.category === "nr" && (
          <Field label="Código da NR" error={errors.nr_code} hint="Formato NR-35.">
            {(p) => <input {...p} className={inputClass} value={values.nr_code} onChange={(e) => set("nr_code", e.target.value)} placeholder="NR-35" />}
          </Field>
        )}

        {values.category === "parceria" && (
          <p className="rounded-btn-admin bg-canvas p-3 text-xs text-muted">
            Cursos em parceria aparecem no cadastro, mas o sistema não emite certificado para eles.
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Carga horária teórica (horas)" error={errors.theory_hours}>
            {(p) => (
              <input {...p} type="number" min={0} step={1} inputMode="numeric" className={inputClass} value={values.theory_hours} onChange={(e) => set("theory_hours", e.target.value)} />
            )}
          </Field>
          <Field label="Carga horária prática (horas)" error={errors.practice_hours}>
            {(p) => (
              <input {...p} type="number" min={0} step={1} inputMode="numeric" className={inputClass} value={values.practice_hours} onChange={(e) => set("practice_hours", e.target.value)} />
            )}
          </Field>
          <Field label="Carga horária (horas)" error={errors.workload_hours} hint="Soma automática da teórica e da prática. Confirme com a Olimach antes de publicar.">
            {(p) => <input {...p} type="number" readOnly tabIndex={-1} className={`${inputClass} bg-canvas`} value={Number.isNaN(totalHours) ? "" : totalHours} />}
          </Field>
          <Field label="Validade do certificado (meses)" error={errors.validity_months} hint="Deixe vazio para certificado sem validade.">
            {(p) => (
              <input {...p} type="number" min={1} step={1} inputMode="numeric" className={inputClass} value={values.validity_months} onChange={(e) => set("validity_months", e.target.value)} />
            )}
          </Field>
        </div>

        <Field
          label="Identificador (slug)"
          error={errors.slug}
          hint={course ? "O identificador não muda depois de criado." : "Gerado a partir do nome. Usado em endereços e no seed."}
        >
          {(p) => (
            <input
              {...p}
              className={inputClass}
              value={values.slug}
              disabled={Boolean(course)}
              onChange={(e) => {
                setSlugTouched(true);
                set("slug", e.target.value);
              }}
            />
          )}
        </Field>

        <Field label="Descrição do treinamento" error={errors.description} hint={`Exibida na página inicial do site. ${values.description.length}/1000 caracteres.`}>
          {(p) => (
            <textarea
              {...p}
              rows={4}
              maxLength={1000}
              className={cn(inputClass, "resize-y")}
              value={values.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder="Resumo do que o aluno aprende e a quem o treinamento se destina."
            />
          )}
        </Field>

        <Field label="Imagem de capa" error={errors.cover} hint="PNG, JPG ou WebP, até 15 MB. Proporção sugerida 16:9 (ex.: 1280 x 720). A imagem é reduzida e otimizada antes do envio. Aparece no card do site.">
          {(p) => (
            <div className="flex items-center gap-4">
              <div className="grid h-[88px] w-40 shrink-0 place-items-center overflow-hidden rounded-[10px] border border-dashed border-line bg-canvas text-muted">
                {currentCover ? <img src={currentCover} alt="Pré-visualização da capa" className="h-full w-full object-cover" /> : <ImagePlus size={24} aria-hidden />}
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  {...p}
                  ref={fileInput}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    pickCover(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <Button variant="secondary" onClick={() => fileInput.current?.click()} disabled={busy}>
                  {currentCover ? "Trocar imagem" : "Enviar imagem"}
                </Button>
                {currentCover && (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setCoverFile(null);
                      setRemoveCover(true);
                    }}
                    disabled={busy}
                  >
                    Remover
                  </Button>
                )}
              </div>
            </div>
          )}
        </Field>

        <Field label="Conteúdo programático" error={errors.syllabus} hint="Impresso na frente do certificado; se não couber, continua na segunda página. A formatação (negrito, cores, realce, listas, alinhamento) sai no PDF.">
          {(p) => <RichTextEditor {...p} minHeight={180} value={values.syllabus} onChange={(html) => set("syllabus", html)} />}
        </Field>
        <Field
          label="Referência técnica"
          error={errors.technical_reference}
          hint={`Normas e padrões em que o treinamento se baseia (ex.: NR 06, NR 18, NR 35). ${values.technical_reference.length}/1000 caracteres, contando a formatação.`}
        >
          {(p) => <RichTextEditor {...p} minHeight={72} value={values.technical_reference} onChange={(html) => set("technical_reference", html)} />}
        </Field>

        {hasEnglish ? (
          <fieldset className="space-y-4 rounded-xl border border-line p-4">
            <legend className="flex items-center gap-1.5 px-1.5 text-sm font-semibold text-navy-900">
              <Languages size={15} aria-hidden /> Versão em inglês (certificado bilíngue)
            </legend>
            <p className="-mt-1 text-xs text-muted">Opcional. Cada campo vazio sai em português no certificado.</p>
            <Field label="Nome do treinamento em inglês" error={errors.name_en}>
              {(p) => <input {...p} className={inputClass} maxLength={200} value={values.name_en} onChange={(e) => set("name_en", e.target.value)} placeholder="Ex.: NR-35 Work at Height" />}
            </Field>
            <Field label="Conteúdo programático em inglês" error={errors.syllabus_en} hint="Impresso em página própria, depois do conteúdo em português.">
              {(p) => <RichTextEditor {...p} minHeight={140} value={values.syllabus_en} onChange={(html) => set("syllabus_en", html)} />}
            </Field>
            <Field label="Referência técnica em inglês" error={errors.technical_reference_en} hint={`${values.technical_reference_en.length}/1000 caracteres, contando a formatação.`}>
              {(p) => <RichTextEditor {...p} minHeight={72} value={values.technical_reference_en} onChange={(html) => set("technical_reference_en", html)} />}
            </Field>
          </fieldset>
        ) : (
          <p className="rounded-btn-admin bg-canvas p-3 text-xs text-muted">
            Campos em inglês indisponíveis: aplique a migração 20261112000025_english_fields.sql no Supabase.
          </p>
        )}

        <label className="flex items-center gap-2.5 text-sm text-ink">
          <input type="checkbox" className="h-4 w-4 accent-[#0B1F4D]" checked={values.active} onChange={(e) => set("active", e.target.checked)} />
          Treinamento ativo (disponível para novas turmas)
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Salvando..." : "Salvar"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

type Filter = "all" | CourseCategory;

export function Courses() {
  const { profile } = useAuth();
  const toast = useToast();
  const isAdmin = isAdminRole(profile?.role);
  const [rows, setRows] = useState<CourseRow[]>([]);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [error, setError] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<CourseRow | "new" | null>(null);
  const [removing, setRemoving] = useState<CourseRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [hasEnglish, setHasEnglish] = useState(true);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    if (!supabase) return;
    const query = (columns: string) => supabase!.from("courses").select(columns).order("name");
    let result = await query(`${BASE_COLUMNS}, ${EN_COLUMNS}`);
    // 42703 = coluna inexistente: migracao dos campos em ingles ainda nao aplicada.
    const english = result.error?.code !== "42703";
    if (!english) result = await query(BASE_COLUMNS);
    setHasEnglish(english);
    if (result.error) setError(true);
    else {
      setError(false);
      setRows((result.data as unknown as CourseRow[]).map((c) => ({ ...c, name_en: c.name_en ?? "", syllabus_en: c.syllabus_en ?? "", technical_reference_en: c.technical_reference_en ?? "" })));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((c) => (filter === "all" || c.category === filter) && (!q || `${c.name} ${c.nr_code ?? ""}`.toLowerCase().includes(q)));
  }, [rows, query, filter]);

  async function toggleActive(course: CourseRow) {
    if (!supabase) return;
    const { error: err } = await supabase.from("courses").update({ active: !course.active }).eq("id", course.id);
    if (err) toast.error(dbErrorMessage(err, {}));
    else {
      toast.success(course.active ? "Treinamento inativado." : "Treinamento ativado.");
      await load();
    }
  }

  async function remove(course: CourseRow) {
    if (!supabase) return;
    setBusy(true);
    const { error: err } = await supabase.from("courses").delete().eq("id", course.id);
    setBusy(false);
    if (err) {
      toast.error(
        dbErrorMessage(err, { inUse: "Este treinamento tem turmas cadastradas e não pode ser excluído. Inative-o para tirá-lo de uso." }),
      );
      return;
    }
    toast.success("Treinamento excluído.");
    setRemoving(null);
    await load();
  }

  const filters: Array<{ id: Filter; label: string }> = [
    { id: "all", label: "Todos" },
    { id: "nr", label: "NR" },
    { id: "profissionalizante", label: "Profissionalizantes" },
    { id: "parceria", label: "Parceria" },
  ];

  return (
    <div>
      <PageHeader
        title="Treinamentos"
        description="Catálogo de cursos da Olimach. Carga horária, validade e conteúdo programático alimentam o certificado."
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setExporting(true)} disabled={rows.length === 0}>
              <FileDown size={16} aria-hidden /> Exportar
            </Button>
            {isAdmin && (
              <Button onClick={() => setEditing("new")}>
                <Plus size={16} aria-hidden /> Novo treinamento
              </Button>
            )}
          </div>
        }
      />

      <div className="rounded-[15px] border border-line bg-surface p-4 shadow-sm md:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div role="group" aria-label="Filtrar por categoria" className="flex flex-wrap gap-1.5">
            {filters.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={cn("rounded-lg px-3 py-2 text-[11px]", filter === f.id ? "bg-[#f0f3f7] font-bold text-navy-900" : "text-muted hover:bg-canvas")}
              >
                {f.label}
              </button>
            ))}
          </div>
          <label className="flex h-9 items-center gap-2 rounded-[9px] border border-line px-2.5 text-muted">
            <Search size={15} aria-hidden />
            <span className="sr-only">Buscar treinamento</span>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar treinamento..." className="w-full min-w-0 bg-transparent text-xs text-ink outline-none placeholder:text-[#a1adc0] md:w-52" />
          </label>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left">
            <thead>
              <tr className="bg-canvas text-[10px] font-semibold text-[#253b57]">
                <th className="rounded-l-md border-y border-line px-2.5 py-3">Treinamento</th>
                <th className="border-y border-line px-2.5 py-3">Categoria</th>
                <th className="border-y border-line px-2.5 py-3">Carga horária</th>
                <th className="border-y border-line px-2.5 py-3">Modalidade</th>
                <th className="border-y border-line px-2.5 py-3">Validade</th>
                <th className="border-y border-line px-2.5 py-3">Situação</th>
                <th className="rounded-r-md border-y border-line px-2.5 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((c) => (
                <tr key={c.id} className="border-b border-line text-[11px] text-[#4b5b70]">
                  <td className="px-2.5 py-3">
                    <span className="flex items-center gap-3">
                      {coverUrl(c.cover_path) ? (
                        <img src={coverUrl(c.cover_path) ?? undefined} alt="" loading="lazy" className="h-9 w-14 shrink-0 rounded-md object-cover" />
                      ) : (
                        <span className="grid h-9 w-14 shrink-0 place-items-center rounded-md bg-canvas text-muted" aria-hidden>
                          <ImagePlus size={15} />
                        </span>
                      )}
                      <span>
                        <span className="block max-w-[260px] font-medium text-ink">{c.name}</span>
                        {c.nr_code && <span className="text-[10px] text-muted">{c.nr_code}</span>}
                      </span>
                    </span>
                  </td>
                  <td className="px-2.5 py-3">
                    <Badge tone={c.category === "parceria" ? "warning" : "neutral"}>{categoryLabel[c.category]}</Badge>
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-3">
                    {c.workload_hours} h
                    <span className="block text-[11px] text-muted">{c.theory_hours} h teórica · {c.practice_hours} h prática</span>
                  </td>
                  <td className="px-2.5 py-3">{modalityLabel[c.modality]}</td>
                  <td className="whitespace-nowrap px-2.5 py-3">{c.validity_months ? `${c.validity_months} meses` : "Sem validade"}</td>
                  <td className="px-2.5 py-3">
                    <Badge tone={c.active ? "success" : "neutral"}>{c.active ? "Ativo no site" : "Inativo"}</Badge>
                  </td>
                  <td className="px-2.5 py-3">
                    <div className="flex justify-end gap-1">
                      {isAdmin ? (
                        <>
                          <button type="button" onClick={() => setEditing(c)} aria-label={`Editar ${c.name}`} title="Editar" className="rounded p-1.5 text-[#678099] hover:bg-canvas hover:text-navy-900">
                            <Pencil size={16} aria-hidden />
                          </button>
                          <button type="button" onClick={() => void toggleActive(c)} aria-label={`${c.active ? "Inativar" : "Ativar"} ${c.name}`} title={c.active ? "Inativar" : "Ativar"} className="rounded p-1.5 text-[#678099] hover:bg-canvas hover:text-navy-900">
                            <Power size={16} aria-hidden />
                          </button>
                          <button type="button" onClick={() => setRemoving(c)} aria-label={`Excluir ${c.name}`} title="Excluir" className="rounded p-1.5 text-[#678099] hover:bg-canvas hover:text-danger">
                            <Trash2 size={16} aria-hidden />
                          </button>
                        </>
                      ) : (
                        <span className="text-[10px] text-muted">Somente leitura</span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {visible.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-xs text-muted">
                    {loading ? "Carregando treinamentos..." : error ? "Não foi possível carregar os treinamentos." : rows.length === 0 ? "Nenhum treinamento cadastrado ainda." : "Nenhum treinamento encontrado."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-[11px] text-muted">{visible.length} de {rows.length} treinamentos.{!isAdmin && " Somente administradores editam o catálogo."}</p>
      </div>

      {editing && (
        <CourseForm
          course={editing === "new" ? null : editing}
          existingSlugs={new Set(rows.map((r) => r.slug))}
          hasEnglish={hasEnglish}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
        />
      )}
      {exporting && <ExportDialog courses={rows} onClose={() => setExporting(false)} />}
      {removing && (
        <ConfirmDialog
          title="Excluir treinamento"
          message={
            <>
              Excluir <strong className="text-ink">{removing.name}</strong>? Esta ação não pode ser desfeita. Se houver turmas, prefira inativar o treinamento.
            </>
          }
          confirmLabel="Excluir"
          busy={busy}
          onConfirm={() => void remove(removing)}
          onClose={() => setRemoving(null)}
        />
      )}
    </div>
  );
}

/** Exporta todos os treinamentos cadastrados (ignora busca e filtro) em PDF ou planilha. */
function ExportDialog({ courses, onClose }: { courses: CourseRow[]; onClose: () => void }) {
  const toast = useToast();
  const { company } = useCompany();
  const [busy, setBusy] = useState<"pdf" | "xlsx" | null>(null);

  async function run(kind: "pdf" | "xlsx") {
    setBusy(kind);
    try {
      // pdf-lib e o gerador so carregam quando alguem exporta.
      const { buildCoursesPdf, buildCoursesXlsx, courseExportFileName } = await import("../lib/course-export");
      const bytes =
        kind === "pdf"
          ? await buildCoursesPdf({ companyName: company.legalName || company.name, logo: await loadLogo(company.logoUrl), courses })
          : buildCoursesXlsx(courses);
      downloadBlob(
        new Blob([bytes], { type: kind === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
        courseExportFileName(kind),
      );
      toast.success(kind === "pdf" ? "Catálogo em PDF baixado." : "Planilha baixada.");
      onClose();
    } catch {
      toast.error("Não foi possível gerar o arquivo. Tente novamente.");
    } finally {
      setBusy(null);
    }
  }

  const option = (kind: "pdf" | "xlsx", icon: ReactNode, title: string, description: string) => (
    <button
      type="button"
      disabled={busy !== null}
      onClick={() => void run(kind)}
      className="flex w-full items-start gap-3 rounded-xl border border-line p-4 text-left hover:border-brand-500 hover:bg-canvas disabled:opacity-60"
    >
      {icon}
      <span>
        <span className="block text-sm font-semibold text-navy-900">{busy === kind ? "Gerando arquivo..." : title}</span>
        <span className="mt-0.5 block text-xs text-muted">{description}</span>
      </span>
    </button>
  );

  return (
    <Modal title="Exportar treinamentos" description={`Todos os ${courses.length} treinamentos cadastrados, ativos e inativos, com todos os dados do cadastro.`} onClose={onClose}>
      <div className="space-y-3">
        {option("pdf", <FileDown size={20} className="mt-0.5 shrink-0 text-navy-900" aria-hidden />, "PDF", "Catálogo para leitura ou impressão, com conteúdo programático e referência técnica formatados.")}
        {option("xlsx", <FileSpreadsheet size={20} className="mt-0.5 shrink-0 text-navy-900" aria-hidden />, "Planilha (XLSX)", "Uma linha por treinamento e uma coluna por campo. Abre no Excel, Google Planilhas e Numbers.")}
      </div>
    </Modal>
  );
}
