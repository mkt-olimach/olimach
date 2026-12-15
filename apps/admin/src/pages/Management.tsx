import { cn } from "@olimach/ui";
import { Eye, MessageCircle, MousePointerClick, UsersRound } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { PageHeader, inputClass } from "../components/ui";
import { isAdminRole, useAuth } from "../lib/auth";
import { clickRate, fetchAnalytics, pageLabel, percentLabel, rangeError, rangeForPreset } from "../lib/site-analytics";
import type { AnalyticsSummary, Preset } from "../lib/site-analytics";

const PRESETS: Preset[] = [7, 30, 90];
const number = (value: number) => value.toLocaleString("pt-BR");
const shortDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

function Metric({ icon: Icon, value, label }: { icon: LucideIcon; value: string; label: string }) {
  return (
    <div className="flex min-h-[90px] items-center gap-3.5 rounded-[14px] border border-line bg-surface p-4 shadow-sm">
      <span className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-[13px] bg-canvas text-navy-900">
        <Icon size={22} aria-hidden />
      </span>
      <div>
        <p className="font-heading text-2xl font-extrabold leading-tight text-navy-900">{value}</p>
        <p className="mt-1 text-xs text-muted">{label}</p>
      </div>
    </div>
  );
}

function Card({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rounded-[15px] border border-line bg-surface p-5 shadow-sm">
      <h2 className="text-base">{title}</h2>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
      {children}
    </section>
  );
}

interface Bar {
  key: string;
  label: string;
  value: number;
  detail?: string;
}

function BarList({ items, empty }: { items: Bar[]; empty: string }) {
  if (items.length === 0) return <p className="py-6 text-center text-xs text-muted">{empty}</p>;
  const max = Math.max(...items.map((item) => item.value));
  return (
    <ul className="mt-4 space-y-3 text-sm">
      {items.map((item) => (
        <li key={item.key}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-ink" title={item.label}>
              {item.label}
            </span>
            <span className="shrink-0 font-semibold text-navy-900">
              {number(item.value)}
              {item.detail && <span className="ml-1.5 text-xs font-normal text-muted">{item.detail}</span>}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-canvas" aria-hidden>
            <div className="h-full rounded-full bg-orange-500" style={{ width: `${(item.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function DailyChart({ daily }: { daily: AnalyticsSummary["daily"] }) {
  const max = Math.max(1, ...daily.map((d) => d.visitors));
  const peak = daily.reduce((best, d) => (d.visitors > best.visitors ? d : best));
  const first = daily[0]!;
  const last = daily[daily.length - 1]!;
  return (
    <>
      <div
        className={cn("mt-5 flex h-44 items-end", daily.length > 31 ? "gap-px" : "gap-1")}
        role="img"
        aria-label={`Visitantes por dia de ${shortDay(first.day)} a ${shortDay(last.day)}. Maior dia: ${shortDay(peak.day)}, com ${peak.visitors}.`}
      >
        {daily.map((d) => (
          <div
            key={d.day}
            className="flex h-full min-w-0 flex-1 items-end hover:bg-canvas"
            title={`${shortDay(d.day)}: ${number(d.visitors)} visitantes, ${number(d.views)} visualizações`}
          >
            <div className="w-full rounded-t bg-orange-500" style={{ height: `${(d.visitors / max) * 100}%`, minHeight: d.visitors ? 3 : 0 }} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between border-t border-line pt-2 text-[11px] text-muted">
        <span>{shortDay(first.day)}</span>
        <span>
          Maior dia: {shortDay(peak.day)}, {number(peak.visitors)} visitantes
        </span>
        <span>{shortDay(last.day)}</span>
      </div>
    </>
  );
}

function Summary({ data }: { data: AnalyticsSummary }) {
  const { totals } = data;
  if (totals.views === 0 && totals.whatsapp_clicks === 0) {
    return <p className="rounded-[15px] border border-line bg-surface py-14 text-center text-sm text-muted">Ainda não há acessos neste período.</p>;
  }
  return (
    <div className="space-y-5">
      <section aria-label="Números do período" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={UsersRound} value={number(totals.visitors)} label="Visitantes" />
        <Metric icon={Eye} value={number(totals.views)} label="Visualizações de página" />
        <Metric icon={MessageCircle} value={number(totals.whatsapp_clicks)} label="Cliques no WhatsApp" />
        <Metric icon={MousePointerClick} value={percentLabel(clickRate(totals))} label="Visitantes que chamaram no WhatsApp" />
      </section>

      <Card title="Visitantes por dia">
        <DailyChart daily={data.daily} />
      </Card>

      <Card title="Cursos mais procurados" hint="Pessoas que clicaram no WhatsApp de cada curso.">
        <BarList
          items={data.courses.map((c) => ({ key: c.slug, label: c.name, value: c.visitors, detail: `${number(c.clicks)} ${c.clicks === 1 ? "clique" : "cliques"}` }))}
          empty="Nenhum curso recebeu cliques neste período."
        />
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="De onde vêm" hint="Visitantes por canal.">
          <BarList items={data.channels.map((c) => ({ key: c.channel, label: c.channel, value: c.visitors }))} empty="Sem dados de origem." />
        </Card>
        <Card title="Campanhas" hint="Links marcados com ?origem=, como o QR code do cartão.">
          <BarList items={data.campaigns.map((c) => ({ key: c.origem, label: c.origem, value: c.visitors }))} empty="Nenhum acesso por link marcado." />
        </Card>
        <Card title="Estados" hint="Localização aproximada dos visitantes.">
          <BarList items={data.regions.map((r) => ({ key: r.region, label: r.region, value: r.visitors }))} empty="Sem dados de região." />
        </Card>
        <Card title="Cidades" hint="As 10 com mais visitantes.">
          <BarList
            items={data.cities.map((c) => ({ key: `${c.city}-${c.region}`, label: c.region ? `${c.city}, ${c.region}` : c.city, value: c.visitors }))}
            empty="Sem dados de cidade."
          />
        </Card>
      </div>

      <Card title="Páginas mais vistas">
        <BarList items={data.pages.map((p) => ({ key: p.path, label: pageLabel(p.path), value: p.views }))} empty="Nenhuma página vista." />
      </Card>
    </div>
  );
}

export function Management() {
  const { profile } = useAuth();
  const isAdmin = isAdminRole(profile?.role);
  const [range, setRange] = useState(() => rangeForPreset(30, new Date()));
  const [preset, setPreset] = useState<Preset | null>(30);
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const invalid = rangeError(range.from, range.to);

  useEffect(() => {
    if (!isAdmin || invalid) return;
    let current = true;
    setData(null);
    setError(null);
    fetchAnalytics(range.from, range.to).then(
      (summary) => current && setData(summary),
      (cause: unknown) => current && setError(cause instanceof Error ? cause.message : "Não foi possível carregar os acessos."),
    );
    return () => {
      current = false;
    };
  }, [isAdmin, invalid, range.from, range.to]);

  // Ao recarregar a pagina, o perfil chega depois da sessao.
  if (!profile) return <p className="text-sm text-muted">Carregando...</p>;
  if (!isAdmin) return <Navigate to="/" replace />;

  const setDate = (key: "from" | "to", value: string) => {
    setPreset(null);
    setRange((r) => ({ ...r, [key]: value }));
  };

  return (
    <div>
      <PageHeader title="Gestão" description="Acessos ao site: quantas pessoas visitam, de onde vêm e quais cursos mais procuram." />

      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div className="flex gap-1 rounded-btn-admin border border-line bg-surface p-1" role="group" aria-label="Período">
          {PRESETS.map((days) => (
            <button
              key={days}
              type="button"
              aria-pressed={preset === days}
              onClick={() => {
                setPreset(days);
                setRange(rangeForPreset(days, new Date()));
              }}
              className={cn("rounded-lg px-3 py-2 text-xs font-semibold", preset === days ? "bg-navy-900 text-white" : "text-muted hover:bg-canvas")}
            >
              {days} dias
            </button>
          ))}
        </div>
        <label className="text-xs font-semibold text-navy-900">
          De
          <input type="date" value={range.from} max={range.to} onChange={(e) => setDate("from", e.target.value)} className={inputClass} />
        </label>
        <label className="text-xs font-semibold text-navy-900">
          Até
          <input type="date" value={range.to} min={range.from} onChange={(e) => setDate("to", e.target.value)} className={inputClass} />
        </label>
      </div>

      {invalid || error ? (
        <p role="alert" className="rounded-[15px] border border-line bg-surface p-5 text-sm text-danger">
          {invalid ?? error}
        </p>
      ) : data ? (
        <Summary data={data} />
      ) : (
        <p className="text-sm text-muted">Carregando...</p>
      )}

      <p className="mt-5 text-xs text-muted">
        O número de visitantes é uma estimativa: sem cookies, quem volta em outro dia conta de novo. Robôs conhecidos são filtrados.
      </p>
    </div>
  );
}
