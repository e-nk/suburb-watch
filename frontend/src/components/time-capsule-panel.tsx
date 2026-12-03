import type { Timeline } from "@/lib/api/timeline";
import type { View } from "@/lib/chart/timeline-data";
import { moneyExact, monthYear, pct, signedPct } from "@/lib/format";

import { DataRow } from "./data-row";

type Capsule = NonNullable<Timeline["capsule"]>;

/**
 * What buying the typical home at the marker's month did, by today. Server-rendered.
 * `owns`: homeowners and sellers bought already, so it reads "since you bought".
 */
export function TimeCapsulePanel({
  c,
  type,
  view,
  owns,
}: {
  c: Capsule;
  type: string;
  view: View;
  owns: boolean;
}) {
  const real = view === "real";
  const fall = real ? c.worst_fall_real : c.worst_fall_nominal;
  const multiple = real ? c.multiple_real : c.multiple;
  const change = (multiple - 1) * 100;
  const kind = type === "unit" ? "unit" : "house";
  const fallNote =
    fall.max_drawdown_pct > -0.5
      ? "No meaningful fall while holding"
      : `${monthYear(fall.peak_date)} to ${monthYear(fall.trough_date)}. ${
          fall.recovered_date ? `Recovered ${monthYear(fall.recovered_date)}` : "Not yet recovered"
        }${real ? " after inflation" : ""}`;

  return (
    <section aria-labelledby="capsule-title">
      <h2 id="capsule-title" className="text-2xl font-semibold tracking-tight">
        {owns ? "Since you bought" : `If you'd bought in ${c.bought.slice(0, 4)}`}
      </h2>
      <p className="mt-1 text-sm text-ink-muted">
        {owns
          ? `The typical ${kind} bought in ${monthYear(c.bought)}. Drag the dot on the chart to your month.`
          : `The typical ${kind}, bought in ${monthYear(c.bought)}. Drag the dot on the chart to try another month.`}
        {real ? " In today's dollars." : ""}
      </p>
      <div className="mt-4">
        <DataRow
          label="Price paid"
          note={real ? `${monthYear(c.bought)}. ${moneyExact(c.price_paid)} at the time` : monthYear(c.bought)}
          value={moneyExact(real ? c.price_paid_real : c.price_paid)}
        />
        <DataRow label="Value today" note={monthYear(c.as_of)} value={moneyExact(c.value_now)} />
        <DataRow
          label="Change"
          note={`×${multiple.toFixed(2)} over ${c.years} years${real ? ", after inflation" : ""}`}
          value={signedPct(change, 0)}
          tone={change >= 0 ? "gain" : "loss"}
        />
        <DataRow label="Growth each year" note="Average, before costs and rent" value={`${pct(c.cagr_nominal_pct)} a year`} />
        <DataRow label="Growth each year after inflation" note="Above the rise in living costs" value={`${pct(c.cagr_real_pct)} a year`} />
        <DataRow
          label="Worst fall along the way"
          note={fallNote}
          value={signedPct(fall.max_drawdown_pct)}
          tone={fall.max_drawdown_pct < -0.5 ? "loss" : "ink"}
        />
        <DataRow label="Cash rate" note="Then and now" value={`${pct(c.cash_rate_then_pct)} → ${pct(c.cash_rate_now_pct)}`} />
      </div>
    </section>
  );
}
