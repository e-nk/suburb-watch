"use client";

/**
 * The timeline: median price on top, RBA cash rate underneath, one shared time axis.
 * Hand-built SVG. d3 only does the maths (scales, path strings); React draws everything.
 * Drawn in a fixed 1200-wide coordinate space and scaled to the container by viewBox.
 */
import { scaleLinear, scaleTime } from "d3-scale";
import { curveStepAfter, line } from "d3-shape";
import { useMemo } from "react";

import type { Timeline } from "@/lib/api/timeline";
import {
  annotations,
  cashSteps,
  forecastCone,
  priceSeries,
  tighteningPeriods,
  type Pt,
  type View,
} from "@/lib/chart/timeline-data";
import { money, monthYear, pct, signedPct } from "@/lib/format";

const W = 1200;
const M = { left: 64, right: 170, top: 44 };
const PRICE_H = 380;
const GAP = 64;
const RATE_H = 110;
const RATE_TOP = M.top + PRICE_H + GAP;
const H = RATE_TOP + RATE_H + 36;

const C = {
  ink: "var(--sw-ink)",
  muted: "var(--sw-ink-muted)",
  navy: "var(--sw-navy)",
  line: "var(--sw-line)",
  accent: "var(--sw-accent)",
  cone: "var(--sw-tint-indigo)",
  shade: "var(--sw-tint-blue)",
  surface: "var(--sw-surface)",
};
const MONO = { fontFamily: "var(--sw-font-mono)" } as const;

const addMonths = (date: Date, n: number) =>
  new Date(date.getFullYear(), date.getMonth() + n, date.getDate());

export function TimelineChart({ t, view }: { t: Timeline; view: View }) {
  const g = useMemo(() => {
    const price = priceSeries(t, view);
    const start = price[0].date;
    const today = price[price.length - 1].date;
    const cone = forecastCone(t, view, price);
    const end = cone ? addMonths(cone.end, 2) : addMonths(today, 6);

    const values = price
      .map((p) => p.value)
      .concat(cone ? [cone.high, cone.low] : []);
    const x = scaleTime()
      .domain([start, end])
      .range([M.left, W - M.right]);
    const y = scaleLinear()
      .domain([Math.min(...values) * 0.9, Math.max(...values) * 1.06])
      .nice(5)
      .range([M.top + PRICE_H, M.top]);

    const cash = cashSteps(t, start, today);
    const rateMax = Math.max(
      5,
      Math.ceil(Math.max(...cash.map((p) => p.value))),
    );
    const yr = scaleLinear()
      .domain([0, rateMax])
      .range([RATE_TOP + RATE_H, RATE_TOP]);

    const priceLine =
      line<Pt>()
        .x((p) => x(p.date))
        .y((p) => y(p.value))(price) ?? "";
    const cashLine =
      line<Pt>()
        .x((p) => x(p.date))
        .y((p) => yr(p.value))
        .curve(curveStepAfter)(cash) ?? "";

    return {
      price,
      today,
      cone,
      x,
      y,
      yr,
      rateMax,
      priceLine,
      cashLine,
      cashNow: cash[cash.length - 1].value,
      shading: tighteningPeriods(t, start, today),
      widest: (() => {
        const s = tighteningPeriods(t, start, today);
        let best = -1,
          w = 0;
        s.forEach((p, i) => {
          const pw = x(p.to) - x(p.from);
          if (pw > w) {
            w = pw;
            best = i;
          }
        });
        return best;
      })(),
      notes: annotations(
        t,
        view,
        price,
        (v) => money(v),
        (v) => signedPct(v, 1),
        monthYear,
      ),
      years: x.ticks(8),
    };
  }, [t, view]);

  const { x, y, yr, cone } = g;
  const tx = x(g.today);
  const summary = `${t.suburb} median ${t.property_type} price${view === "real" ? " after inflation" : ""}, ${monthYear(t.nominal[0].date)} to ${monthYear(t.as_of)}, with the RBA cash rate.`;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full"
      role="img"
      aria-label={summary}
    >
      {/* tightening cycles, behind everything, spanning both panels */}
      {g.shading.map((p, i) => (
        <g key={i}>
          <rect
            x={x(p.from)}
            y={M.top}
            width={Math.max(2, x(p.to) - x(p.from))}
            height={RATE_TOP + RATE_H - M.top}
            fill={C.shade}
          />
          {i === g.widest && (
            <text x={x(p.from)} y={M.top - 16} fontSize={12} fill={C.muted}>
              Rates rising
            </text>
          )}
        </g>
      ))}

      {/* price grid */}
      {y.ticks(5).map((v) => (
        <g key={v}>
          <line
            x1={M.left}
            x2={W - M.right}
            y1={y(v)}
            y2={y(v)}
            stroke={C.line}
          />
          <text
            x={M.left - 12}
            y={y(v) + 4}
            fontSize={12}
            textAnchor="end"
            fill={C.muted}
            style={MONO}
          >
            {money(v, 1)}
          </text>
        </g>
      ))}

      {/* rate grid */}
      {[0, g.rateMax / 2, g.rateMax].map((v) => (
        <g key={v}>
          <line
            x1={M.left}
            x2={W - M.right}
            y1={yr(v)}
            y2={yr(v)}
            stroke={C.line}
          />
          <text
            x={M.left - 12}
            y={yr(v) + 4}
            fontSize={12}
            textAnchor="end"
            fill={C.muted}
            style={MONO}
          >
            {v}%
          </text>
        </g>
      ))}
      <text x={M.left} y={RATE_TOP - 14} fontSize={12} fill={C.ink}>
        RBA cash rate
      </text>

      {/* years */}
      {g.years.map((d) => (
        <text
          key={d.getTime()}
          x={x(d)}
          y={H - 10}
          fontSize={12}
          textAnchor="middle"
          fill={C.muted}
          style={MONO}
        >
          {d.getFullYear()}
        </text>
      ))}

      {/* cash rate */}
      <path d={g.cashLine} fill="none" stroke={C.muted} strokeWidth={1.5} />
      <text
        x={tx + 8}
        y={yr(g.cashNow) + 4}
        fontSize={13}
        fill={C.ink}
        style={MONO}
      >
        {pct(g.cashNow)}
      </text>

      {/* forecast range */}
      {cone && (
        <g>
          <path
            d={`M${x(cone.start.date)},${y(cone.start.value)} L${x(cone.end)},${y(cone.high)} L${x(cone.end)},${y(cone.low)} Z`}
            fill={C.cone}
          />
          <line
            x1={x(cone.start.date)}
            y1={y(cone.start.value)}
            x2={x(cone.end)}
            y2={y(cone.mid)}
            stroke={C.accent}
            strokeWidth={1.5}
            strokeDasharray="4 4"
          />
          <text
            x={x(cone.end) + 8}
            y={y(cone.high) - 6}
            fontSize={12}
            fill={C.muted}
            style={MONO}
          >
            {money(cone.high)} high
          </text>
          <text
            x={x(cone.end) + 8}
            y={y(cone.mid) + 4}
            fontSize={12}
            fill={C.accent}
            style={MONO}
          >
            {money(cone.mid)} likely
          </text>
          <text
            x={x(cone.end) + 8}
            y={y(cone.low) + 14}
            fontSize={12}
            fill={C.muted}
            style={MONO}
          >
            {money(cone.low)} low
          </text>
        </g>
      )}

      {/* today */}
      <line
        x1={tx}
        x2={tx}
        y1={M.top - 10}
        y2={RATE_TOP + RATE_H}
        stroke={C.muted}
        strokeDasharray="2 3"
      />
      <text
        x={tx}
        y={M.top - 16}
        fontSize={12}
        textAnchor="middle"
        fill={C.ink}
      >
        Today
      </text>

      {/* price */}
      <path
        d={g.priceLine}
        fill="none"
        stroke={C.navy}
        strokeWidth={2}
        strokeLinejoin="round"
      />

      {/* annotations */}
      {g.notes.map((a) => {
        const ax = x(a.point.date);
        const ay = y(a.point.value);
        type Anchor = "start" | "middle" | "end";
        const place: { dx: number; dy: number; anchor: Anchor } = {
          peak: { dx: -10, dy: -12, anchor: "end" },
          trough: { dx: 10, dy: 18, anchor: "start" },
          high: { dx: 0, dy: -14, anchor: "middle" },
          now: cone
            ? { dx: 10, dy: y(cone.low) - ay + 44, anchor: "start" }
            : { dx: 10, dy: 4, anchor: "start" },
        }[a.kind] as { dx: number; dy: number; anchor: Anchor };
        const [first, ...rest] = a.text.split(", ");
        return (
          <g key={a.kind}>
            <circle
              cx={ax}
              cy={ay}
              r={4}
              fill={C.navy}
              stroke={C.surface}
              strokeWidth={2}
            />
            <text
              x={ax + place.dx}
              y={ay + place.dy}
              fontSize={12}
              textAnchor={place.anchor}
              fill={C.ink}
            >
              {a.kind === "now" ? (
                <>
                  <tspan x={ax + place.dx}>{first}</tspan>
                  {rest.length > 0 && (
                    <tspan x={ax + place.dx} dy={16} fill={C.muted}>
                      {rest.join(", ")}
                    </tspan>
                  )}
                </>
              ) : (
                a.text
              )}
            </text>
          </g>
        );
      })}
    </svg>
  );
}