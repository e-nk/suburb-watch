import { WatchForm } from "@/components/watch-form";

/** The Monday email, pitched to whoever is reading. Agents hear about watching many suburbs. */
export function WatchPanel({ suburb, forClients = false }: { suburb: string; forClients?: boolean }) {
  return (
    <section
      id="watch"
      className="grid scroll-mt-8 gap-8 rounded-panel bg-tint-indigo p-8 md:grid-cols-2 md:p-10"
    >
      <div className="space-y-3">
        <h2 className="text-3xl font-semibold tracking-tight">Get {suburb} every Monday</h2>
        <p className="max-w-md text-ink-muted">
          {forClients
            ? "One short email covers every suburb you add: the median price, the 12-month forecast and how it moved since last week, and any change to the cash rate. Add a suburb from each client's shortlist."
            : "One short email: the median price, the 12-month forecast and how it moved since last week, and any change to the cash rate. Add more suburbs any time."}
        </p>
      </div>
      <div className="self-center">
        <WatchForm suburb={suburb} />
      </div>
    </section>
  );
}
