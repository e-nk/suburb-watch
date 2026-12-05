import "server-only";

import createClient from "openapi-fetch";

import { API_URL } from "./client";
import type { paths } from "./schema";

/**
 * For server components only. Carries FRONTEND_API_KEY, which the API requires on every data
 * route. "server-only" makes the build fail if a client component ever imports this file,
 * so the key can't end up in the browser by accident.
 */
const key = process.env.FRONTEND_API_KEY;

export const serverApi = createClient<paths>({
  baseUrl: API_URL,
  headers: key ? { "X-Api-Key": key } : {},
});
