import { normalizeOrigem, sanitizePath } from "./analytics-core";
import type { TrackBody } from "./analytics-core";

const ORIGEM_KEY = "olimach.origem";

/** Campanha do link (?origem=qr ou utm_source), lembrada so ate a aba fechar. */
export function captureOrigem(search: string, storage: Pick<Storage, "getItem" | "setItem">): string | null {
  const params = new URLSearchParams(search);
  const origem = normalizeOrigem(params.get("origem") ?? params.get("utm_source"));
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

function send(event: TrackBody["event"], path: string, course?: string | null): void {
  try {
    sendEvent({
      event,
      path: sanitizePath(path),
      course,
      // A origem vai em todos os eventos da visita, para o clique no WhatsApp cair no mesmo canal.
      referrer: externalReferrerHost(document.referrer, location.host),
      origem: captureOrigem(location.search, window.sessionStorage),
    });
  } catch {
    // window.sessionStorage pode lancar com cookies bloqueados
  }
}

export function trackPageView(pathname: string): void {
  send("page_view", pathname);
}

/** Recebe o alvo de qualquer clique da pagina; so conta links do WhatsApp. */
export function trackWhatsappClick(target: EventTarget | null): void {
  const link = (target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]");
  if (!link || !/^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(link.href)) return;
  send("whatsapp_click", location.pathname, link.dataset.course ?? null);
}
