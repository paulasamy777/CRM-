import { PERMISSIONS, STAFF, TRIP_MANAGER } from "../../auth/permissions";
import type { AdminApi } from "../http";
import type { Preferences, StaffSession } from "../schemas/session";
import { currentMockUserId, MOCK_PREFERENCES_COOKIE, MOCK_SESSION_COOKIE, readMockPreferences } from "./cookie";
import { db } from "./db";
import { invalid, respond } from "./runtime";

export const MOCK_PASSWORD = "tripit-demo";

const preferences: Preferences = { theme: "system", density: "comfortable", range: null, tables: {} };

export const mockStaff: StaffSession[] = [
  {
    user: { id: "usr-mariam", name: "Mariam Adel", email: "admin@example.com", roleName: "Admin" },
    permissions: [...PERMISSIONS],
    scope: "all",
    preferences,
  },
  {
    user: { id: "usr-karim", name: "Karim Fouad", email: "staff@example.com", roleName: "Staff" },
    permissions: STAFF,
    scope: "all",
    preferences,
  },
  {
    user: { id: "usr-salma", name: "Salma Nabil", email: "manager@example.com", roleName: "Trip manager" },
    permissions: TRIP_MANAGER,
    scope: "assigned",
    preferences,
  },
];

export const findMockStaff = (id: string | undefined) => mockStaff.find((staff) => staff.user.id === id) ?? null;

/** The signed-in mock user. Falls back to the admin in tests, where there is no cookie. */
export const currentMockStaff = () => findMockStaff(currentMockUserId()) ?? mockStaff[0];

export const sessionMock: AdminApi["session"] = {
  signIn: ({ email, password }) =>
    respond(
      () => {
        const staff = mockStaff.find((item) => item.user.email === email.trim().toLowerCase());
        if (!staff || password !== MOCK_PASSWORD) throw invalid("The email or password is not right.");
        document.cookie = `${MOCK_SESSION_COOKIE}=${staff.user.id}; path=/; samesite=lax`;
        return undefined;
      },
      { write: true, open: true },
    ),
  signOut: () =>
    respond(
      () => {
        document.cookie = `${MOCK_SESSION_COOKIE}=; path=/; max-age=0`;
        return undefined;
      },
      { write: true },
    ),
  me: (signal) => respond(() => currentMockStaff(), { signal }),
  savePreferences: (input) =>
    respond(
      () => {
        const before = { ...preferences, ...readMockPreferences(document.cookie) };
        const after = { ...before, ...input, tables: { ...before.tables, ...input.tables } };
        document.cookie = `${MOCK_PREFERENCES_COOKIE}=${encodeURIComponent(JSON.stringify(after))}; path=/; max-age=31536000; samesite=lax`;
        return after;
      },
      { write: true },
    ),
  forgotPassword: () => respond(() => undefined, { write: true, open: true }),
  setPassword: () => respond(() => undefined, { write: true, open: true }),
  navCounts: (signal) => respond(() => ({ requests: db().requests.filter((request) => request.stage === "new").length, documents: db().bookings.filter((booking) => booking.document.status === "submitted").length }), { signal }),
};
