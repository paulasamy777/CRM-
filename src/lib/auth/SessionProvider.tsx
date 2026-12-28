"use client";

import { createContext, use, type ReactNode } from "react";
import type { StaffSession } from "../api/schemas/session";

const SessionContext = createContext<StaffSession | null>(null);

/** Makes the session the server loaded available to client components. It holds no token. */
export function SessionProvider({ session, children }: { session: StaffSession; children: ReactNode }) {
  return <SessionContext value={session}>{children}</SessionContext>;
}

export function useSession(): StaffSession {
  const session = use(SessionContext);
  if (!session) throw new Error("useSession needs a SessionProvider above it");
  return session;
}
