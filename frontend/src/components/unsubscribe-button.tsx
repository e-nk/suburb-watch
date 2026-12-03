"use client";

import { useState } from "react";

import { api } from "@/lib/api/client";

type State =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "done"; email: string }
  | { kind: "error"; message: string };

/** One click, one POST. The API deletes the subscriber and every suburb they watched. */
export function UnsubscribeButton({ token }: { token: string }) {
  const [state, setState] = useState<State>({ kind: "idle" });

  async function confirm() {
    setState({ kind: "sending" });
    try {
      const { data, response } = await api.POST("/api/unsubscribe", { body: { token } });
      if (data) return setState({ kind: "done", email: data.email });
      setState({
        kind: "error",
        message:
          response.status === 400
            ? "This link is invalid or has already been used. If a newer digest arrives, use the link in that one."
            : "Something went wrong. Try again in a minute.",
      });
    } catch {
      setState({ kind: "error", message: "Can't reach the server. Try again in a minute." });
    }
  }

  if (state.kind === "done") {
    return (
      <p role="status" className="text-ink">
        Done. {state.email} won&apos;t get another digest, and we deleted the address.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-ink-muted">
        You&apos;ll stop getting the Monday email for every suburb you watch.
      </p>
      <button
        type="button"
        onClick={confirm}
        disabled={state.kind === "sending"}
        className="h-11 rounded-control bg-ink px-5 font-medium text-white hover:opacity-90 disabled:opacity-60"
      >
        {state.kind === "sending" ? "Unsubscribing…" : "Unsubscribe"}
      </button>
      {state.kind === "error" && (
        <p role="alert" className="text-sm text-loss">
          {state.message}
        </p>
      )}
    </div>
  );
}
