import { handleTrack } from "../src/lib/track-handler.js";

/** Funcao da Vercel: POST /api/track. Outros metodos a propria Vercel responde com 405. */
export async function POST(request: Request): Promise<Response> {
  const { VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, TRACK_SECRET } = process.env;
  const env =
    VITE_SUPABASE_URL && VITE_SUPABASE_ANON_KEY && TRACK_SECRET
      ? { supabaseUrl: VITE_SUPABASE_URL.replace(/\/$/, ""), anonKey: VITE_SUPABASE_ANON_KEY, secret: TRACK_SECRET }
      : null;
  return handleTrack(request, env);
}
