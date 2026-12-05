import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";

import { DataCredit } from "@/components/data-credit";
import { LookingTo } from "@/components/looking-to";
import { PendingRegion } from "@/components/pending";
import { HomeSkeleton } from "@/components/skeleton";
import { TimelineChart } from "@/components/timeline-chart";
import { WatchPanel } from "@/components/watch-panel";
import { getTimelineSuburbs, homeSuburb } from "@/lib/api/suburbs";
import {
  getTimeline,
  type Timeline,
  TimelineInvalid,
} from "@/lib/api/timeline";
import {
  type Audience,
  AUDIENCES,
  audienceFrom,
  COPY,
  leadLine,
} from "@/lib/audience";

/** Page width container. Bands run full width; their content sits in this. */
const WRAP = "mx-auto w-full max-w-[1200px] px-6";

/**
 * Where the two tints go. Hero in blue, email in indigo; or audiences in indigo, email in blue.
 * One band per tint keeps colour as punctuation, not wallpaper.
 */
const TINTS = {
  hero: "bg-tint-blue",
  audiences: "",
  how: "",
  email: "bg-tint-indigo",
};

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

/*
 * The landing page. The hero is a sentence the visitor completes: "Looking to [buy a home]
 * in [Bondi]?" Both blanks live in the URL (?for=, ?suburb=), and everything under the
 * hero answers that sentence with live numbers.
 */
export default function Home(props: Props) {
  return (
    <main className="w-full pb-8">
      <Suspense fallback={<HomeSkeleton />}>
        <PendingRegion>
          <HomeContent {...props} />
        </PendingRegion>
      </Suspense>
    </main>
  );
}

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

async function HomeContent({ searchParams }: Props) {
  const sp = await searchParams;
  await io(); // built per request: fresh data and today's date
  const audience = audienceFrom(one(sp.for));

  const suburbs = await getTimelineSuburbs();
  const home = homeSuburb(suburbs);
  if (!home) {
    return (
      <p className={`${WRAP} pt-16 text-ink-muted`}>
        Suburb data is on its way. Check back shortly.
      </p>
    );
  }
  const asked = one(sp.suburb);
  const suburb = asked && suburbs.includes(asked) ? asked : home;

  const bought = one(sp.bought) ?? `${new Date().getFullYear() - 10}-01`;
  let t: Timeline;
  try {
    t = await getTimeline(suburb, { bought });
  } catch (e) {
    if (!(e instanceof TimelineInvalid)) throw e;
    t = await getTimeline(suburb, {});
  }
  const copy = COPY[audience];
  const reportHref = (a: Audience) =>
    `/suburbs/${encodeURIComponent(suburb)}${a === "buy" ? "" : `?for=${a}`}`;
  const since = t.nominal[0].date.slice(0, 4);

  return (
    <>
      {/* Hero: the sentence, then what we'll show them. */}
      <section className={TINTS.hero}>
        <div className={`${WRAP} pt-12 pb-14 sm:pt-20 sm:pb-20`}>
          <LookingTo
            audience={audience}
            suburb={suburb}
            suburbs={suburbs}
            homeSuburb={home}
            mode="home"
          />
          <p
            className={`mt-6 max-w-2xl text-lg leading-relaxed sm:text-xl ${muted(TINTS.hero)}`}
          >
            {copy.pitch}
          </p>
        </div>
      </section>

      {/* The live answer for that sentence, straight on the page. */}
      <section className={`${WRAP} pt-12 sm:pt-16`}>
        <div
          className={`mb-6 flex flex-col gap-5 md:flex-row md:items-end md:justify-between ${TINTS.hero ? "" : "border-t border-line pt-8"}`}
        >
          <div className="max-w-3xl space-y-2">
            <h2 className="text-sm font-medium text-ink-muted">
              {t.suburb}, median house price since {since}
            </h2>
            <p className="text-xl leading-relaxed text-balance">
              {leadLine(audience, t)}
            </p>
          </div>
          <Link
            href={reportHref(audience)}
            className="shrink-0 self-start rounded-control bg-ink px-5 py-3 text-sm font-medium text-white hover:opacity-90 md:self-end"
          >
            {copy.cta(t.suburb)}
          </Link>
        </div>
        <TimelineChart
          t={t}
          view="nominal"
          bought={t.capsule?.bought ?? null}
        />
        <DataCredit className="mt-3" />
      </section>

      {/* One product, every side of a property decision. */}
      <section
        aria-labelledby="who-title"
        className={`mt-20 sm:mt-24 ${TINTS.audiences}`}
      >
        <div
          className={`${WRAP} ${TINTS.audiences ? "py-16 sm:py-20" : "border-t border-line pt-12"}`}
        >
          <h2
            id="who-title"
            className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl"
          >
            Every side of a property decision, from the same numbers.
          </h2>
          <p className={`mt-3 max-w-2xl ${muted(TINTS.audiences)}`}>
            Buying, selling, investing or staying put, the question is the same:
            what is this suburb&apos;s market doing? Each view starts with the
            answer that matters to you.
          </p>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {AUDIENCES.map((a) => (
              <li key={a}>
                <Link
                  href={reportHref(a)}
                  className={`flex h-full flex-col rounded-panel border bg-surface p-6 transition-colors hover:border-ink ${
                    a === audience ? "border-accent" : "border-line"
                  }`}
                >
                  <span className="text-sm text-ink-muted">{COPY[a].who}</span>
                  <span className="mt-2 text-xl font-semibold tracking-tight">
                    {COPY[a].question}
                  </span>
                  <span className="mt-3 flex-1 text-[15px] leading-relaxed text-ink-muted">
                    {COPY[a].pitch}
                  </span>
                  <span className="mt-5 text-sm font-medium text-accent">
                    {COPY[a].cta(t.suburb)} →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>


      {/* How it works, and what we won't do. */}
      <section
        id="how"
        aria-labelledby="how-title"
        className={`scroll-mt-8 ${TINTS.how} ${TINTS.audiences ? "mt-0" : "mt-20 sm:mt-24"}`}
      >
        <div
          className={`${WRAP} ${TINTS.audiences ? "pt-20 sm:pt-24" : "border-t border-line pt-12"}`}
        >
          <h2
            id="how-title"
            className="text-3xl font-semibold tracking-tight sm:text-4xl"
          >
            How it works
          </h2>
          <ol className="mt-10 grid gap-10 md:grid-cols-3">
            {[
              {
                n: "1",
                title: "Pick a suburb",
                body: "Choose where you're buying, selling or living, and what you're there to do.",
              },
              {
                n: "2",
                title: "See its whole story",
                body: `Prices since ${since} against interest rates, with inflation taken out on request. The 12-month forecast. The income it takes to buy. Whether the rent covers a mortgage.`,
              },
              {
                n: "3",
                title: "Hear when it moves",
                body: "A short email every Monday with the new price, the forecast and any rate change. Unsubscribe in one click.",
              },
            ].map((s) => (
              <li key={s.n} className="border-t-2 border-ink pt-5">
                <span className="font-mono text-sm text-ink-muted">{s.n}</span>
                <h3 className="mt-2 text-xl font-semibold tracking-tight">
                  {s.title}
                </h3>
                <p className="mt-2 leading-relaxed text-ink-muted">{s.body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-14 max-w-3xl border-l-2 border-accent pl-6">
            <h3 className="text-lg font-semibold">
              We show the evidence, not a verdict.
            </h3>
            <p className="mt-2 leading-relaxed text-ink-muted">
              We never tell you when to buy or sell. Every number comes with how
              it was worked out: prices and forecasts from Microburbs, updated
              weekly; inflation from the ABS; the cash rate from the RBA. Where
              a number rests on an assumption, like a 20% deposit, we say so
              next to it.
            </p>
          </div>
        </div>
      </section>

      <div className="mt-20 sm:mt-24">
        <WatchPanel
          suburb={t.suburb}
          forClients={audience === "advise"}
          tint={TINTS.email}
        />
      </div>
    </>
  );
}

/** Secondary text colour that stays readable on whatever the band behind it is. */
function muted(tint: string) {
  return tint ? "text-ink-soft" : "text-ink-muted";
}
