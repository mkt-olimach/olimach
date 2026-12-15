import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { captureOrigem, externalReferrerHost, sendEvent, startVisit, trackPageView, trackWhatsappClick } from "./track";

function fakeStorage() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

/** Elemento minimo: closest() devolve o link que envolve o alvo do clique. */
const clickInside = (href: string, dataset: Record<string, string> = {}) =>
  ({ closest: () => ({ href, dataset }) }) as unknown as EventTarget;

let beacon: ReturnType<typeof vi.fn>;
const sent = async () => Promise.all(beacon.mock.calls.map(async ([url, blob]) => ({ url, ...JSON.parse(await (blob as Blob).text()) })));

beforeEach(() => {
  vi.stubEnv("VITE_TRACK_IN_DEV", "1");
  beacon = vi.fn(() => true);
  vi.stubGlobal("navigator", { sendBeacon: beacon });
  vi.stubGlobal("window", { sessionStorage: fakeStorage() });
  vi.stubGlobal("location", { pathname: "/", search: "", host: "olimach.com.br" });
  vi.stubGlobal("document", { referrer: "https://www.google.com/" });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("envio de acessos pelo site", () => {
  it("captureOrigem guarda a campanha durante a visita", () => {
    const s = fakeStorage();
    expect(captureOrigem("", s)).toBeNull();
    expect(captureOrigem("?origem=QR", s)).toBe("qr");
    expect(captureOrigem("", s)).toBe("qr");
    expect(captureOrigem("?utm_source=Instagram", s)).toBe("instagram");
  });

  it("captureOrigem funciona com o armazenamento bloqueado", () => {
    const blocked = {
      getItem: () => {
        throw new Error("bloqueado");
      },
      setItem: () => {
        throw new Error("bloqueado");
      },
    };
    expect(captureOrigem("?origem=qr", blocked)).toBe("qr");
    expect(captureOrigem("", blocked)).toBeNull();
  });

  it("externalReferrerHost ignora o proprio site e valores vazios ou invalidos", () => {
    expect(externalReferrerHost("https://l.instagram.com/?u=x", "olimach.com.br")).toBe("l.instagram.com");
    expect(externalReferrerHost("https://olimach.com.br/x", "olimach.com.br")).toBeNull();
    expect(externalReferrerHost("", "olimach.com.br")).toBeNull();
    expect(externalReferrerHost("lixo", "olimach.com.br")).toBeNull();
  });

  it("visita e clique da mesma pessoa levam a mesma origem", async () => {
    vi.stubGlobal("location", { pathname: "/", search: "?origem=qr", host: "olimach.com.br" });
    trackPageView("/");
    trackWhatsappClick(clickInside("https://wa.me/5522?text=oi", { course: "nr-35" }));
    const visit = { url: "/api/track", path: "/", referrer: "www.google.com", origem: "qr" };
    expect(await sent()).toEqual([
      { ...visit, event: "page_view" },
      { ...visit, event: "whatsapp_click", course: "nr-35" },
    ]);
  });

  it("conta a visita e a campanha mesmo com o armazenamento do navegador bloqueado", async () => {
    vi.stubGlobal("window", {
      get sessionStorage() {
        throw new Error("SecurityError");
      },
    });
    vi.stubGlobal("location", { pathname: "/", search: "?origem=cartao", host: "olimach.com.br" });
    trackPageView("/");
    vi.stubGlobal("location", { pathname: "/validar", search: "", host: "olimach.com.br" });
    trackPageView("/validar");
    expect(await sent()).toMatchObject([
      { path: "/", origem: "cartao" },
      { path: "/validar", origem: "cartao" },
    ]);
  });

  it("/galeria so redireciona: conta uma visita e mantem a campanha", async () => {
    vi.stubGlobal("location", { pathname: "/galeria", search: "?origem=feira", host: "olimach.com.br" });
    startVisit();
    vi.stubGlobal("location", { pathname: "/", search: "", host: "olimach.com.br" });
    trackPageView("/galeria");
    trackPageView("/");
    expect(await sent()).toMatchObject([{ path: "/", origem: "feira" }]);
  });

  it("nao envia o codigo do certificado", async () => {
    trackPageView("/validar/AB12CD34EF");
    expect((await sent())[0]).toMatchObject({ path: "/validar/codigo" });
  });

  it("so conta links do WhatsApp", async () => {
    trackWhatsappClick(clickInside("https://olimach.com.br/validar"));
    trackWhatsappClick({ closest: () => null } as unknown as EventTarget);
    trackWhatsappClick(null);
    expect(beacon).not.toHaveBeenCalled();
    trackWhatsappClick(clickInside("https://wa.me/5522"));
    expect((await sent())[0]).toMatchObject({ event: "whatsapp_click", course: null });
  });

  it("nao lanca sem sendBeacon e sem rede", async () => {
    vi.stubGlobal("navigator", {});
    const offline = vi.fn(() => Promise.reject(new Error("sem rede")));
    vi.stubGlobal("fetch", offline);
    expect(() => sendEvent({ event: "page_view", path: "/" })).not.toThrow();
    await Promise.resolve();
    expect(offline).toHaveBeenCalledTimes(1);
  });

  it("fica desligado no desenvolvimento local", () => {
    vi.stubEnv("VITE_TRACK_IN_DEV", "");
    trackPageView("/");
    expect(beacon).not.toHaveBeenCalled();
  });
});
