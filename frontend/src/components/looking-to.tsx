"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useOptimistic } from "react";

import {
  AUDIENCES,
  type Audience,
  COPY,
  DEFAULT_AUDIENCE,
} from "@/lib/audience";

import { usePendingNavigation } from "./pending";

type Props = {
  audience: Audience;
  suburb: string;
  /** Suburbs with a price history, in display order. */
  suburbs: string[];
  /** The landing page's default suburb, left out of the URL so the plain link stays clean. */
  homeSuburb?: string;
  /** "home": stays on the landing page. "suburb": moves between suburb pages. */
  mode: "home" | "suburb";
  size?: "hero" | "compact";
};

/**
 * "Looking to [buy a home] in [Bondi]?" The two blanks are native selects, styled as part
 * of the sentence: they work with a keyboard, a screen reader and a phone's picker for free.
 */
export function LookingTo({
  audience,
  suburb,
  suburbs,
  homeSuburb,
  mode,
  size = "hero",
}: Props) {
  const router = useRouter();
  const search = useSearchParams();
  const [pending, startTransition] = usePendingNavigation();
  // Show the visitor's pick at once. Without this the select snaps back to the server's
  // last answer until the new page arrives.
  const [shown, setShown] = useOptimistic({ audience, suburb });

  function go(nextAudience: Audience, nextSuburb: string) {
    const q = new URLSearchParams(search.toString());
    if (nextAudience === DEFAULT_AUDIENCE) q.delete("for");
    else q.set("for", nextAudience);
    // A purchase month picked for one suburb means nothing for another.
    if (nextSuburb !== suburb) q.delete("bought");
    let path: string;
    if (mode === "home") {
      if (nextSuburb === homeSuburb) q.delete("suburb");
      else q.set("suburb", nextSuburb);
      path = "/";
    } else {
      path = `/suburbs/${encodeURIComponent(nextSuburb)}`;
    }
    const qs = q.toString();
    startTransition(() => {
      setShown({ audience: nextAudience, suburb: nextSuburb });
      router.replace(qs ? `${path}?${qs}` : path, { scroll: false });
    });
  }

  const hero = size === "hero";
  const select =
    "cursor-pointer appearance-none bg-transparent pr-[0.7em] text-accent underline decoration-2 underline-offset-[0.18em] outline-none [field-sizing:content] focus-visible:decoration-[3px]";
  const chevron = (
    <svg
      aria-hidden
      viewBox="0 0 10 6"
      className="pointer-events-none absolute right-0 bottom-[0.32em] h-[0.28em] w-[0.5em] text-accent"
    >
      <path
        d="M1 1l4 4 4-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
    </svg>
  );

  return (
    <p
      className={
        hero
          ? "text-4xl leading-[1.15] font-semibold tracking-tight text-balance sm:text-6xl"
          : "text-lg leading-snug font-medium"
      }
      aria-busy={pending}
    >
      Looking to{" "}
      <span className="relative inline-block">
        <label htmlFor={`for-${size}`} className="sr-only">
          What you&apos;re looking to do
        </label>
        <select
          id={`for-${size}`}
          value={shown.audience}
          onChange={(e) => go(e.target.value as Audience, suburb)}
          className={select}
        >
          {AUDIENCES.map((a) => (
            <option key={a} value={a}>
              {COPY[a].verb}
            </option>
          ))}
        </select>
        {chevron}
      </span>{" "}
      in {/* nowrap keeps the "?" on the suburb's line */}
      <span className="whitespace-nowrap">
        <span className="relative inline-block">
          <label htmlFor={`suburb-${size}`} className="sr-only">
            Suburb
          </label>
          <select
            id={`suburb-${size}`}
            value={shown.suburb}
            onChange={(e) => go(audience, e.target.value)}
            className={select}
          >
            {suburbs.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          {chevron}
        </span>
        ?
      </span>
    </p>
  );
}
