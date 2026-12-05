import Link from "next/link";

import { MICROBURBS_URL } from "./data-credit";
import { Mark } from "./logo";

/** Mark, wordmark and the one action every page offers. */
export function SiteHeader() {
  return (
    <header className="mx-auto flex w-full max-w-[1200px] items-center justify-between px-6 py-5">
      <Link
        href="/"
        className="flex items-center gap-2 text-[17px] font-semibold tracking-tight"
      >
        <Mark size={26} />
        Suburb Watch
      </Link>
      <nav aria-label="Main" className="flex items-center gap-6 text-sm">
        <Link
          href="/#how"
          className="hidden text-ink-muted hover:text-ink sm:inline"
        >
          How it works
        </Link>
        <Link href="#watch" className="font-medium text-accent hover:underline">
          Monday email
        </Link>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mx-auto mt-16 w-full max-w-[1200px] border-t border-line px-6 py-8 text-xs leading-relaxed text-ink-muted">
      <p>
        Price, rent and forecast data by{" "}
        <a
          href={MICROBURBS_URL}
          target="_blank"
          rel="noopener"
          className="text-ink underline underline-offset-2"
        >
          Microburbs
        </a>
        , updated weekly. Inflation from the ABS consumer price index. Cash rate
        from the RBA.
      </p>
      <p className="mt-1">
        General information only, not financial advice.{" "}
        <Link href="/privacy" className="text-ink underline underline-offset-2">
          Privacy
        </Link>
      </p>
    </footer>
  );
}
