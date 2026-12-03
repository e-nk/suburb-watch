import type { Timeline } from "@/lib/api/timeline";
import { pct, signedPct } from "@/lib/format";

import { DataRow } from "./data-row";

/**
 * The plain-words verdict from three numbers: the rent-versus-mortgage gap and the forecast's
 * low and middle. The gap is the yearly cost of holding if fully borrowed; growth has to beat it.
 */
export function verdict(t: Timeline): string | null {
  const gap = t.holding.carry_pct;
  if (gap === null) return null;
  if (gap >= 0) return "The rent covers the mortgage at today's rates. Growth is a bonus, not a requirement.";
  const needed = -gap;
  const f = t.forecast;
  const opening = !f
    ? `Prices need to grow ${pct(needed)} a year just to cover the cost of holding.`
    : f.low_pct >= needed
      ? "Even the low end of the forecast covers the cost of holding."
      : f.mid_pct >= needed
        ? "The most likely forecast covers the cost of holding. The low end does not."
        : "Even the most likely forecast does not cover the cost of holding.";
  return `${opening} At today's rates, owning ${t.suburb} to rent out is a bet on growth, not on rent.`;
}

/** Rent against the mortgage for the typical home, today. */
export function RentPanel({ t }: { t: Timeline }) {
  const h = t.holding;
  const says = verdict(t);
  return (
    <section aria-labelledby="rent-title">
      <h2 id="rent-title" className="text-2xl font-semibold tracking-tight">
        Does the rent cover the mortgage?
      </h2>
      <p className="mt-1 text-sm text-ink-muted">
        The typical {t.suburb} {t.property_type === "unit" ? "unit" : "house"}, bought today and rented out.
      </p>
      <div className="mt-4">
        <DataRow
          label="Rental yield"
          note="A year's rent as a share of the price, before costs"
          value={h.gross_yield_pct === null ? "No rent data" : pct(h.gross_yield_pct)}
        />
        <DataRow
          label="Mortgage rate"
          note={`Cash rate ${pct(h.cash_rate_pct)} plus a typical ${h.lender_margin_pp} points`}
          value={pct(h.mortgage_rate_pct)}
        />
        <DataRow
          label="Rent minus mortgage"
          note="Each year, as a share of the price, if fully borrowed"
          value={h.carry_pct === null ? "No rent data" : `${signedPct(h.carry_pct, 2)} a year`}
          tone={h.carry_pct === null ? "ink" : h.carry_pct < 0 ? "loss" : "gain"}
        />
        {t.forecast && (
          <DataRow
            label="Forecast price growth, next 12 months"
            note={`Somewhere between ${signedPct(t.forecast.low_pct, 2)} and ${signedPct(t.forecast.high_pct, 2)}`}
            value={signedPct(t.forecast.mid_pct, 2)}
          />
        )}
      </div>
      {says && <p className="mt-5 text-base leading-relaxed">{says}</p>}
    </section>
  );
}
