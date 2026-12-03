/**
 * Who the product talks to, and what each of them sees first.
 *
 * Everyone reads the same data. What changes per audience is the question we answer,
 * the words, and the order of the panels. Landing page and suburb page both read from
 * here, so the two can't drift apart.
 */
import type { Timeline } from "@/lib/api/timeline";
import { money, moneyExact, monthYear, pct, signedPct } from "@/lib/format";

export const AUDIENCES = ["first-home", "buy", "invest", "sell", "own", "advise"] as const;
export type Audience = (typeof AUDIENCES)[number];
export const DEFAULT_AUDIENCE: Audience = "buy";

/** ?for=invest -> "invest"; anything unknown -> the default. */
export function audienceFrom(v: string | undefined): Audience {
  return (AUDIENCES as readonly string[]).includes(v ?? "") ? (v as Audience) : DEFAULT_AUDIENCE;
}

/** Panels on the suburb page, in the order each audience needs them. */
export type Panel = "afford" | "rent" | "capsule" | "years";

type Copy = {
  /** Completes "Looking to ___ in Bondi?" */
  verb: string;
  /** Who this is, as a short heading. */
  who: string;
  /** The question they arrive with. */
  question: string;
  /** What we show them, in one or two sentences. */
  pitch: string;
  /** Link text into the suburb page. */
  cta: (suburb: string) => string;
  order: Panel[];
  /** Homeowners and sellers already own: the capsule talks about "since you bought". */
  owns: boolean;
};

export const COPY: Record<Audience, Copy> = {
  "first-home": {
    verb: "buy my first home",
    who: "First-home buyers",
    question: "What does it take to get in?",
    pitch:
      "See the income and deposit the typical home needs today, and how prices behaved the last time rates rose.",
    cta: (s) => `What it takes to buy in ${s}`,
    order: ["afford", "capsule", "years", "rent"],
    owns: false,
  },
  buy: {
    verb: "buy a home",
    who: "Home buyers",
    question: "Am I buying near the top?",
    pitch:
      "See how far prices sit from their high, where the 12-month forecast points, and the worst fall owners have sat through.",
    cta: (s) => `See ${s} for buyers`,
    order: ["afford", "capsule", "rent", "years"],
    owns: false,
  },
  invest: {
    verb: "invest",
    who: "Investors",
    question: "Does the rent cover the mortgage?",
    pitch:
      "Compare the rent with today's mortgage rate, and see the return after inflation, not just the headline growth.",
    cta: (s) => `See ${s} for investors`,
    order: ["rent", "capsule", "years", "afford"],
    owns: false,
  },
  sell: {
    verb: "sell",
    who: "Sellers",
    question: "Is the market moving my way?",
    pitch:
      "See which way prices and the forecast are moving, how far you are from the last high, and what rates have done lately.",
    cta: (s) => `See ${s} for sellers`,
    order: ["capsule", "years", "afford", "rent"],
    owns: true,
  },
  own: {
    verb: "keep an eye on my place",
    who: "Homeowners",
    question: "What has my suburb done since I bought?",
    pitch:
      "Pick the month you bought and see what the typical home has done since, before and after inflation.",
    cta: (s) => `See ${s} since you bought`,
    order: ["capsule", "years", "rent", "afford"],
    owns: true,
  },
  advise: {
    verb: "advise my clients",
    who: "Buyers' agents",
    question: "Something worth sending clients?",
    pitch:
      "Watch every suburb your clients care about. One plain Monday email covers them all: price, forecast and rate changes.",
    cta: (s) => `See ${s} for clients`,
    order: ["afford", "rent", "capsule", "years"],
    owns: false,
  },
};

// ---------------------------------------------------------------------------
// Numbers the lead lines need that the API doesn't hand over directly.

type Pt = { date: string; value: number };

/**
 * The value a year before `asOf`: the latest point on or before that day. Works for the
 * monthly price series and for the cash rate, which only has a point per decision.
 */
function yearAgo(points: Pt[], asOf: string): Pt | null {
  // Compare ISO strings ("2025-12-31"), not Date objects: no time zone can shift a day.
  const cut = `${Number(asOf.slice(0, 4)) - 1}${asOf.slice(4, 10)}`;
  let found: Pt | null = null;
  for (const p of points) {
    if (p.date <= cut) found = p;
    else break;
  }
  return found;
}

export function facts(t: Timeline) {
  const now = t.nominal[t.nominal.length - 1];
  const before = yearAgo(t.nominal, now.date);
  const rateNow = t.cash_rate[t.cash_rate.length - 1]?.value ?? t.holding.cash_rate_pct;
  const rateBefore = yearAgo(t.cash_rate, t.as_of)?.value ?? rateNow;
  const income = t.holding.income_needed_annual;
  return {
    kind: t.property_type === "unit" ? "unit" : "house",
    price: now.value,
    change12: before ? (now.value / before.value - 1) * 100 : null,
    offHigh: t.drawdown_nominal.current_drawdown_pct,
    highDate: t.drawdown_nominal.high_date,
    rateNow,
    rateMove: rateNow - rateBefore,
    income,
    // Same assumption as the API's income figure: repayments are 30% of income.
    monthly: (income * 0.3) / 12,
    deposit: now.value * 0.2,
  };
}

/** "8.3% below its Oct 2025 high" or "at its high". */
function vsHigh(f: ReturnType<typeof facts>): string {
  return f.offHigh > -0.5
    ? "at its high"
    : `${pct(-f.offHigh, 1)} below its ${monthYear(f.highDate)} high`;
}

function rateLine(f: ReturnType<typeof facts>): string {
  if (Math.abs(f.rateMove) < 0.01) return `The cash rate is ${pct(f.rateNow)}, the same as a year ago.`;
  return `The cash rate is ${pct(f.rateNow)}, ${f.rateMove > 0 ? "up" : "down"} from ${pct(f.rateNow - f.rateMove)} a year ago.`;
}

/**
 * The answer first: one or two sentences that respond to this audience's question
 * for this suburb. Evidence only. We never say when to buy or sell.
 */
export function leadLine(a: Audience, t: Timeline): string {
  const f = facts(t);
  const where = `the typical ${t.suburb} ${f.kind}`;
  const fc = t.forecast;
  const forecast = fc
    ? ` The 12-month forecast is ${signedPct(fc.mid_pct)}, somewhere between ${signedPct(fc.low_pct)} and ${signedPct(fc.high_pct)}.`
    : "";
  switch (a) {
    case "first-home":
      return `To buy ${where} today you'd need a ${money(f.deposit)} deposit and about ${money(f.income)} a year in household income. Repayments come to about ${moneyExact(f.monthly)} a month.`;
    case "buy":
      return `${cap(where)} costs ${money(f.price)}, ${vsHigh(f)}.${forecast}`;
    case "invest": {
      const y = t.holding.gross_yield_pct;
      const m = t.holding.mortgage_rate_pct;
      const c = t.holding.carry_pct;
      if (y === null || c === null) return `${cap(where)} costs ${money(f.price)}.${forecast}`;
      return c >= 0
        ? `Rent returns ${pct(y)} of the price a year and a mortgage costs ${pct(m)}. The rent covers the mortgage.`
        : `Rent returns ${pct(y)} of the price a year. A mortgage costs ${pct(m)}. Holding costs about ${pct(-c)} a year before any growth.`;
    }
    case "sell": {
      const moved =
        f.change12 === null
          ? ""
          : ` Over the past year it ${f.change12 >= 0 ? "rose" : "fell"} ${pct(Math.abs(f.change12), 1)}.`;
      return `${cap(where)} is ${money(f.price)}, ${vsHigh(f)}.${moved}${forecast} ${rateLine(f)}`;
    }
    case "own": {
      const c = t.capsule;
      if (!c) return `${cap(where)} is ${money(f.price)}, ${vsHigh(f)}.`;
      return `If you bought ${where} in ${monthYear(c.bought)}, it has gone from ${money(c.price_paid)} to ${money(c.value_now)}. That's ${pct(c.cagr_nominal_pct)} a year, or ${pct(c.cagr_real_pct)} after inflation.`;
    }
    case "advise":
      return `${cap(where)} is ${money(f.price)}, ${vsHigh(f)}.${forecast} Add it to a Monday email with every other suburb your clients are watching.`;
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
