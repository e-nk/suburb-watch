"use client";

import { createContext, type ReactNode, type TransitionStartFunction, useContext, useTransition } from "react";

/**
 * Shared "navigation in progress" state for one page. Controls that reload the page's data
 * (the "Looking to … in …?" selects) start their navigation through here, and the region
 * dims until the new content arrives, so a slow server never looks like a frozen page.
 */
const Pending = createContext<{ pending: boolean; start: TransitionStartFunction } | null>(null);

export function PendingRegion({ children }: { children: ReactNode }) {
  const [pending, start] = useTransition();
  return (
    <Pending.Provider value={{ pending, start }}>
      <div
        aria-busy={pending}
        className={`transition-opacity duration-200 ${pending ? "pointer-events-none opacity-50 delay-100" : ""}`}
      >
        {children}
      </div>
    </Pending.Provider>
  );
}

/** The region's transition, or a local one when used outside a region. */
export function usePendingNavigation(): [boolean, TransitionStartFunction] {
  const shared = useContext(Pending);
  const local = useTransition();
  return shared ? [shared.pending, shared.start] : local;
}
