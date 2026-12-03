import { Suspense } from "react";

import { api } from "@/lib/api/client";

/*
 * PLUMBING CHECK ONLY. This page proves the typed API connection works end to end.
 * Its look is deliberately bare: the real UI gets built from the Figma screens.
 */
export default function Home() {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-16">
      <h1 className="text-2xl font-semibold">Suburb Watch</h1>
      <p className="mt-1 text-ink-muted">Scaffold: API connection check</p>
      <Suspense fallback={<p className="mt-8 text-ink-muted">Loading suburbs…</p>}>
        <SuburbList />
      </Suspense>
    </main>
  );
}

async function SuburbList() {
  let suburbs: Awaited<ReturnType<typeof fetchSuburbs>>;
  try {
    suburbs = await fetchSuburbs();
  } catch {
    return (
      <p className="mt-8 text-negative">
        Backend not reachable at {process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"}. Run{" "}
        <code>make dev-backend</code>.
      </p>
    );
  }

  if (suburbs.length === 0) {
    return <p className="mt-8">No suburbs yet. Run <code>make seed</code>.</p>;
  }

  return (
    <ul className="mt-8 divide-y divide-line border-y border-line">
      {suburbs.map((s) => (
        <li key={s.name} className="flex justify-between py-3">
          <span>{s.name}</span>
          <span className="font-mono text-sm text-ink-muted">
            {s.state_abbr} {s.postcode}
          </span>
        </li>
      ))}
    </ul>
  );
}

async function fetchSuburbs() {
  const { data, error } = await api.GET("/api/suburbs", { cache: "no-store" });
  if (error || !data) throw new Error("API error");
  return data;
}
