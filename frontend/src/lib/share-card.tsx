/**
 * The link preview card: what Slack, iMessage, LinkedIn and X show when someone shares a page.
 * 1200×630, drawn by next/og from the same palette as the site, with live numbers and a
 * sparkline of the real price history. If the API is down the card still renders, plainer.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { cacheLife } from "next/cache";
import { ImageResponse } from "next/og";

import { api } from "@/lib/api/client";
import { money, monthYear, pct, signedPct } from "@/lib/format";

export const CARD_SIZE = { width: 1200, height: 630 };

type CardData = {
  price: number;
  offHigh: number;
  highDate: string;
  forecastMid: number | null;
  points: number[];
};

/** Live numbers for the card, cached for an hour: fresh enough, without an API call per share. */
async function cardData(suburb: string): Promise<CardData | null> {
  "use cache";
  cacheLife("hours");
  try {
    const { data } = await api.GET("/api/suburbs/{name}/timeline", {
      params: { path: { name: suburb } },
    });
    if (!data || data.nominal.length < 2) return null;
    return {
      price: data.nominal[data.nominal.length - 1].value,
      offHigh: data.drawdown_nominal.current_drawdown_pct,
      highDate: data.drawdown_nominal.high_date,
      forecastMid: data.forecast?.mid_pct ?? null,
      points: data.nominal.map((p) => p.value),
    };
  } catch {
    return null; // never break a share because the API blinked
  }
}

/** Price history as one SVG path, scaled into a w×h box. */
function sparkPath(
  points: number[],
  w: number,
  h: number,
): { d: string; end: [number, number] } {
  const min = Math.min(...points);
  const max = Math.max(...points);
  const xy = points.map((v, i): [number, number] => [
    (i / (points.length - 1)) * w,
    h - ((v - min) / (max - min || 1)) * h,
  ]);
  const d = xy
    .map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ");
  return { d, end: xy[xy.length - 1] };
}

/**
 * The image renderer reads Geist's normal space as far too wide ("Looking  to").
 * Non-breaking spaces render at the right width, so all card text goes through this.
 * They also stop wrapping, so long lines are broken by hand.
 */
const nb = (s: string) => s.replace(/ /g, "\u00a0");
// The renderer also puts a space between neighbouring spans: "in" + suburb needs no space of its own.

const INK = "#0c0c0e";
const SOFT = "#55555c";
const ACCENT = "#4e4cff";
const NAVY = "#161139";
const BLUE = "#ddefff";

export async function shareCard(suburb: string) {
  const [regular, semibold, d] = await Promise.all([
    readFile(join(process.cwd(), "assets/fonts/Geist-Regular.ttf")),
    readFile(join(process.cwd(), "assets/fonts/Geist-SemiBold.ttf")),
    cardData(suburb),
  ]);
  const titleSize = suburb.length > 12 ? 64 : 76;
  const spark = d ? sparkPath(d.points, 430, 160) : null;

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "#fff",
        fontFamily: "Geist",
        color: INK,
      }}
    >
      {/* Top band: the same blue as the site's hero. */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          background: BLUE,
          padding: "52px 72px 46px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <svg width="44" height="44" viewBox="0 0 24 24">
            <rect width="24" height="24" rx="6" fill={ACCENT} />
            <g transform="translate(2.4 2.4) scale(0.8)">
              <polyline
                points="3,18.5 8.5,12 12,15.5 18,7.5"
                fill="none"
                stroke="#fff"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="18" cy="7.5" r="2.3" fill="#fff" />
            </g>
          </svg>
          <span style={{ fontSize: 30, fontWeight: 600, letterSpacing: -0.5 }}>
            {nb("Suburb Watch")}
          </span>
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 36,
            fontSize: titleSize,
            fontWeight: 600,
            letterSpacing: -2.5,
            lineHeight: 1.05,
          }}
        >
          <span>{nb("Looking to buy in")}</span>
          <span style={{ color: ACCENT }}>{nb(suburb)}</span>
          <span>?</span>
        </div>
      </div>

      {/* Bottom: the answer, and the shape of the last decade. */}
      <div
        style={{
          display: "flex",
          flex: 1,
          padding: "40px 72px 48px",
          alignItems: "flex-end",
          justifyContent: "space-between",
        }}
      >
        {d ? (
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 64, fontWeight: 600, letterSpacing: -2 }}>
              {money(d.price)}
            </span>
            <span style={{ fontSize: 26, color: SOFT, marginTop: 4 }}>
              {nb("median house price")}
            </span>
            <span style={{ fontSize: 26, marginTop: 18 }}>
              {nb(
                d.offHigh > -0.5
                  ? "At its high"
                  : `${pct(-d.offHigh, 1)} below the ${monthYear(d.highDate)} high`,
              )}
            </span>
            {d.forecastMid !== null && (
              <span style={{ fontSize: 26, marginTop: 4 }}>
                {nb(`Forecast ${signedPct(d.forecastMid)} over 12 months`)}
              </span>
            )}
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: 30,
              color: SOFT,
            }}
          >
            <span>{nb("Prices, the 12-month forecast,")}</span>
            <span>{nb("and what it takes to buy. Every Monday.")}</span>
          </div>
        )}
        {spark && (
          <svg width="446" height="176" viewBox="-8 -8 446 176">
            <path
              d={spark.d}
              fill="none"
              stroke={NAVY}
              strokeWidth="4"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <circle
              cx={spark.end[0]}
              cy={spark.end[1]}
              r="8"
              fill={ACCENT}
              stroke="#fff"
              strokeWidth="3"
            />
          </svg>
        )}
      </div>
    </div>,
    {
      ...CARD_SIZE,
      fonts: [
        { name: "Geist", data: regular, weight: 400, style: "normal" },
        { name: "Geist", data: semibold, weight: 600, style: "normal" },
      ],
    },
  );
}
