/** One line of a financial summary: label, optional note under it, figure on the right. */
export function DataRow({
  label,
  note,
  value,
  tone = "ink",
}: {
  label: string;
  note?: string;
  value: string;
  tone?: "ink" | "gain" | "loss";
}) {
  const color = { ink: "text-ink", gain: "text-gain", loss: "text-loss" }[tone];
  return (
    <div className="flex items-start justify-between gap-6 border-b border-line py-3 last:border-b-0">
      <div className="min-w-0">
        <div className="text-sm">{label}</div>
        {note && <div className="mt-0.5 text-xs text-ink-muted">{note}</div>}
      </div>
      <div className={`tabular shrink-0 text-right font-mono text-sm ${color}`}>{value}</div>
    </div>
  );
}