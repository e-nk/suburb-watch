"use client";

import { useState } from "react";

import { api } from "@/lib/api/client";

type State =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "done"; email: string; suburbs: string[]; created: boolean }
  | { kind: "error"; message: string };

/**
 * "Watch this suburb": one email field, one button.
 * Posts to /api/subscribe. Watching a second suburb adds to the list, it never replaces it.
 */
export function WatchForm({ suburb }: { suburb: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState({ kind: "sending" });
    try {
      const { data, response } = await api.POST("/api/subscribe", {
        body: { email, suburbs: [suburb] },
      });
      if (!data) {
        // 422 covers both a malformed email and an unknown suburb.
        setState({
          kind: "error",
          message:
            response.status === 422
              ? "That email address doesn't look right."
              : "Something went wrong. Try again in a minute.",
        });
        return;
      }
      setState({ kind: "done", ...data });
    } catch {
      setState({ kind: "error", message: "Can't reach the server. Try again in a minute." });
    }
  }

  if (state.kind === "done") {
    const others = state.suburbs.filter((s) => s !== suburb);
    return (
      <div role="status" className="space-y-2">
        <p className="text-lg font-medium">You&apos;re watching {suburb}.</p>
        <p className="text-sm text-ink-muted">
          The digest goes to {state.email} on Monday mornings.
          {others.length > 0 && ` It also covers ${others.join(", ")}.`} Every email has a
          one-click unsubscribe.
        </p>
      </div>
    );
  }

  const sending = state.kind === "sending";
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row">
        <label htmlFor="watch-email" className="sr-only">
          Email address
        </label>
        <input
          id="watch-email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="h-11 flex-1 rounded-control border border-line bg-surface px-4 text-base outline-none focus:border-accent"
        />
        <button
          type="submit"
          disabled={sending}
          className="h-11 rounded-control bg-accent px-5 font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {sending ? "Adding…" : "Get the Monday email" }
        </button>
      </div>
      {state.kind === "error" && (
        <p role="alert" className="text-sm text-loss">
          {state.message}
        </p>
      )}
    </form>
  );
}
