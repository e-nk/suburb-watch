import { notFound } from "next/navigation";
import { Suspense } from "react";

import { hrefWith, Segmented } from "@/components/segmented";
import { TimelineChart } from "@/components/timeline-chart";
import { getTimeline, type PropertyType, TimelineNotFound } from "@/lib/api/timeline";
import type { View } from "@/lib/chart/timeline-data";
import { money, monthYear, pct } from "@/lib/format";

type Props = {
  params: Promise<{ name: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

/*
 * STEP 3: toggles. Houses/Units and Nominal/Real live in the URL, so every view has a link.
 * The draggable time capsule and the panels arrive in the next steps.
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
  // Defaults (house, nominal) are left out of the URL, so the plain link stays clean.
  const current = { type: one(sp.type), view: one(sp.view), bought };
  const link = (patch: Record<string, string | null>) =>
    hrefWith(`/suburbs/${encodeURIComponent(name)}`, current, patch);
  return (
    <article className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="space-y-3">
          <h1 className="text-6xl font-semibold tracking-tight">{t.suburb}</h1>
          <p className="tabular font-mono text-sm text-ink-muted">
            {type === "house" ? "Houses" : "Units"} {money(last.value)} · ×{t.growth.multiple} since{" "}
            {monthYear(t.nominal[0].date)}, {pct(t.growth.cagr_nominal_pct, 1)} a year ·{" "}
            {pct(t.growth.cagr_real_pct, 1)} after inflation
          </p>
        </div>
        <div className="flex gap-3">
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
        </div>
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