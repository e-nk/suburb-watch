import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy" };

/*
 * Plain-words privacy notice. Microburbs' API terms ask for one (clause 3.6), and anyone
 * giving us an email deserves one. Keep it true: update it whenever what we collect changes.
 * CONTACT_EMAIL is read on the server; set it in Vercel to show a contact address.
 */
export default function PrivacyPage() {
  const contact = process.env.CONTACT_EMAIL;
  const h2 = "mt-10 text-xl font-semibold tracking-tight";
  const p = "mt-3 leading-relaxed text-ink-muted";
  return (
    <main className="mx-auto w-full max-w-[1200px] px-6 pt-16 pb-24">
      <article className="max-w-2xl">
        <h1 className="text-4xl font-semibold tracking-tight">Privacy</h1>
        <p className="mt-4 text-lg leading-relaxed">
          Suburb Watch collects as little as it can, uses it only for what you
          asked for, and never sells it.
        </p>

        <h2 className={h2}>What we collect</h2>
        <ul className={`${p} list-disc space-y-2 pl-5`}>
          <li>
            <strong className="text-ink">
              Your email address and the suburbs you watch
            </strong>
            , when you sign up for the Monday email.
          </li>
          <li>
            <strong className="text-ink">Your answers</strong>, if you fill in a
            form that asks about what you&apos;re looking for.
          </li>
          <li>
            <strong className="text-ink">One cookie</strong> that remembers your
            access code, so you don&apos;t retype it. No advertising or tracking
            cookies.
          </li>
          <li>
            <strong className="text-ink">Standard server logs</strong> (IP
            address, browser, time), kept by our hosting providers for security.
          </li>
        </ul>

        <h2 className={h2}>What we use it for</h2>
        <p className={p}>
          Sending the emails you asked for, and deciding what to build next.
          Nothing else. No advertising, no selling, no sharing with anyone
          beyond the services below.
        </p>

        <h2 className={h2}>Who else handles it</h2>
        <p className={p}>
          Resend delivers the emails. Railway stores the database. Vercel serves
          the site. Their servers are outside Australia, in Singapore, Japan and
          the United States, so your details are stored and processed there.
        </p>

        <h2 className={h2}>How long we keep it</h2>
        <p className={p}>
          Until you unsubscribe. The unsubscribe link at the bottom of every
          email deletes your email address and your suburbs straight away, not
          just the subscription.
        </p>

        <h2 className={h2}>Your choices</h2>
        <p className={p}>
          You can ask what we hold about you, ask us to correct it, or ask us to
          delete it
          {contact ? (
            <>
              {" "}
              by writing to{" "}
              <a
                href={`mailto:${contact}`}
                className="text-ink underline underline-offset-2"
              >
                {contact}
              </a>
              .
            </>
          ) : (
            <>. Unsubscribing deletes everything tied to your email.</>
          )}
        </p>
      </article>
    </main>
  );
}
