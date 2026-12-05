import createClient from "openapi-fetch";

import type { components, paths } from "./schema";

/**
 * Typed client for the Django + Ninja API.
 * Types come from backend/openapi.json via `npm run gen:api`.
 * Change a Django schema, regenerate, and TypeScript flags every broken call site.
 */
// Trailing slashes trimmed: "https://x.app/" + "/api/..." would become "//api/...".
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(
  /\/+$/,
  "",
);

/**
 * For the visitor's browser: subscribe, unsubscribe. No key, so it can only reach the routes
 * that return no Microburbs data. Everything that reads data goes through ./server.ts.
 */
export const api = createClient<paths>({ baseUrl: API_URL });

export type Suburb = components["schemas"]["SuburbOut"];
export type SuburbDetail = components["schemas"]["SuburbDetailOut"];
export type Snapshot = components["schemas"]["SnapshotOut"];
export type Band = components["schemas"]["Band"];
export type SubscribeIn = components["schemas"]["SubscribeIn"];
