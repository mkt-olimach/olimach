import { DEFAULT_PORTFOLIO, formatSeconds, parseSeconds, parseYoutubeUrl, youtubeEmbedUrl } from "@olimach/schemas";
import type { PortfolioVideo } from "@olimach/schemas";
import { Badge, Button, YoutubePlayer } from "@olimach/ui";
import { ExternalLink } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { PortfolioTextsForm } from "../components/PortfolioTextsForm";
import { Field, PageHeader, dbErrorMessage, inputClass } from "../components/ui";
import { isAdminRole, useAuth } from "../lib/auth";
import { SITE_URL } from "../lib/site-url";
import { supabase } from "../lib/supabase";
import { useToast } from "../lib/toast";

const COLUMNS = "youtube_id, title, sound, autoplay, loop, controls, start_seconds, end_seconds, active";
type Row = PortfolioVideo & { active: boolean };

interface Values {
  url: string;
  title: string;
  start: string;
  end: string;
  sound: boolean;
  autoplay: boolean;
  loop: boolean;
  controls: boolean;
  active: boolean;
}

function toValues(row: Row): Values {
  const { youtube_id, title, start_seconds, end_seconds, sound, autoplay, loop, controls, active } = row;
  return {
    url: youtube_id ? `https://www.youtube.com/watch?v=${youtube_id}` : "",
    title,
    start: start_seconds ? formatSeconds(start_seconds) : "",
    end: formatSeconds(end_seconds),
    sound,
    autoplay,
    loop,
    controls,
    active,
  };
}

const BLANK = toValues({ ...DEFAULT_PORTFOLIO, active: true });
const MAX_SECONDS = 86400;

function validate(values: Values): { errors: Partial<Record<"url" | "start" | "end", string>>; video: PortfolioVideo | null } {
  const errors: Partial<Record<"url" | "start" | "end", string>> = {};
  const parsed = parseYoutubeUrl(values.url);
  const start = parseSeconds(values.start);
  const end = parseSeconds(values.end);
  if (!parsed) errors.url = "Cole o link de um vídeo do YouTube.";
  if (start === undefined || (start ?? 0) > MAX_SECONDS) errors.start = "Use minutos:segundos, ex.: 1:30.";
  if (end === undefined || (end ?? 0) > MAX_SECONDS) errors.end = "Use minutos:segundos, ex.: 1:30.";
  else if (end !== null && end <= (start ?? 0)) errors.end = "O fim deve ser depois do início.";
  if (!parsed || Object.keys(errors).length > 0) return { errors, video: null };
  const { title, sound, autoplay, loop, controls } = values;
  return { errors, video: { youtube_id: parsed.id, title: title.trim(), sound, autoplay, loop, controls, start_seconds: start ?? 0, end_seconds: end ?? null } };
}

/** Modulo Portfolio (administradores): video e textos da pagina /apresentacao do site. */
export function Portfolio() {
  const { profile, loading } = useAuth();
  const toast = useToast();
  const [values, setValues] = useState<Values>(BLANK);
  const [saved, setSaved] = useState<Row | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const isAdmin = isAdminRole(profile?.role);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from("portfolio_settings").select(COLUMNS).maybeSingle();
    if (error) return setStatus("error");
    const row = data as unknown as Row | null;
    setSaved(row);
    setValues(row ? toValues(row) : BLANK);
    setStatus("ready");
  }, []);

  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, load]);

  // O perfil chega depois da sessao: sem esperar, recarregar a pagina mandaria o administrador para o inicio.
  if (loading || !profile) return null;
  if (!isAdmin) return <Navigate to="/" replace />;

  const { errors, video } = validate(values);
  const set = (patch: Partial<Values>) => setValues((v) => ({ ...v, ...patch }));
  // Enquanto digita, so aponta erro no que ja foi preenchido.
  const shown = (key: "url" | "start" | "end") => (submitted || values[key].trim() ? errors[key] : undefined);
  const soundAfterClick = values.autoplay && values.sound;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!supabase || !video) return;
    setBusy(true);
    const { error } = await supabase
      .from("portfolio_settings")
      .upsert({ singleton: true, ...video, active: values.active, updated_at: new Date().toISOString() });
    setBusy(false);
    if (error) return void toast.error(dbErrorMessage(error, {}));
    setSubmitted(false);
    toast.success(values.active ? "Vídeo salvo. Já aparece na apresentação." : "Vídeo salvo, sem aparecer na apresentação.");
    await load();
  }

  const toggle = (key: "sound" | "autoplay" | "loop" | "controls" | "active", label: string, hint: string) => (
    <label className="flex cursor-pointer items-start gap-3 rounded-btn-admin border border-line p-3 hover:bg-canvas">
      <input type="checkbox" checked={values[key]} onChange={(e) => set({ [key]: e.target.checked })} className="mt-0.5 h-4 w-4 shrink-0 accent-navy-900" />
      <span>
        <span className="block text-sm font-semibold text-navy-900">{label}</span>
        <span className="mt-0.5 block text-xs text-muted">{hint}</span>
      </span>
    </label>
  );

  return (
    <div>
      <PageHeader
        title="Portfólio"
        description="Vídeo e textos da apresentação comercial do site."
        action={<Badge tone={saved?.active ? "success" : "warning"}>{saved?.active ? "Vídeo no ar" : "Sem vídeo no ar"}</Badge>}
      />
      {status === "loading" && <p className="text-sm text-muted">Carregando...</p>}
      {status === "error" && (
        <p role="alert" className="text-sm text-danger">
          Não foi possível carregar o Portfólio. Verifique se a migração 28 foi aplicada no Supabase.
        </p>
      )}
      {status === "ready" && (
        <form onSubmit={onSubmit} noValidate className="grid items-start gap-5 xl:grid-cols-2">
          <section className="space-y-4 rounded-[15px] border border-line bg-surface p-5 shadow-sm">
            <Field label="Link do vídeo no YouTube" error={shown("url")} hint="O vídeo precisa ser público ou não listado.">
              {(p) => (
                <input
                  {...p}
                  type="url"
                  inputMode="url"
                  autoComplete="off"
                  maxLength={300}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className={inputClass}
                  value={values.url}
                  onChange={(e) => {
                    // Link copiado com tempo (t=90) ja preenche o inicio.
                    const start = parseYoutubeUrl(e.target.value)?.start;
                    set({ url: e.target.value, ...(start ? { start: formatSeconds(start) } : {}) });
                  }}
                />
              )}
            </Field>
            <Field label="Título do vídeo" hint="Opcional. Lido por leitores de tela, não aparece na página.">
              {(p) => <input {...p} autoComplete="off" maxLength={120} className={inputClass} value={values.title} onChange={(e) => set({ title: e.target.value })} />}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Iniciar em" error={shown("start")} hint="Vazio: do começo.">
                {(p) => <input {...p} autoComplete="off" maxLength={8} placeholder="0:00" className={inputClass} value={values.start} onChange={(e) => set({ start: e.target.value })} />}
              </Field>
              <Field label="Terminar em" error={shown("end")} hint="Vazio: até o fim.">
                {(p) => <input {...p} autoComplete="off" maxLength={8} placeholder="1:30" className={inputClass} value={values.end} onChange={(e) => set({ end: e.target.value })} />}
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {toggle("autoplay", "Iniciar sozinho", "Começa quando a página abre.")}
              {toggle("sound", "Com som", "Desmarcado, toca sem som.")}
              {toggle("loop", "Repetir", "Recomeça quando termina.")}
              {toggle("controls", "Mostrar controles", "Pausa, volume e tela cheia.")}
            </div>
            {soundAfterClick && (
              <p className="rounded-btn-admin bg-warning/15 p-3 text-xs text-ink">
                Os navegadores não deixam um vídeo começar sozinho com som. Ele vai começar mudo, com um botão "Ativar som" para o visitante.
              </p>
            )}
            {toggle("active", "Exibir na apresentação", "Desmarcado, o vídeo sai da página e a configuração fica guardada.")}
            <div className="flex flex-wrap items-center gap-4">
              <Button type="submit" disabled={busy}>
                {busy ? "Salvando..." : "Salvar vídeo"}
              </Button>
              <a href={`${SITE_URL}/apresentacao`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-900 hover:underline">
                Abrir a apresentação <ExternalLink size={14} aria-hidden />
              </a>
            </div>
          </section>
          <section className="rounded-[15px] border border-line bg-surface p-5 shadow-sm">
            <h2 className="mb-4 text-base text-navy-900">Pré-visualização</h2>
            {video ? (
              <YoutubePlayer
                src={youtubeEmbedUrl(video)}
                soundSrc={soundAfterClick ? youtubeEmbedUrl(video, { withSound: true }) : undefined}
                title={video.title || "Pré-visualização do vídeo"}
                repeat={video.loop ? { videoId: video.youtube_id, start: video.start_seconds, end: video.end_seconds } : undefined}
              />
            ) : (
              <p className="grid aspect-video place-items-center rounded-card bg-canvas p-6 text-center text-sm text-muted">Cole um link do YouTube para ver o vídeo aqui.</p>
            )}
          </section>
        </form>
      )}
      <PortfolioTextsForm />
    </div>
  );
}
