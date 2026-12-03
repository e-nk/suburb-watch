import type { Timeline } from "@/lib/api/timeline";
import { money, pct, signedPct } from "@/lib/format";

import { DataRow } from "./data-row";

/**
 * The verdict, in plain words, from three numbers: carry and the forecast's low and mid.
 * Carry is the yearly cost of holding (fully financed); growth has to beat it to make money.
 */
export function verdict(t: Timeline): string | null {
  const carry = t.holding.carry_pct;
  if (carry === null) return null;
  if (carry >= 0) return `Rent covers the mortgage at today's rates. Growth is a bonus, not a requirement.`;
  const needed = -carry;
  const f = t.forecast;
  const opening = !f
    ? `Prices need to grow ${pct(needed)} a year just to cover the cost of holding.`
    : f.low_pct >= needed
      ? "Even the low end of the forecast covers the cost of holding."
      : f.mid_pct >= needed
        ? "The most likely forecast covers the cost of holding. The low end does not."
        : "Even the most likely forecast does not cover the cost of holding.";
  return `${opening} At today's rates, owning ${t.suburb} is a bet on growth, not on rent.`;
}

/** What owning the median home earns and costs now. Server-rendered. */
export function HoldingPanel({ t }: { t: Timeline }) {
  const h = t.holding;
  const kind = t.property_type === "unit" ? "unit" : "house";
  const says = verdict(t);
  return (
    <section aria-labelledby="holding-title">
      <h2 id="holding-title" className="text-2xl font-semibold tracking-tight">
        Holding it today
      </h2>
      <p className="mt-1 text-sm text-ink-muted">
        What owning the median {t.suburb} {kind} earns and costs now.
      </p>
      <div className="mt-4">
        <DataRow
          label="Gross rental yield"
          note="Rent × 52 ÷ price. Rent smoothed over 6 months"
          value={h.gross_yield_pct === null ? "No rent data" : pct(h.gross_yield_pct)}
        />
        <DataRow
          label="Mortgage rate"
          note={`Cash rate ${pct(h.cash_rate_pct)} plus an assumed ${h.lender_margin_pp}pp margin`}
          value={pct(h.mortgage_rate_pct)}
        />
        <DataRow
          label="Carry"
          note="Yield minus mortgage rate, if fully financed"
          value={h.carry_pct === null ? "—" : `${signedPct(h.carry_pct, 2)} a year`}
          tone={h.carry_pct === null ? "ink" : h.carry_pct < 0 ? "loss" : "gain"}
        />
        {t.forecast && (
          <DataRow
            label="Forecast growth, next 12 months"
            note={`Range ${signedPct(t.forecast.low_pct, 2)} to ${signedPct(t.forecast.high_pct, 2)}`}
            value={pct(t.forecast.mid_pct)}
          />
        )}
        <DataRow
          label="Income needed"
          note="Repayments at 30% of income, 20% deposit, 30 years"
          value={`${money(h.income_needed_annual)} a year`}
        />
      </div>
      {says && <p className="mt-5 text-base leading-relaxed">{says}</p>}
    </section>
  );
}