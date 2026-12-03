import type { Timeline } from "@/lib/api/timeline";
import { facts } from "@/lib/audience";
import { moneyExact, pct } from "@/lib/format";

import { DataRow } from "./data-row";

/** What buying the typical home costs today: deposit, loan, repayments, income. */
export function AffordPanel({ t }: { t: Timeline }) {
  const f = facts(t);
  return (
    <section aria-labelledby="afford-title">
      <h2 id="afford-title" className="text-2xl font-semibold tracking-tight">
        What it takes to buy
      </h2>
      <p className="mt-1 text-sm text-ink-muted">
        The typical {t.suburb} {f.kind} at today&apos;s price and rates.
      </p>
      <div className="mt-4">
        <DataRow label={`Median ${f.kind} price`} note="Half sell for more, half for less" value={moneyExact(f.price)} />
        <DataRow label="Deposit" note="20% of the price, so no mortgage insurance" value={moneyExact(f.deposit)} />
        <DataRow label="Loan" note="The other 80%, over 30 years" value={moneyExact(f.price - f.deposit)} />
        <DataRow
          label="Mortgage rate"
          note={`Cash rate ${pct(t.holding.cash_rate_pct)} plus a typical ${t.holding.lender_margin_pp} points`}
          value={pct(t.holding.mortgage_rate_pct)}
        />
        <DataRow label="Repayments" note="Principal and interest" value={`${moneyExact(f.monthly)} a month`} />
        <DataRow
          label="Household income needed"
          note="So repayments stay at 30% of income before tax"
          value={`${moneyExact(f.income)} a year`}
        />
      </div>
      <p className="mt-5 text-base leading-relaxed">
        This is the middle of the market, not the floor. Smaller homes and units sell here for less.
      </p>
    </section>
  );
}
