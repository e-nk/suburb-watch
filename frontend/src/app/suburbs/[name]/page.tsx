import { notFound } from "next/navigation";
import { Suspense } from "react";

import { TimelineChart } from "@/components/timeline-chart";
import { getTimeline, type PropertyType, TimelineNotFound } from "@/lib/api/timeline";
import type { View } from "@/lib/chart/timeline-data";
import { money, monthYear, pct } from "@/lib/format";

type Props = {
  params: Promise<{ name: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

/*
 * STEP 2: the chart. Try ?type=unit, ?view=real and ?bought=2015-01.
 * Toggles, the draggable time capsule and the panels arrive in the next steps.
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

  let t;
  try {
    t = await getTimeline(name, { type, bought });
  } catch (e) {
    if (e instanceof TimelineNotFound) notFound();
    throw e;
  }

  const last = t.nominal[t.nominal.length - 1];
  return (
    <article className="space-y-10">
      <header className="space-y-3">
        <h1 className="text-6xl font-semibold tracking-tight">{t.suburb}</h1>
        <p className="tabular font-mono text-sm text-ink-muted">
          {type === "house" ? "Houses" : "Units"} {money(last.value)} · ×{t.growth.multiple} since{" "}
          {monthYear(t.nominal[0].date)}, {pct(t.growth.cagr_nominal_pct, 1)} a year ·{" "}
          {pct(t.growth.cagr_real_pct, 1)} after inflation
        </p>
      </header>

      <section className="rounded-panel border border-line bg-surface p-6 md:p-8">
        <p className="mb-4 text-sm text-ink-muted">
          {view === "real"
            ? "Median price in today's dollars, deflated by headline CPI. Shaded: periods of rising rates."
            : "Median price, month end. Shaded: periods of rising rates. Dashed: the next 12 months, forecast low to high."}
        </p>
        <TimelineChart t={t} view={view} />
      </section>
    </article>
  );
}