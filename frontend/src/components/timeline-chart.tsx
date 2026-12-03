"use client";

/**
 * The timeline: median price on top, RBA cash rate underneath, one shared time axis.
 * Hand-built SVG. d3 only does the maths (scales, path strings); React draws everything.
 * Drawn in real pixels at the measured width, so text stays 11-13px on any screen.
 * Under COMPACT_BELOW px wide it switches to a phone layout: shorter, fewer ticks,
 * forecast labels moved out of the SVG into a line of text underneath.
 */
import { scaleLinear, scaleTime } from "d3-scale";
import { curveStepAfter, line } from "d3-shape";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";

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

/** Chart widths below this get the phone layout. Matches the placeholder breakpoint below. */
const COMPACT_BELOW = 610;

type Layout = {
  w: number;
  compact: boolean;
  m: { left: number; right: number; top: number };
  priceH: number;
  rateTop: number;
  rateH: number;
  h: number;
  font: number;
};

function layout(w: number): Layout {
  const compact = w < COMPACT_BELOW;
  const m = compact ? { left: 44, right: 12, top: 56 } : { left: 64, right: 170, top: 44 };
  const priceH = compact ? 210 : 380;
  const rateH = compact ? 64 : 110;
  const rateTop = m.top + priceH + (compact ? 46 : 64);
  return { w, compact, m, priceH, rateTop, rateH, h: rateTop + rateH + (compact ? 30 : 36), font: compact ? 11 : 12 };
}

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

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;

/** Index of the price point in the same month as `iso` (YYYY-MM-DD), or -1. */
function monthIndex(price: Pt[], when: string | null): number {
  if (!when) return -1;
  const [y, m] = when.split("-").map(Number);
  return price.findIndex((p) => p.date.getFullYear() === y && p.date.getMonth() + 1 === m);
}

type Props = {
  t: Timeline;
  view: View;
  /** The time-capsule purchase date from the API (capsule.bought), or null. */
  bought: string | null;
};

/**
 * Measures its own width, then draws. Until the first measurement (server render, first
 * paint) it holds the space with an empty box of the right height, so nothing jumps.
 */
export function TimelineChart(props: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setW(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    // 706px viewport = 610px of chart width once page and panel padding come off.
    // Heights match what Chart draws: 512 on phones (with the facts below), 634 otherwise.
    <div ref={box} className={w === null ? "h-[512px] min-[706px]:h-[634px]" : undefined}>
      {w !== null && <Chart {...props} L={layout(w)} />}
    </div>
  );
}

function Chart({ t, view, bought, L }: Props & { L: Layout }) {
  const { m, w, compact, font } = L;
  const plotBottom = L.rateTop + L.rateH;

  const g = useMemo(() => {
    const price = priceSeries(t, view);
    const start = price[0].date;
    const today = price[price.length - 1].date;
    const cone = forecastCone(t, view, price);
    const end = cone ? addMonths(cone.end, compact ? 1 : 2) : addMonths(today, 6);

    const values = price.map((p) => p.value).concat(cone ? [cone.high, cone.low] : []);
    const x = scaleTime().domain([start, end]).range([m.left, w - m.right]);
    const y = scaleLinear()
      .domain([Math.min(...values) * 0.9, Math.max(...values) * 1.06])
      .nice(compact ? 4 : 5)
      .range([m.top + L.priceH, m.top]);

    const cash = cashSteps(t, start, today);
    const rateMax = Math.max(5, Math.ceil(Math.max(...cash.map((p) => p.value))));
    const yr = scaleLinear().domain([0, rateMax]).range([plotBottom, L.rateTop]);

    const shading = tighteningPeriods(t, start, today);
    let widest = -1;
    let widestW = 0;
    shading.forEach((p, i) => {
      const pw = x(p.to) - x(p.from);
      if (pw > widestW) {
        widestW = pw;
        widest = i;
      }
    });

    const notes = annotations(t, view, price, (v) => money(v), (v) => signedPct(v, 1), monthYear)
      // Phones: keep the fall (peak and trough). "High" and "now" crowd the forecast; "now" moves below.
      .filter((a) => !compact || a.kind === "peak" || a.kind === "trough");
    const dd = view === "real" ? t.drawdown_real : t.drawdown_nominal;

    return {
      price,
      today,
      cone,
      x,
      y,
      yr,
      rateMax,
      priceLine: line<Pt>().x((p) => x(p.date)).y((p) => y(p.value))(price) ?? "",
      cashLine:
        line<Pt>()
          .x((p) => x(p.date))
          .y((p) => yr(p.value))
          .curve(curveStepAfter)(cash) ?? "",
      cashNow: cash[cash.length - 1].value,
      shading,
      widest,
      notes,
      fall: signedPct(dd.max_drawdown_pct, 1),
      offHigh: dd.current_drawdown_pct,
      years: x.ticks(compact ? 4 : 8),
      priceTicks: y.ticks(compact ? 4 : 5),
    };
  }, [t, view, w, compact, m.left, m.right, m.top, L.priceH, L.rateTop, plotBottom]);

  const { x, y, yr, cone } = g;

  // ---- time capsule marker ----
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [pending, startTransition] = useTransition();
  const svgRef = useRef<SVGSVGElement>(null);
  const keyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [drag, setDrag] = useState<number | null>(null); // index while dragging
  const [chosen, setChosen] = useState<number | null>(null); // released, waiting for the server
  const [focused, setFocused] = useState(false);
  const committed = monthIndex(g.price, bought);
  const idx = drag ?? (pending && chosen !== null ? chosen : committed);
  const lastIdx = g.price.length - 1;

  /** Screen x to the nearest monthly point. The SVG is drawn 1:1, so only the left offset matters. */
  function nearest(clientX: number): number {
    const svg = svgRef.current;
    if (!svg) return committed;
    const at = x.invert(clientX - svg.getBoundingClientRect().left).getTime();
    let best = 0;
    for (let i = 1; i < g.price.length; i++) {
      if (Math.abs(g.price[i].date.getTime() - at) < Math.abs(g.price[best].date.getTime() - at)) best = i;
    }
    return Math.min(best, lastIdx - 1); // buying "today" says nothing
  }

  /** Put the month in the URL; the server recomputes the capsule panel. */
  function commit(i: number) {
    const d = g.price[i].date;
    const q = new URLSearchParams(search.toString());
    q.set("bought", `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
    setChosen(i);
    startTransition(() => router.replace(`${pathname}?${q}`, { scroll: false }));
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1, PageDown: -12, PageUp: 12 }[e.key];
    let next: number | null = null;
    if (step !== undefined) next = Math.max(0, Math.min(lastIdx - 1, idx + step));
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = lastIdx - 1;
    if (next === null) return;
    e.preventDefault();
    setDrag(next);
    if (keyTimer.current) clearTimeout(keyTimer.current);
    keyTimer.current = setTimeout(() => {
      commit(next);
      setDrag(null);
    }, 400); // wait for the keys to settle, then fetch once
  }

  const tx = x(g.today);
  const summary = `${t.suburb} median ${t.property_type} price${view === "real" ? " after inflation" : ""}, ${monthYear(t.nominal[0].date)} to ${monthYear(t.as_of)}, with the RBA cash rate.`;
  const last = g.price[lastIdx];

  return (
    <>
      <svg
        ref={svgRef}
        width={w}
        height={L.h}
        viewBox={`0 0 ${w} ${L.h}`}
        className="block select-none"
        role="group"
        aria-label={summary}
        // Move and release live on the whole SVG: the pointer is captured here once a drag starts.
        onPointerMove={(e) => {
          if (drag !== null) setDrag(nearest(e.clientX));
        }}
        onPointerUp={() => {
          if (drag !== null) commit(drag);
          setDrag(null);
        }}
        // A vertical swipe on a phone becomes a page scroll; the browser cancels the drag.
        onPointerCancel={() => setDrag(null)}
      >
        {/* tightening cycles, behind everything, spanning both panels */}
        {g.shading.map((p, i) => (
          <g key={i}>
            <rect
              x={x(p.from)}
              y={m.top}
              width={Math.max(2, x(p.to) - x(p.from))}
              height={plotBottom - m.top}
              fill={C.shade}
            />
            {i === g.widest && !compact && (
              <text x={x(p.from)} y={m.top - 16} fontSize={font} fill={C.muted}>
                Rates rising
              </text>
            )}
          </g>
        ))}

        {/* price grid */}
        {g.priceTicks.map((v) => (
          <g key={v}>
            <line x1={m.left} x2={w - m.right} y1={y(v)} y2={y(v)} stroke={C.line} />
            <text x={m.left - 8} y={y(v) + 4} fontSize={font} textAnchor="end" fill={C.muted} style={MONO}>
              {money(v, 1)}
            </text>
          </g>
        ))}

        {/* rate grid */}
        {[0, g.rateMax / 2, g.rateMax].map((v) => (
          <g key={v}>
            <line x1={m.left} x2={w - m.right} y1={yr(v)} y2={yr(v)} stroke={C.line} />
            <text x={m.left - 8} y={yr(v) + 4} fontSize={font} textAnchor="end" fill={C.muted} style={MONO}>
              {v}%
            </text>
          </g>
        ))}
        <text x={m.left} y={L.rateTop - 12} fontSize={font} fill={C.ink}>
          RBA cash rate
        </text>

        {/* years */}
        {g.years.map((d) => (
          <text
            key={d.getTime()}
            x={x(d)}
            y={L.h - 10}
            fontSize={font}
            textAnchor="middle"
            fill={C.muted}
            style={MONO}
          >
            {d.getFullYear()}
          </text>
        ))}

        {/* cash rate: label right of today on desktop, above the line's end on phones */}
        <path d={g.cashLine} fill="none" stroke={C.muted} strokeWidth={1.5} />
        <text
          x={compact ? tx - 4 : tx + 8}
          y={compact ? yr(g.cashNow) - 6 : yr(g.cashNow) + 4}
          fontSize={compact ? 12 : 13}
          textAnchor={compact ? "end" : "start"}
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
            {!compact && (
              <>
                <text x={x(cone.end) + 8} y={y(cone.high) - 6} fontSize={font} fill={C.muted} style={MONO}>
                  {money(cone.high)} high
                </text>
                <text x={x(cone.end) + 8} y={y(cone.mid) + 4} fontSize={font} fill={C.accent} style={MONO}>
                  {money(cone.mid)} likely
                </text>
                <text x={x(cone.end) + 8} y={y(cone.low) + 14} fontSize={font} fill={C.muted} style={MONO}>
                  {money(cone.low)} low
                </text>
              </>
            )}
          </g>
        )}

        {/* today */}
        <line x1={tx} x2={tx} y1={m.top - 10} y2={plotBottom} stroke={C.muted} strokeDasharray="2 3" />
        <text x={tx} y={m.top - 16} fontSize={font} textAnchor={compact ? "end" : "middle"} fill={C.ink}>
          Today
        </text>

        {/* price */}
        <path d={g.priceLine} fill="none" stroke={C.navy} strokeWidth={2} strokeLinejoin="round" />

        {/* annotations */}
        {g.notes.map((a) => {
          const ax = x(a.point.date);
          const ay = y(a.point.value);
          type Anchor = "start" | "middle" | "end";
          type Place = { dx: number; dy: number; anchor: Anchor };
          const place: Place = {
            peak: { dx: -10, dy: -12, anchor: "end" },
            // Phones: just the fall, tucked right of the dot, under the recovery.
            trough: compact ? { dx: 10, dy: 16, anchor: "start" } : { dx: 10, dy: 18, anchor: "start" },
            high: { dx: 0, dy: -14, anchor: "middle" },
            now: cone
              ? { dx: 10, dy: y(cone.low) - ay + 44, anchor: "start" }
              : { dx: 10, dy: 4, anchor: "start" },
          }[a.kind] as Place;
          const [first, ...rest] = a.text.split(", ");
          // Phones: short labels, so they clear the capsule line and the edges.
          const label = !compact
            ? a.text
            : a.kind === "trough"
              ? g.fall
              : `Peak ${money(a.point.value)}`;
          return (
            <g key={a.kind}>
              <circle cx={ax} cy={ay} r={4} fill={C.navy} stroke={C.surface} strokeWidth={2} />
              <text x={ax + place.dx} y={ay + place.dy} fontSize={font} textAnchor={place.anchor} fill={C.ink}>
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
                  label
                )}
              </text>
            </g>
          );
        })}

        {/* drag surface: anywhere on the history picks a month. pan-y keeps vertical page scroll. */}
        <rect
          x={m.left}
          y={m.top}
          width={Math.max(0, tx - m.left)}
          height={plotBottom - m.top}
          fill="transparent"
          style={{ cursor: "ew-resize", touchAction: "pan-y" }}
          onPointerDown={(e) => {
            svgRef.current?.setPointerCapture(e.pointerId);
            setDrag(nearest(e.clientX));
          }}
        />

        {/* time capsule marker */}
        {idx >= 0 &&
          (() => {
            const p = g.price[idx];
            const mx = x(p.date);
            const my = y(p.value);
            const leftHalf = mx < (m.left + tx) / 2;
            const lx = mx + (leftHalf ? 10 : -10);
            const anchor = leftHalf ? "start" : "end";
            // Phones: the label sits above the plot, clear of the line and the annotations.
            const ly = compact ? m.top - 36 : m.top + 16;
            return (
              <g pointerEvents="none">
                <line x1={mx} x2={mx} y1={compact ? ly + 24 : m.top} y2={plotBottom} stroke={C.accent} strokeWidth={1.5} />
                <text x={lx} y={ly} fontSize={compact ? 12 : 13} textAnchor={anchor} fill={C.accent}>
                  <tspan fontWeight={600}>Bought {monthYear(iso(p.date))}</tspan>
                  <tspan style={MONO}>
                    {"  "}
                    {money(p.value)}
                  </tspan>
                  <tspan x={lx} dy={16} fontSize={font} fill={C.muted}>
                    {pending ? "Updating…" : compact ? "Drag sideways to change" : "Drag, or use ← →"}
                  </tspan>
                </text>
                {focused && (
                  <circle cx={mx} cy={my} r={12} fill="none" stroke={C.accent} strokeOpacity={0.35} strokeWidth={4} />
                )}
              </g>
            );
          })()}
        {idx >= 0 && (
          <circle
            cx={x(g.price[idx].date)}
            cy={y(g.price[idx].value)}
            r={compact ? 8 : 7}
            fill={C.accent}
            stroke={C.surface}
            strokeWidth={3}
            tabIndex={0}
            role="slider"
            aria-label="Purchase month for the time capsule"
            aria-valuemin={0}
            aria-valuemax={lastIdx - 1}
            aria-valuenow={idx}
            aria-valuetext={`${monthYear(iso(g.price[idx].date))}, ${money(g.price[idx].value)}`}
            style={{ cursor: "ew-resize", outline: "none", touchAction: "pan-y" }}
            onKeyDown={onKeyDown}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onPointerDown={(e) => {
              svgRef.current?.setPointerCapture(e.pointerId);
              setDrag(idx);
            }}
          />
        )}
      </svg>

      {/* Phones: what the SVG had no room to say. One fact per row, so nothing wraps. */}
      {compact && (
        <dl className="tabular mt-4 space-y-1 font-mono text-[13px]">
          <Row label="Now" value={money(last.value)} />
          {g.offHigh < 0 && <Row label="Below the high" value={signedPct(g.offHigh, 1)} />}
          {cone && <Row label="Likely in 12 months" value={money(cone.mid)} accent />}
          {cone && <Row label="Forecast range" value={`${money(cone.low)} to ${money(cone.high)}`} />}
        </dl>
      )}
    </>
  );
}

function Row({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-ink-muted">{label}</dt>
      <dd className={accent ? "text-accent" : "text-ink"}>{value}</dd>
    </div>
  );
}
