import type { Timeline } from "@/lib/api/timeline";
import type { View } from "@/lib/chart/timeline-data";
import { signedPct } from "@/lib/format";

const W = 1200;
const UP = 150; // tallest bar above zero
const DOWN = 70; // room below zero
const TOP = 28;
const H = TOP + UP + DOWN + 30;
const MONO = { fontFamily: "var(--sw-font-mono)" } as const;

/** Calendar-year price change, December to December. Server-rendered SVG. */
export function YearBars({ t, view }: { t: Timeline; view: View }) {
  const rows = t.calendar_returns.map((r) => ({
    year: r.year,
    v: view === "real" ? r.real_pct : r.nominal_pct,
  }));
  const thisYear = new Date(`${t.as_of}T00:00:00`).getFullYear();
  // One scale for both directions, so a −5% bar is honestly a third of a +15% bar.
  const maxUp = Math.max(...rows.map((r) => r.v), 1);
  const maxDown = Math.max(...rows.map((r) => -r.v), 1);
  const scale = Math.min(UP / maxUp, (DOWN - 24) / maxDown);
  const zero = TOP + UP;
  const col = W / rows.length;
  const bw = Math.min(56, col * 0.55);

  return (
    <section aria-labelledby="years-title" className="border-t-2 border-ink pt-5">
      <h2 id="years-title" className="text-2xl font-semibold tracking-tight">
        Year by year
      </h2>
      <p className="mt-1 text-sm text-ink-muted">
        Change in the median {t.property_type} price
        {view === "real" ? " after inflation" : ""}, December to December. {thisYear} is year to date.
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-6 h-auto w-full" role="img" aria-label="Calendar-year returns">
        <line x1={0} x2={W} y1={zero} y2={zero} stroke="var(--sw-ink)" />
        {rows.map((r, i) => {
          const cx = i * col + col / 2;
          const up = r.v >= 0;
          const barH = Math.abs(r.v) * scale;
          const color = up ? "var(--sw-navy)" : "var(--sw-loss)";
          return (
            <g key={r.year}>
              <rect x={cx - bw / 2} y={up ? zero - barH : zero + 1} width={bw} height={Math.max(1, barH)} fill={color} />
              <text
                x={cx}
                y={up ? zero - barH - 8 : zero + barH + 16}
                fontSize={13}
                textAnchor="middle"
                fill={up ? "var(--sw-ink)" : "var(--sw-loss)"}
                style={MONO}
              >
                {signedPct(r.v)}
              </text>
              <text x={cx} y={H - 6} fontSize={12} textAnchor="middle" fill="var(--sw-ink-muted)" style={MONO}>
                {r.year}
                {r.year === thisYear ? " YTD" : ""}
              </text>
            </g>
          );
        })}
      </svg>
    </section>
  );
}