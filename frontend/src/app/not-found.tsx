import Link from "next/link";

/** Unknown address, or a suburb we don't have price history for. */
export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-[1200px] px-6 pt-20 pb-24">
      <div className="max-w-xl space-y-5">
        <h1 className="text-4xl font-semibold tracking-tight">We don&apos;t have that suburb yet.</h1>
        <p className="text-lg leading-relaxed text-ink-muted">
          Either the address is wrong, or we don&apos;t have price history for this suburb so far.
          Pick one from the list instead.
        </p>
        <Link
          href="/"
          className="inline-flex h-11 items-center rounded-control bg-ink px-5 font-medium text-white hover:opacity-90"
        >
          Choose a suburb
        </Link>
      </div>
    </main>
  );
}
