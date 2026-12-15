import { afterEach, describe, expect, it, vi } from "vitest";
import { handleTrack } from "./track-handler";

const ENV = { supabaseUrl: "https://projeto.supabase.co", anonKey: "anon", secret: "s".repeat(40) };
const CHROME = "Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/130 Safari/537.36";
const IP = "200.1.2.3";

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request("https://olimach.com.br/api/track", {
    method: "POST",
    headers: {
      "user-agent": CHROME,
      "x-real-ip": IP,
      "x-vercel-ip-country": "BR",
      "x-vercel-ip-country-region": "RJ",
      "x-vercel-ip-city": "Maca%C3%A9",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const okFetch = () => vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));
const view = { event: "page_view", path: "/validar/AB12CD34EF", referrer: "www.google.com" };

afterEach(() => vi.restoreAllMocks());

describe("funcao /api/track", () => {
  it("grava a visita sem codigo de certificado e sem IP", async () => {
    const send = okFetch();
    expect((await handleTrack(post(view), ENV, send)).status).toBe(204);
    expect(send).toHaveBeenCalledTimes(1);
    const [url, init] = send.mock.calls[0]!;
    expect(url).toBe("https://projeto.supabase.co/rest/v1/rpc/record_site_event");
    const text = String(init?.body);
    expect(text).not.toContain(IP);
    expect(text).not.toContain("AB12CD34EF");
    expect(JSON.parse(text)).toEqual({
      p_secret: ENV.secret,
      p_event: "page_view",
      p_path: "/validar/codigo",
      p_course_slug: null,
      p_channel: "Google",
      p_referrer_host: "www.google.com",
      p_origem: null,
      p_country: "BR",
      p_region: "RJ",
      p_city: "Macaé",
      p_visitor_hash: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
  });

  it("so aceita POST", async () => {
    expect((await handleTrack(new Request("https://olimach.com.br/api/track"), ENV, okFetch())).status).toBe(405);
  });

  it("descarta robo, corpo invalido, corpo grande, sem IP e sem configuracao", async () => {
    const send = okFetch();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const cases: Array<[Request, typeof ENV | null]> = [
      [post(view, { "user-agent": "Googlebot/2.1" }), ENV],
      [post("nao e json"), ENV],
      [post({ event: "hack", path: "/" }), ENV],
      [post({ ...view, lixo: "x".repeat(3000) }), ENV],
      [post(view, { "x-real-ip": "" }), ENV],
      [post(view), null],
    ];
    for (const [request, env] of cases) expect((await handleTrack(request, env, send)).status).toBe(204);
    expect(send).not.toHaveBeenCalled();
  });

  it("falha do Supabase fica no log e nao derruba a resposta", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const refused = vi.fn<typeof fetch>(async () => new Response('{"message":"forbidden"}', { status: 401 }));
    expect((await handleTrack(post(view), ENV, refused)).status).toBe(204);
    expect(log.mock.calls[0]!.join(" ")).toContain("401");
    const offline = vi.fn<typeof fetch>(async () => {
      throw new Error("sem rede");
    });
    expect((await handleTrack(post(view), ENV, offline)).status).toBe(204);
    expect(log).toHaveBeenCalledTimes(2);
  });
});
