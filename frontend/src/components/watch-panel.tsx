import { WatchForm } from "@/components/watch-form";

/** The bottom-of-page call to action: what the digest contains, then the form. */
export function WatchPanel({ suburb }: { suburb: string }) {
  return (
    <section
      id="watch"
      className="grid scroll-mt-8 gap-8 rounded-panel bg-tint-indigo p-8 md:grid-cols-2 md:p-10"
    >
      <div className="space-y-3">
        <h2 className="text-3xl font-semibold tracking-tight">Watch {suburb}</h2>
        <p className="max-w-md text-ink-muted">
          One email on Monday mornings. The median price, the 12-month forecast range and how it
          moved since last week, and any change to the cash rate. Nothing else.
        </p>
      </div>
      <div className="self-center">
        <WatchForm suburb={suburb} />
      </div>
    </section>
  );
}
