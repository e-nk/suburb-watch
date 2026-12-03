import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { hrefWith, Segmented } from "@/components/segmented";
import { TimelineChart } from "@/components/timeline-chart";
import { YearBars } from "@/components/year-bars";
import { HoldingPanel } from "@/components/holding-panel";
import { MethodNote } from "@/components/method-note";
import { TimeCapsulePanel } from "@/components/time-capsule-panel";
import { WatchPanel } from "@/components/watch-panel";
import {
  getTimeline,
  type PropertyType,
  type Timeline,
  TimelineInvalid,
  TimelineNotFound,
} from "@/lib/api/timeline";
import type { View } from "@/lib/chart/timeline-data";
import { money, monthYear, pct } from "@/lib/format";

type Props = {
  params: Promise<{ name: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

/*
 * The suburb timeline: chart with draggable time capsule, holding costs, year-by-year returns.
 * Every view lives in the URL: ?type=unit, ?view=real, ?bought=2015-01.
 */
export default function SuburbPage(props: Props) {
  return (
    <main className="mx-auto w-full max-w-[1200px] px-6 py-16">
      <Suspense fallback={<p className="text-ink-muted">Loading suburb…</p>}>
        <SuburbContent {...props} />
      </Suspense>
    </main>
  );
}

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

async function SuburbContent({ params, searchParams }: Props) {
  const { name: raw } = await params;
  const sp = await searchParams;
  const name = decodeURIComponent(raw);
  const type: PropertyType = one(sp.type) === "unit" ? "unit" : "house";
  const bought = one(sp.bought);
  const view: View = one(sp.view) === "real" ? "real" : "nominal";

  // No month in the URL: default the time capsule to ten years ago, without writing it in.
    // Every suburb page is built per request (fresh data, today's date), never prerendered.
  await io();
  const wanted = bought ?? `${new Date().getFullYear() - 10}-01`;
  let t: Timeline;
  let notice: string | null = null;
  try {
    t = await getTimeline(name, { type, bought: wanted });
  } catch (e) {
    if (e instanceof TimelineNotFound) notFound();
    if (!(e instanceof TimelineInvalid)) throw e;
    // The month is before this suburb's data starts. Show the timeline without a capsule.
    t = await getTimeline(name, { type });
    notice = bought ? `No data for ${bought}. Pick a month on the chart.` : null;
  }

  const last = t.nominal[t.nominal.length - 1];
  // Defaults (house, nominal) are left out of the URL, so the plain link stays clean.
  const current = { type: one(sp.type), view: one(sp.view), bought };
  const link = (patch: Record<string, string | null>) =>
    hrefWith(`/suburbs/${encodeURIComponent(name)}`, current, patch);
  return (
    <article className="space-y-14">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="space-y-3">
          <h1 className="text-6xl font-semibold tracking-tight">{t.suburb}</h1>
          <p className="tabular font-mono text-sm text-ink-muted">
            {type === "house" ? "Houses" : "Units"} {money(last.value)} · ×{t.growth.multiple} since{" "}
            {monthYear(t.nominal[0].date)}, {pct(t.growth.cagr_nominal_pct, 1)} a year ·{" "}
            {pct(t.growth.cagr_real_pct, 1)} after inflation
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            label="Property type"
            options={[
              { label: "Houses", href: link({ type: null }), selected: type === "house" },
              { label: "Units", href: link({ type: "unit" }), selected: type === "unit" },
            ]}
          />
          <Segmented
            label="Price basis"
            options={[
              { label: "Nominal", href: link({ view: null }), selected: view === "nominal" },
              { label: "Real", href: link({ view: "real" }), selected: view === "real" },
            ]}
          />
          <a
            href="#watch"
            className="rounded-control bg-ink px-4 py-[9px] text-sm font-medium text-white hover:opacity-90"
          >
            Watch
          </a>
        </div>
      </header>

      <section className="-mx-6 border-y border-line bg-surface px-4 py-6 sm:mx-0 sm:rounded-panel sm:border sm:p-6 md:p-8">
        <p className="mb-4 text-sm text-ink-muted">
          {view === "real"
            ? "Median price in today's dollars, deflated by headline CPI. Shaded: periods of rising rates."
            : "Median price, month end. Shaded: periods of rising rates. Dashed: the next 12 months, forecast low to high."}
        </p>
        <TimelineChart t={t} view={view} bought={t.capsule?.bought ?? null} />
      </section>

      <div className="grid gap-12 md:grid-cols-2">
        <div className="border-t-2 border-ink pt-5">
          {notice && <p className="mb-3 text-sm text-loss">{notice}</p>}
          {t.capsule ? (
            <TimeCapsulePanel c={t.capsule} type={type} view={view} />
          ) : (
            <p className="text-sm text-ink-muted">Click the chart to pick a purchase month.</p>
          )}
        </div>
        <div className="border-t-2 border-ink pt-5">
          <HoldingPanel t={t} />
        </div>
      </div>

      <YearBars t={t} view={view} />
      <WatchPanel suburb={t.suburb} />
      <MethodNote t={t} />
    </article>
  );
}
