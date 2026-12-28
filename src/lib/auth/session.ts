import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { MOCK_SESSION_COOKIE, readMockPreferences } from "../api/mock/cookie";
import { findMockStaff } from "../api/mock/session";
import { staffSessionSchema, type StaffSession } from "../api/schemas/session";
import { USE_MOCK } from "../env";

/** The signed-in staff user, or null. Loaded once per request, however many components ask. */
export const getStaffSession = cache(async (): Promise<StaffSession | null> => {
  const store = await cookies();
  if (USE_MOCK) {
    const staff = findMockStaff(store.get(MOCK_SESSION_COOKIE)?.value);
    return staff && { ...staff, preferences: { ...staff.preferences, ...readMockPreferences(store.toString()) } };
  }

  const response = await fetch(`${process.env.API_ORIGIN}/api/admin/me`, {
    headers: { cookie: store.toString(), accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("Could not load the session");
  return staffSessionSchema.parse(await response.json());
});
