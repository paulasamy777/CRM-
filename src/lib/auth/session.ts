import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { MOCK_SESSION_COOKIE, readMockPreferences } from "../api/mock/cookie";
import { findMockStaff } from "../api/mock/session";
import type { StaffSession } from "../api/schemas/session";
import { USE_MOCK } from "../env";

/** The signed-in staff user, or null. Loaded once per request, however many components ask. */
export const getStaffSession = cache(async (): Promise<StaffSession | null> => {
  const store = await cookies();
  if (USE_MOCK) {
    const staff = findMockStaff(store.get(MOCK_SESSION_COOKIE)?.value);
    return staff && { ...staff, preferences: { ...staff.preferences, ...readMockPreferences(store.toString()) } };
  }

  // The backend runs in this app, so this is a function call and not a request.
  const { loadStaff, SESSION_COOKIE, toSession } = await import("@/server/session");
  const staff = await loadStaff(store.get(SESSION_COOKIE)?.value);
  return staff && toSession(staff);
});
