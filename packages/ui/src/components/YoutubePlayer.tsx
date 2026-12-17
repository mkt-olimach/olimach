import { Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const ENDED = 0;

const send = (frame: HTMLIFrameElement | null, origin: string, message: object) =>
  frame?.contentWindow?.postMessage(JSON.stringify({ id: 1, channel: "widget", ...message }), origin);

/** Player do YouTube em 16:9. Conversa com o iframe por postMessage, sem carregar script externo. */
export function YoutubePlayer({
  src,
  soundSrc,
  title,
  repeat,
}: {
  src: string;
  /** Endereco com som, carregado quando o visitante clica em "Ativar som". Sem ele, o botao nao aparece. */
  soundSrc?: string;
  title: string;
  /** Recomeca ao terminar, respeitando o trecho escolhido (o loop do proprio YouTube ignora inicio e fim). */
  repeat?: { videoId: string; start: number; end: number | null };
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [sound, setSound] = useState(false);
  const current = sound && soundSrc ? soundSrc : src;
  const origin = new URL(current).origin;

  useEffect(() => setSound(false), [src]);

  const { videoId, start, end } = repeat ?? {};
  useEffect(() => {
    if (!videoId) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== frame.current?.contentWindow || typeof event.data !== "string") return;
      let state: unknown;
      try {
        const data = JSON.parse(event.data) as { event?: string; info?: { playerState?: number } | number | null };
        state = data.event === "onStateChange" ? data.info : undefined;
      } catch {
        return;
      }
      if (state !== ENDED) return;
      send(frame.current, origin, { event: "command", func: "loadVideoById", args: [{ videoId, startSeconds: start, ...(end ? { endSeconds: end } : {}) }] });
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [videoId, start, end, origin]);

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-card bg-black shadow-xl">
      <iframe
        key={current}
        ref={frame}
        src={current}
        title={title}
        onLoad={() => {
          send(frame.current, origin, { event: "listening" });
          send(frame.current, origin, { event: "command", func: "addEventListener", args: ["onStateChange"] });
        }}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        className="absolute inset-0 h-full w-full border-0"
      />
      {soundSrc && !sound && (
        <button
          type="button"
          onClick={() => setSound(true)}
          className="absolute right-3 top-3 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold text-navy-900 shadow-lg hover:bg-canvas"
        >
          <Volume2 size={16} aria-hidden /> Ativar som
        </button>
      )}
    </div>
  );
}
