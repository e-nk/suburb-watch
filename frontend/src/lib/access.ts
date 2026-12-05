/**
 * Private-preview access. Microburbs' terms keep their data away from the open web
 * (clauses 2.2, 6.1) and their test data away from end users (9.2), so the whole site sits
 * behind an access code. With ACCESS_CODE unset (local dev) everything stays open.
 *
 * The cookie holds a SHA-256 of the code, never the code itself. Changing ACCESS_CODE
 * signs everyone out, because their stored hash stops matching.
 */
export const ACCESS_COOKIE = "sw_access";
export const ACCESS_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export async function hashCode(code: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code.trim()));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** True when the site is open (no code set) or the given hash matches the code. */
export async function accessGranted(cookieHash: string | undefined): Promise<boolean> {
  const code = process.env.ACCESS_CODE;
  if (!code) return true;
  return cookieHash !== undefined && cookieHash === (await hashCode(code));
}

/** Only same-site paths after sign-in: "/suburbs/Bondi", never "https://elsewhere". */
export function safeNext(next: string | null | undefined): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}
