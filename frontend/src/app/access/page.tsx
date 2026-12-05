import { Suspense } from "react";

import { safeNext } from "@/lib/access";

type Props = { searchParams: Promise<{ next?: string; error?: string }> };

export const metadata = { title: "Private preview" };

export default function AccessPage(props: Props) {
  return (
    <main className="mx-auto w-full max-w-[1200px] px-6 pt-20 pb-24">
      <div className="max-w-md space-y-5">
        <h1 className="text-4xl font-semibold tracking-tight">Suburb Watch is in private preview.</h1>
        <p className="text-lg leading-relaxed text-ink-muted">
          It runs on Microburbs&apos; test data, which their terms keep out of public view. Enter the
          access code you were given.
        </p>
        <Suspense>
          <AccessForm {...props} />
        </Suspense>
      </div>
    </main>
  );
}

async function AccessForm({ searchParams }: Props) {
  const { next, error } = await searchParams;
  return (
    <form method="post" action="/access/verify" className="space-y-3 pt-2">
      <input type="hidden" name="next" value={safeNext(next)} />
      <label htmlFor="code" className="block text-sm font-medium">
        Access code
      </label>
      <div className="flex gap-3">
        <input
          id="code"
          name="code"
          required
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "code-error" : undefined}
          className="h-11 flex-1 rounded-control border border-line bg-surface px-4 text-base outline-none focus:border-accent"
        />
        <button
          type="submit"
          className="h-11 rounded-control bg-ink px-5 font-medium text-white hover:opacity-90"
        >
          Continue
        </button>
      </div>
      {error && (
        <p id="code-error" role="alert" className="text-sm text-loss">
          That code didn&apos;t work. Check it and try again.
        </p>
      )}
    </form>
  );
}
