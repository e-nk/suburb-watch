"use client"; // Error boundaries must be Client Components

import Link from "next/link";
import { useTransition } from "react";

/**
 * Shown when a page fails to render, usually because the API didn't answer in time.
 * Sits inside the root layout, so the header and footer stay. `retry` re-fetches the page.
 */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  const [pending, start] = useTransition();
  // Server errors arrive with a digest: the id that matches the line in the hosting logs.
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;
  return (
    <main className="mx-auto w-full max-w-[1200px] px-6 pt-20 pb-24">
      <div className="max-w-xl space-y-5">
        <h1 className="text-4xl font-semibold tracking-tight">This page didn&apos;t load.</h1>
        <p className="text-lg leading-relaxed text-ink-muted">
          The price data didn&apos;t arrive in time. That&apos;s usually a brief hiccup, so trying
          again tends to work.
        </p>
        <div className="flex flex-wrap items-center gap-4 pt-2">
          <button
            type="button"
            onClick={() => start(() => retry())}
            disabled={pending}
            className="h-11 rounded-control bg-ink px-5 font-medium text-white hover:opacity-90 disabled:opacity-60"
          >
            {pending ? "Trying again…" : "Try again"}
          </button>
          <Link href="/" className="text-sm font-medium text-accent hover:underline">
            Go to the home page
          </Link>
        </div>
        {digest && <p className="pt-6 font-mono text-xs text-ink-muted">Reference {digest}</p>}
      </div>
    </main>
  );
}
