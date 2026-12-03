/** Number formatting, in one place, so every screen speaks the same way. */

const MINUS = "−"; // typographic minus, not a hyphen

/** $4.08m, $855k, $950 */
export function money(value: number, digits = 2): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? MINUS : "";
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(digits)}m`;
  if (abs >= 10_000) return `${sign}$${Math.round(abs / 1_000)}k`;
  return `${sign}$${abs.toLocaleString("en-AU", { maximumFractionDigits: 0 })}`;
}

/** $4,080,000 */
export function moneyExact(value: number): string {
  return `$${Math.round(value).toLocaleString("en-AU")}`;
}

/** 4.35% (no sign) */
export function pct(value: number, digits = 2): string {
  return `${value.toFixed(digits).replace("-", MINUS)}%`;
}

/** +32.5% / −4.9% */
export function signedPct(value: number, digits = 1): string {
  const s = value.toFixed(digits);
  return value > 0 ? `+${s}%` : `${s.replace("-", MINUS)}%`;
}

/** Mar 2022 */
export function monthYear(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-AU", {
    month: "short",
    year: "numeric",
  });
}