/**
 * Microburbs' attribution, as their API terms ask (clause 2.3): on each view that shows
 * their data, visible without hovering or clicking, with a link to microburbs.com.au.
 */
export const MICROBURBS_URL = "https://www.microburbs.com.au";

export function DataCredit({ className = "" }: { className?: string }) {
  return (
    <p className={`text-xs text-ink-muted ${className}`}>
      Data:{" "}
      <a
        href={MICROBURBS_URL}
        target="_blank"
        rel="noopener"
        className="font-medium text-ink underline decoration-line underline-offset-2 hover:decoration-ink"
      >
        Microburbs
      </a>
    </p>
  );
}
