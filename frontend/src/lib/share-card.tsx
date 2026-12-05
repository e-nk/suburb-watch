/**
 * The link preview card: what Slack, iMessage, LinkedIn and X show when someone shares a page.
 * 1200×630, drawn by next/og in the site's palette. Deliberately data-free: a preview is
 * public by nature, and Microburbs' terms keep their data off public surfaces. So it carries
 * the question and the promise, never a price.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";

export const CARD_SIZE = { width: 1200, height: 630 };

const nb = (s: string) => s.replace(/ /g, "\u00a0");
// The renderer also puts a space between neighbouring spans: "in" + suburb needs no space of its own.

const INK = "#0c0c0e";
const SOFT = "#55555c";
const ACCENT = "#4e4cff";
const NAVY = "#161139";
const BLUE = "#ddefff";

export async function shareCard(suburb: string) {
  const [regular, semibold] = await Promise.all([
    readFile(join(process.cwd(), "assets/fonts/Geist-Regular.ttf")),
    readFile(join(process.cwd(), "assets/fonts/Geist-SemiBold.ttf")),
  ]);
  const titleSize = suburb.length > 12 ? 64 : 76;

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

      {/* Bottom: the promise, and the mark drawn large. No prices: previews are public. */}
      <div
        style={{
          display: "flex",
          flex: 1,
          padding: "40px 72px 48px",
          alignItems: "flex-end",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: 34, fontWeight: 600, letterSpacing: -0.8 }}>
            {nb("Where prices have been, where they're heading,")}
          </span>
          <span style={{ fontSize: 34, fontWeight: 600, letterSpacing: -0.8 }}>
            {nb("and what it takes to buy.")}
          </span>
          <span style={{ fontSize: 24, color: SOFT, marginTop: 18 }}>
            {nb("Private preview · Data: Microburbs")}
          </span>
        </div>
        <svg width="250" height="170" viewBox="2 6 18 14">
          <polyline
            points="3,18.5 8.5,12 12,15.5 18,7.5"
            fill="none"
            stroke={NAVY}
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="7.5" r="1.25" fill={ACCENT} />
        </svg>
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
