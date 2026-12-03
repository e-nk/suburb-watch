/**
 * Pure data preparation for the timeline chart. No React, no SVG: just numbers in, shapes out,
 * so the logic can be read (and tested) on its own.
 */
import type { Timeline } from "@/lib/api/timeline";

export type View = "nominal" | "real";
export type Pt = { date: Date; value: number };

const d = (iso: string) => new Date(`${iso}T00:00:00`);
const addMonths = (date: Date, n: number) => new Date(date.getFullYear(), date.getMonth() + n, date.getDate());

export function priceSeries(t: Timeline, view: View): Pt[] {
  return (view === "real" ? t.real : t.nominal).map((p) => ({ date: d(p.date), value: p.value }));
}

/** Cash rate as a step series clipped to [start, end]: the rate in force at start, every change, then end. */
export function cashSteps(t: Timeline, start: Date, end: Date): Pt[] {
  const all = t.cash_rate.map((p) => ({ date: d(p.date), value: p.value }));
  const before = all.filter((p) => p.date <= start);
  const opening = before.length ? before[before.length - 1].value : all[0].value;
  const inside = all.filter((p) => p.date > start && p.date <= end);
  const lastValue = inside.length ? inside[inside.length - 1].value : opening;
  return [{ date: start, value: opening }, ...inside, { date: end, value: lastValue }];
}

/**
 * Tightening cycles: runs of two or more consecutive rate rises.
 * Derived from the decisions themselves, so they stay right for any period shown.
 */
export function tighteningPeriods(t: Timeline, start: Date, end: Date): { from: Date; to: Date }[] {
  const pts = t.cash_rate.map((p) => ({ date: d(p.date), value: p.value }));
  const out: { from: Date; to: Date }[] = [];
  let runStart: Date | null = null;
  let runEnd: Date | null = null;
  let hikes = 0;
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].value > pts[i - 1].value) {
      if (runStart === null) runStart = pts[i].date;
      runEnd = pts[i].date;
      hikes++;
    } else {
      if (runStart && runEnd && hikes >= 2) out.push({ from: runStart, to: runEnd });
      runStart = runEnd = null;
      hikes = 0;
    }
  }
  if (runStart && runEnd && hikes >= 2) out.push({ from: runStart, to: runEnd });
  return out
    .filter((p) => p.to >= start && p.from <= end)
    .map((p) => ({ from: p.from < start ? start : p.from, to: p.to > end ? end : p.to }));
}

export type Cone = { start: Pt; end: Date; low: number; mid: number; high: number };

/** The 12-month forecast range, anchored on today's value. Nominal only. */
export function forecastCone(t: Timeline, view: View, price: Pt[]): Cone | null {
  if (view === "real" || !t.forecast) return null;
  const last = price[price.length - 1];
  const f = t.forecast;
  return {
    start: last,
    end: addMonths(last.date, 12),
    low: last.value * (1 + f.low_pct / 100),
    mid: last.value * (1 + f.mid_pct / 100),
    high: last.value * (1 + f.high_pct / 100),
  };
}

export type Annotation = { kind: "peak" | "trough" | "high" | "now"; point: Pt; text: string };

/** Labelled points, all taken from the API's drawdown figures for the chosen view. */
export function annotations(
  t: Timeline,
  view: View,
  price: Pt[],
  fmtMoney: (v: number) => string,
  fmtPct: (v: number) => string,
  fmtMonth: (iso: string) => string,
): Annotation[] {
  const dd = view === "real" ? t.drawdown_real : t.drawdown_nominal;
  const last = price[price.length - 1];
  const out: Annotation[] = [];
  if (dd.max_drawdown_pct <= -5) {
    out.push({
      kind: "peak",
      point: { date: d(dd.peak_date), value: dd.peak_value },
      text: `${fmtMonth(dd.peak_date)}  ${fmtMoney(dd.peak_value)}${view === "real" ? ", the real peak" : ""}`,
    });
    out.push({
      kind: "trough",
      point: { date: d(dd.trough_date), value: dd.trough_value },
      text: `${fmtMonth(dd.trough_date)}  ${fmtMoney(dd.trough_value)}, ${fmtPct(dd.max_drawdown_pct)} from peak`,
    });
  }
  if (dd.high_date !== dd.peak_date && d(dd.high_date) > d(dd.trough_date)) {
    out.push({
      kind: "high",
      point: { date: d(dd.high_date), value: dd.high_value },
      text: `${fmtMonth(dd.high_date)} high  ${fmtMoney(dd.high_value)}`,
    });
  }
  const off = dd.current_drawdown_pct;
  out.push({
    kind: "now",
    point: last,
    text: off < 0 ? `Now  ${fmtMoney(last.value)}, ${fmtPct(off)} from the ${view === "real" ? "real " : ""}high` : `Now  ${fmtMoney(last.value)}, a new high`,
  });
  return out;
}