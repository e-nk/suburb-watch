import { serverApi as api } from "./server";
import type { components } from "./schema";

export type Timeline = components["schemas"]["TimelineOut"];
export type PropertyType = "house" | "unit";

export class TimelineNotFound extends Error {}
/** 422: a parameter the API rejected, e.g. a purchase month before the data starts. */
export class TimelineInvalid extends Error {}

/** Server-side fetch of one suburb's timeline. Fresh on every request (no cache). */
export async function getTimeline(
  name: string,
  opts: { type?: PropertyType; bought?: string } = {},
): Promise<Timeline> {
  const { data, error, response } = await api.GET("/api/suburbs/{name}/timeline", {
    params: {
      path: { name },
      query: { property_type: opts.type ?? "house", bought: opts.bought },
    },
    cache: "no-store",
  });
  const status = response.status;
  if (status === 404) throw new TimelineNotFound(name);
  if (status === 422) throw new TimelineInvalid(JSON.stringify(error));
  if (error || !data) throw new Error(`Timeline request failed: ${status}`);
  return data;
}
