import { serverApi as api } from "./server";

export type Suburb = { name: string; state_abbr: string; has_timeline: boolean };

/** The suburb the landing page opens on, when it has data. */
export const HOME_SUBURB = "Bondi";

/** Suburbs that have a timeline, sorted by name. Fresh on every request. */
export async function getTimelineSuburbs(): Promise<string[]> {
  const { data, error } = await api.GET("/api/suburbs", { cache: "no-store" });
  if (error || !data) throw new Error("Suburb list request failed");
  return data.filter((s) => s.has_timeline).map((s) => s.name);
}

/** HOME_SUBURB if it has data, otherwise the first suburb that does. */
export function homeSuburb(suburbs: string[]): string | null {
  return suburbs.includes(HOME_SUBURB) ? HOME_SUBURB : (suburbs[0] ?? null);
}
