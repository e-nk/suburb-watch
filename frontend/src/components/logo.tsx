/**
 * The Suburb Watch mark: two roofs that are also a rising price line. The dot is today.
 * Drawn once on a 24×24 grid. The bare mark sits beside the wordmark; the tiled mark is the
 * favicon, phone icon and email logo (src/app/icon.svg and public/ carry copies of it).
 */

const ROOFLINE = "3,18.5 8.5,12 12,15.5 18,7.5";

/** Bare mark, accent blue on whatever is behind it. */
export function Mark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className={className}>
      <polyline
        points={ROOFLINE}
        fill="none"
        stroke="var(--sw-accent)"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="7.5" r="2.3" fill="var(--sw-accent)" />
    </svg>
  );
}

/** Mark on a rounded accent tile, white line. For app-icon-like places. */
export function MarkTile({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className={className}>
      <rect width="24" height="24" rx="6" fill="var(--sw-accent)" />
      <g transform="translate(2.4 2.4) scale(0.8)">
        <polyline
          points={ROOFLINE}
          fill="none"
          stroke="#fff"
          strokeWidth={2.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="18" cy="7.5" r="2.3" fill="#fff" />
      </g>
    </svg>
  );
}
