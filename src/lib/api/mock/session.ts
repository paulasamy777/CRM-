import type { PermissionKey } from "../../auth/permissions";
import { PERMISSIONS } from "../../auth/permissions";
import type { AdminApi } from "../http";
import type { Preferences, StaffSession } from "../schemas/session";
import { db } from "./db";
import { invalid, respond } from "./runtime";

/** Holds the id of the signed-in mock user. Mock mode only: the real session cookie is HttpOnly. */
export const MOCK_SESSION_COOKIE = "tripit_mock_user";
export const MOCK_PASSWORD = "tripit-demo";

const STAFF: PermissionKey[] = [
  "today.view",
  "requests.view",
  "requests.manage",
  "bookings.view",
  "bookings.manage",
  "documents.review",
  "payments.view",
  "payments.record",
  "trips.view",
  "trips.manage",
  "logistics.view",
  "logistics.manage",
  "schools.view",
  "families.view",
  "directory.manage",
  "reports.view",
  "exports.run",
];
const TRIP_MANAGER: PermissionKey[] = ["today.view", "bookings.view", "trips.view", "logistics.view", "logistics.manage", "field.use"];

const preferences: Preferences = { theme: "system", density: "comfortable", range: null };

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

export function currentMockUserId(): string | undefined {
  if (typeof document === "undefined") return undefined;
  return document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(`${MOCK_SESSION_COOKIE}=`))
    ?.split("=")[1];
}

/** The signed-in mock user. Falls back to the admin in tests, where there is no cookie. */
export const currentMockStaff = () => findMockStaff(currentMockUserId()) ?? mockStaff[0];

let saved: Partial<Preferences> = {};

export const sessionMock: AdminApi["session"] = {
  signIn: ({ email, password }) =>
    respond(
      () => {
        const staff = mockStaff.find((item) => item.user.email === email.trim().toLowerCase());
        if (!staff || password !== MOCK_PASSWORD) throw invalid("The email or password is not right.");
        document.cookie = `${MOCK_SESSION_COOKIE}=${staff.user.id}; path=/; samesite=lax`;
        return undefined;
      },
      { write: true },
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
        saved = { ...saved, ...input };
        return { ...preferences, ...saved };
      },
      { write: true },
    ),
  navCounts: (signal) => respond(() => ({ requests: 4, documents: db().bookings.filter((booking) => booking.document.status === "submitted").length }), { signal }),
};
