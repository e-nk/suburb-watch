"use client";

import { useLinkStatus } from "next/link";
import type { ReactNode } from "react";

/**
 * Label for a <Link> that fades while its navigation is in flight. Must sit inside the Link:
 * useLinkStatus reads the nearest parent Link. Lets a server-rendered switch show feedback.
 */
export function LinkLabel({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus();
  return <span className={pending ? "opacity-50 transition-opacity delay-100" : ""}>{children}</span>;
}
