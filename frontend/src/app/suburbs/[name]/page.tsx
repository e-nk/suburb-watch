import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";

import { AffordPanel } from "@/components/afford-panel";
import { DataCredit } from "@/components/data-credit";
import { LookingTo } from "@/components/looking-to";
import { MethodNote } from "@/components/method-note";
import { PendingRegion } from "@/components/pending";
import { RentPanel } from "@/components/rent-panel";
import { hrefWith, Segmented } from "@/components/segmented";
import { SuburbSkeleton } from "@/components/skeleton";
import { TimeCapsulePanel } from "@/components/time-capsule-panel";
import { TimelineChart } from "@/components/timeline-chart";
import { WatchPanel } from "@/components/watch-panel";
import { YearBars } from "@/components/year-bars";
import { getTimelineSuburbs } from "@/lib/api/suburbs";
import {
  getTimeline,
  type PropertyType,
  type Timeline,
  TimelineInvalid,
  TimelineNotFound,
} from "@/lib/api/timeline";
import { audienceFrom, COPY, leadLine, type Panel } from "@/lib/audience";
import type { View } from "@/lib/chart/timeline-data";
import { money, monthYear, pct } from "@/lib/format";
import { OPEN_GRAPH_BASE } from "@/lib/site";

/** Page width container. The email band runs full width outside it. */
const WRAP = "mx-auto w-full max-w-[1200px] px-6";

type Props = {
  params: Promise<{ name: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

/** Tab and share title per suburb. Uses only the URL, so it never waits on the API. */
export async function generateMetadata({
  params,
}: Pick<Props, "params">): Promise<Metadata> {
  const name = decodeURIComponent((await params).name);
  const description = `${name}: prices since 2012 against interest rates, the 12-month forecast, and what it takes to buy.`;
  return {
    title: name,
    description,
    openGraph: { ...OPEN_GRAPH_BASE, description },
  };
}

/*
 * One suburb, told for one audience. The data is the same for everyone; ?for= decides the
 * answer line at the top and the order of the panels. Every view lives in the URL:
 * ?for=invest, ?type=unit, ?view=real, ?bought=2015-01.
 */
export default function SuburbPage(props: Props) {
  return (
    <main className="w-full pt-8 pb-16">
      <Suspense fallback={<SuburbSkeleton />}>
        <PendingRegion>
          <SuburbContent {...props} />
        </PendingRegion>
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
  const audience = audienceFrom(one(sp.for));

  // Every suburb page is built per request (fresh data, today's date), never prerendered.
  await io();
  // No month in the URL: default the capsule to ten years ago, without writing it in.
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
    notice = bought
      ? `No data for ${bought}. Pick a month on the chart.`
      : null;
  }
  const suburbs = await getTimelineSuburbs().catch(() => [t.suburb]);

  const last = t.nominal[t.nominal.length - 1];
  // Defaults (buy, house, sale prices) stay out of the URL, so the plain link stays clean.
  const current = {
    for: one(sp.for),
    type: one(sp.type),
    view: one(sp.view),
    bought,
  };
  const link = (patch: Record<string, string | null>) =>
    hrefWith(`/suburbs/${encodeURIComponent(name)}`, current, patch);

  const panels: Record<Panel, ReactNode> = {
    afford: <AffordPanel t={t} />,
    rent: <RentPanel t={t} />,
    capsule: (
      <>
        {notice && <p className="mb-3 text-sm text-loss">{notice}</p>}
        {t.capsule ? (
          <TimeCapsulePanel
            c={t.capsule}
            type={type}
            view={view}
            owns={COPY[audience].owns}
          />
        ) : (
          <p className="text-sm text-ink-muted">
            Tap the chart to pick a purchase month.
          </p>
        )}
      </>
    ),
    years: <YearBars t={t} view={view} />,
  };

  return (
    <>
      <article className={`${WRAP} space-y-14`}>
        <header className="space-y-6">
          <LookingTo
            audience={audience}
            suburb={t.suburb}
            suburbs={suburbs}
            mode="suburb"
            size="compact"
          />
          <div className="space-y-4">
            <h1 className="text-5xl font-semibold tracking-tight sm:text-6xl">
              {t.suburb}
            </h1>
            <p className="max-w-3xl text-xl leading-relaxed text-balance">
              {leadLine(audience, t)}
            </p>
            <p className="tabular font-mono text-sm text-ink-muted">
              {type === "house" ? "Houses" : "Units"} {money(last.value)} · ×
              {t.growth.multiple} since {monthYear(t.nominal[0].date)} ·{" "}
              {pct(t.growth.cagr_nominal_pct, 1)} a year,{" "}
              {pct(t.growth.cagr_real_pct, 1)} after inflation
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Segmented
              label="Property type"
              options={[
                {
                  label: "Houses",
                  href: link({ type: null }),
                  selected: type === "house",
                },
                {
                  label: "Units",
                  href: link({ type: "unit" }),
                  selected: type === "unit",
                },
              ]}
            />
            <Segmented
              label="Prices"
              options={[
                {
                  label: "Sale prices",
                  href: link({ view: null }),
                  selected: view === "nominal",
                },
                {
                  label: "After inflation",
                  href: link({ view: "real" }),
                  selected: view === "real",
                },
              ]}
            />
          </div>
        </header>

        {/* Editorial: the chart sits on the page under a rule, no box. */}
        <section className="border-t border-line pt-6">
          <p className="mb-4 text-sm text-ink-muted">
            {view === "real"
              ? "Median price in today's dollars, so inflation is taken out. Shaded: periods when rates were rising."
              : "Median sale price each month. Shaded: periods when rates were rising. Dashed: the next 12 months, forecast low to high."}
          </p>
          <TimelineChart t={t} view={view} bought={t.capsule?.bought ?? null} />
          <DataCredit className="mt-3" />
        </section>

        <Panels order={COPY[audience].order} panels={panels} />
      </article>
      <div className="mt-16">
        <WatchPanel suburb={t.suburb} forClients={audience === "advise"} />
      </div>
      <div className={`${WRAP} mt-12`}>
        <MethodNote t={t} />
      </div>
    </>
  );
}

/**
 * Panels in the audience's order. Year-by-year is wide and gets its own row; the others sit
 * two to a row on desktop, stacked on phones.
 */
function Panels({
  order,
  panels,
}: {
  order: Panel[];
  panels: Record<Panel, ReactNode>;
}) {
  const rows: Panel[][] = [];
  for (const p of order) {
    const row = rows[rows.length - 1];
    if (p === "years" || !row || row.length === 2 || row[0] === "years")
      rows.push([p]);
    else row.push(p);
  }
  return (
    <>
      {rows.map((row) =>
        row[0] === "years" ? (
          <div key="years">{panels.years}</div>
        ) : (
          <div key={row.join("-")} className="grid gap-12 md:grid-cols-2">
            {row.map((p) => (
              <div key={p} className="border-t-2 border-ink pt-5">
                {panels[p]}
              </div>
            ))}
          </div>
        ),
      )}
    </>
  );
}
