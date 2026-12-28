import { preferencesSchema, type Preferences } from "../schemas/session";

/** Holds the id of the signed-in mock user. Mock mode only: the real session cookie is HttpOnly. */
export const MOCK_SESSION_COOKIE = "tripit_mock_user";

export function currentMockUserId(): string | undefined {
  if (typeof document === "undefined") return undefined;
  const id = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(`${MOCK_SESSION_COOKIE}=`))
    ?.split("=")[1];
  return id || undefined;
}

export const MOCK_PREFERENCES_COOKIE = "tripit_mock_prefs";

/** Kept in a cookie so the server part of the mock sees the same preferences after a reload. */
export function readMockPreferences(cookies: string): Partial<Preferences> {
  const entry = cookies.split("; ").find((cookie) => cookie.startsWith(`${MOCK_PREFERENCES_COOKIE}=`));
  if (!entry) return {};
  try {
    return preferencesSchema.partial().parse(JSON.parse(decodeURIComponent(entry.slice(MOCK_PREFERENCES_COOKIE.length + 1))));
  } catch {
    return {};
  }
}
