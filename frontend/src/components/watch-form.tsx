"use client";

import { useState } from "react";

import { api } from "@/lib/api/client";

type State =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "done"; email: string; suburbs: string[]; added: string[]; emailSent: boolean }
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
      setState({
        kind: "done",
        email: data.email,
        suburbs: data.suburbs,
        added: data.added,
        emailSent: data.email_sent,
      });
    } catch {
      setState({ kind: "error", message: "Can't reach the server. Try again in a minute." });
    }
  }

  if (state.kind === "done") {
    const others = state.suburbs.filter((s) => s !== suburb);
    const also = others.length > 0 ? ` It also covers ${others.join(", ")}.` : "";
    // Three honest outcomes: emailed now, saved but the email failed, or already watching.
    const [title, body] =
      state.added.length === 0
        ? [
            `You're already watching ${suburb}.`,
            `It's in the Monday email to ${state.email}.${also}`,
          ]
        : state.emailSent
          ? [
              "Check your inbox.",
              `Your first ${suburb} email just went to ${state.email}, so you can see what to expect. From here it arrives every Monday morning.${also} Not there in a minute? Look in spam.`,
            ]
          : [
              `You're watching ${suburb}.`,
              `Your first email goes to ${state.email} on Monday morning.${also}`,
            ];
    return (
      <div role="status" className="space-y-2">
        <p className="text-lg font-medium">{title}</p>
        <p className="text-sm leading-relaxed text-ink-muted">
          {body} Every email has a one-click unsubscribe.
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
          {sending ? "Adding…" : "Get the Monday email"}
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
