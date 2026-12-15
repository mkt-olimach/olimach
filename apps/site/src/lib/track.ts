import { normalizeOrigem, sanitizePath } from "./analytics-core";
import type { TrackBody } from "./analytics-core";

const ORIGEM_KEY = "olimach.origem";

function origemParam(search: string): string | null {
  const params = new URLSearchParams(search);
  return params.get("origem") ?? params.get("utm_source");
}

/** Campanha do link (?origem=qr ou utm_source), lembrada so ate a aba fechar. */
export function captureOrigem(search: string, storage: Pick<Storage, "getItem" | "setItem">): string | null {
  const origem = normalizeOrigem(origemParam(search));
  try {
    if (!origem) return storage.getItem(ORIGEM_KEY);
    storage.setItem(ORIGEM_KEY, origem);
  } catch {
    // armazenamento bloqueado pelo navegador: vale so para esta pagina
  }
  return origem;
}

export function externalReferrerHost(referrer: string, siteHost: string): string | null {
  try {
    const { host } = new URL(referrer);
    return host && host !== siteHost ? host : null;
  } catch {
    return null;
  }
}

/** Envia em segundo plano. Nunca lanca: a contagem nao pode atrapalhar o site. */
export function sendEvent(body: TrackBody): void {
  // O "vite dev" nao serve /api.
  if (import.meta.env.DEV && import.meta.env.VITE_TRACK_IN_DEV !== "1") return;
  try {
    const json = JSON.stringify(body);
    if (navigator.sendBeacon?.("/api/track", new Blob([json], { type: "application/json" }))) return;
    void fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: json, keepalive: true }).catch(() => {});
  } catch {
    // sem contagem, sem efeito para o visitante
  }
}

// Copia em memoria: vale quando o navegador bloqueia o armazenamento.
let visitOrigem: string | null = null;

function currentOrigem(): string | null {
  try {
    visitOrigem = captureOrigem(location.search, window.sessionStorage) ?? visitOrigem;
  } catch {
    // o proprio acesso a window.sessionStorage pode lancar
    visitOrigem = normalizeOrigem(origemParam(location.search)) ?? visitOrigem;
  }
  return visitOrigem;
}

/** Chamar antes de renderizar: um redirecionamento de rota descarta a query com a campanha. */
export function startVisit(): void {
  currentOrigem();
}

function send(event: TrackBody["event"], path: string, course?: string | null): void {
  sendEvent({
    event,
    path: sanitizePath(path),
    course,
    // A origem vai em todos os eventos da visita, para o clique no WhatsApp cair no mesmo canal.
    referrer: externalReferrerHost(document.referrer, location.host),
    origem: currentOrigem(),
  });
}

export function trackPageView(pathname: string): void {
  // /galeria so redireciona para /#galeria, que ja conta.
  if (pathname !== "/galeria") send("page_view", pathname);
}

/** Recebe o alvo de qualquer clique da pagina; so conta links do WhatsApp. */
export function trackWhatsappClick(target: EventTarget | null): void {
  const link = (target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]");
  if (!link || !/^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(link.href)) return;
  send("whatsapp_click", location.pathname, link.dataset.course ?? null);
}
