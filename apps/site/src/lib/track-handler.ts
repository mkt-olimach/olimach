// Extensao .js de proposito: a Vercel compila a funcao sem empacotar, e o Node (ESM) exige a extensao.
import { classifyChannel, isBot, normalizeOrigem, parseTrackBody, readGeo, sanitizePath, saoPauloDay, visitorHash } from "./analytics-core.js";

export interface TrackEnv {
  supabaseUrl: string;
  anonKey: string;
  secret: string;
}

const MAX_BODY = 2048;

/** Registra um acesso. Responde 204 a todo POST: a contagem nunca gera erro para o visitante. */
export async function handleTrack(request: Request, env: TrackEnv | null, fetchImpl: typeof fetch = fetch): Promise<Response> {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  try {
    await record(request, env, fetchImpl);
  } catch (error) {
    console.error("track", error instanceof Error ? error.message : "erro");
  }
  return new Response(null, { status: 204 });
}

async function record(request: Request, env: TrackEnv | null, fetchImpl: typeof fetch): Promise<void> {
  if (!env) {
    console.error("track", "variaveis de ambiente ausentes");
    return;
  }
  const userAgent = request.headers.get("user-agent");
  const ip = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (!userAgent || isBot(userAgent) || !ip) return;

  const body = parseTrackBody(await readJson(request));
  if (!body) return;

  const origem = normalizeOrigem(body.origem ?? null);
  const referrer = body.referrer ?? null;
  const geo = readGeo(request.headers);
  const response = await fetchImpl(`${env.supabaseUrl}/rest/v1/rpc/record_site_event`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: env.anonKey, Authorization: `Bearer ${env.anonKey}` },
    body: JSON.stringify({
      p_secret: env.secret,
      p_event: body.event,
      p_path: sanitizePath(body.path),
      p_course_slug: body.course ?? null,
      p_channel: classifyChannel(origem, referrer, new URL(request.url).host),
      p_referrer_host: referrer,
      p_origem: origem,
      p_country: geo.country,
      p_region: geo.region,
      p_city: geo.city,
      p_visitor_hash: await visitorHash(ip, userAgent, saoPauloDay(new Date()), env.secret),
    }),
  });
  if (!response.ok) console.error("track", response.status, (await response.text()).slice(0, 300));
}

async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > MAX_BODY) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
