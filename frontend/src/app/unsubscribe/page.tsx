import Link from "next/link";
import { Suspense } from "react";

import { UnsubscribeButton } from "@/components/unsubscribe-button";

type Props = { searchParams: Promise<{ token?: string | string[] }> };

/*
 * Landing page for the link in every digest. It never unsubscribes on page load:
 * mail scanners open links to check them, and they would unsubscribe people by accident.
 * The person confirms with one click, which sends a POST.
 */
export default function UnsubscribePage(props: Props) {
  return (
    <main className="mx-auto w-full max-w-[560px] px-6 py-24">
      <Suspense fallback={<p className="text-ink-muted">Loading…</p>}>
        <UnsubscribeContent {...props} />
      </Suspense>
    </main>
  );
}

async function UnsubscribeContent({ searchParams }: Props) {
  const raw = (await searchParams).token;
  const token = Array.isArray(raw) ? raw[0] : raw;
  return (
    <div className="space-y-6 rounded-panel border border-line bg-surface p-8">
      <h1 className="text-3xl font-semibold tracking-tight">Stop the weekly digest</h1>
      {token ? (
        <UnsubscribeButton token={token} />
      ) : (
        <p className="text-ink-muted">
          This link is missing its token. Use the unsubscribe link at the bottom of any digest.
        </p>
      )}
      <Link href="/" className="inline-block text-sm text-ink-muted underline">
        Back to Suburb Watch
      </Link>
    </div>
  );
}
