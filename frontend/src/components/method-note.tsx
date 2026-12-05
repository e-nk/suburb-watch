import type { Timeline } from "@/lib/api/timeline";
import { quarterLabel } from "@/lib/format";

import { MICROBURBS_URL } from "./data-credit";

/** How every number on the page is made. Short, specific, and honest about the limits. */
export function MethodNote({ t }: { t: Timeline }) {
  return (
    <section
      aria-labelledby="method-title"
      className="border-t border-line pt-6 text-xs leading-relaxed text-ink-muted"
    >
      <h2 id="method-title" className="mb-2 text-sm font-medium text-ink">
        Method
      </h2>
      <p className="max-w-[80ch]">
        Data by{" "}
        <a
          href={MICROBURBS_URL}
          target="_blank"
          rel="noopener"
          className="text-ink underline underline-offset-2"
        >
          Microburbs
        </a>
        : median sale price and rent series, the 12-month sale-price forecast,
        RBA cash rate decisions and headline CPI. Prices are month-end medians;
        the source moves from monthly to weekly in 2022. Rent is smoothed with a
        6-month rolling median because thin months swing by hundreds of dollars.
        Medians move with the mix of homes sold, so a single month&apos;s fall
        can reflect fewer sales, not only lower values. Real values are in{" "}
        {quarterLabel(t.real_dollars_of)} dollars, the latest CPI quarter. The
        mortgage rate assumes the cash rate plus {t.holding.lender_margin_pp}{" "}
        percentage points. Returns exclude transaction costs, rent and tax.
        Nothing here is financial advice.
      </p>
    </section>
  );
}
