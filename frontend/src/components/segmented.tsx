import Link from "next/link";

import { LinkLabel } from "./link-pending";

export type SegmentOption = { label: string; href: string; selected: boolean };

/**
 * A two-or-more option switch built from links. Server-rendered: works without JavaScript,
 * keeps the choice in the URL (shareable, back button works) and needs no client state.
 * Flat: a grey track with the selected option as a white tile. No shadows.
 */
export function Segmented({ label, options }: { label: string; options: SegmentOption[] }) {
  return (
    <nav aria-label={label} className="inline-flex rounded-control bg-track p-[3px]">
      {options.map((o) => (
        <Link
          key={o.label}
          href={o.href}
          scroll={false}
          aria-current={o.selected ? "true" : undefined}
          className={
            "rounded-[8px] px-4 py-1.5 text-sm transition-colors " +
            (o.selected
              ? "bg-surface font-medium text-ink"
              : "text-ink-muted hover:text-ink")
          }
        >
          <LinkLabel>{o.label}</LinkLabel>
        </Link>
      ))}
    </nav>
  );
}

/** Build a URL for `path` with the current query, changed by `patch` (null removes a key). */
export function hrefWith(
  path: string,
  current: Record<string, string | undefined>,
  patch: Record<string, string | null>,
): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...current, ...patch })) {
    if (v !== null && v !== undefined && v !== "") q.set(k, v);
  }
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}
