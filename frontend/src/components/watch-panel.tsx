import { WatchForm } from "@/components/watch-form";

/**
 * The Monday email, pitched to whoever is reading. A full-width tinted band.
 * Agents hear about watching many suburbs.
 */
export function WatchPanel({
  suburb,
  forClients = false,
  tint = "bg-tint-indigo",
}: {
  suburb: string;
  forClients?: boolean;
  tint?: string;
}) {
  return (
    <section id="watch" className={`scroll-mt-8 ${tint}`}>
      <div className="mx-auto grid w-full max-w-[1200px] gap-8 px-6 py-14 md:grid-cols-2 md:py-16">
        <div className="space-y-3">
          <h2 className="text-3xl font-semibold tracking-tight">Get {suburb} every Monday</h2>
          <p className="max-w-md text-ink-soft">
            {forClients
              ? "One short email covers every suburb you add: the median price, the 12-month forecast and how it moved since last week, and any change to the cash rate. Add a suburb from each client's shortlist."
              : "One short email: the median price, the 12-month forecast and how it moved since last week, and any change to the cash rate. Add more suburbs any time."}
          </p>
        </div>
        <div className="self-center">
          <WatchForm suburb={suburb} />
        </div>
      </div>
    </section>
  );
}
