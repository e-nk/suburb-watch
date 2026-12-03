import { notFound } from "next/navigation";
import { Suspense } from "react";

import { getTimeline, type PropertyType, TimelineNotFound } from "@/lib/api/timeline";
import { money, monthYear, pct, signedPct } from "@/lib/format";

type Props = {
  params: Promise<{ name: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

/*
 * STEP 1: route + data. The page proves the typed fetch works and shows the key figures.
 * The chart, toggles and panels arrive in the next steps.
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

      <section className="rounded-panel border border-line bg-surface p-8">
        <h2 className="mb-4 text-sm font-medium text-ink-muted">Data check</h2>
        <dl className="tabular grid grid-cols-2 gap-x-12 gap-y-3 font-mono text-sm">
          <dt>Monthly points</dt>
          <dd className="text-right">{t.nominal.length}</dd>
          <dt>RBA decisions in range</dt>
          <dd className="text-right">{t.cash_rate.length}</dd>
          <dt>Worst fall, real</dt>
          <dd className="text-right text-loss">{signedPct(t.drawdown_real.max_drawdown_pct)}</dd>
          <dt>Recovered after inflation</dt>
          <dd className="text-right">
            {t.drawdown_real.recovered_date ? monthYear(t.drawdown_real.recovered_date) : "Not yet"}
          </dd>
          <dt>Carry</dt>
          <dd className="text-right">
            {t.holding.carry_pct === null ? "No rent data" : signedPct(t.holding.carry_pct, 2)}
          </dd>
          {t.capsule && (
            <>
              <dt>Bought {monthYear(t.capsule.bought)}, real return</dt>
              <dd className="text-right">{pct(t.capsule.cagr_real_pct)} a year</dd>
            </>
          )}
        </dl>
      </section>
    </article>
  );
}