import type { PermissionKey } from "./permissions";

interface Toggle {
  key: PermissionKey;
  label: string;
  /** Turned on together with this one, because it makes no sense alone. */
  needs?: PermissionKey;
}

export interface Feature {
  label: string;
  toggles: Toggle[];
}

const see = (key: PermissionKey): Toggle => ({ key, label: "See" });
const change = (key: PermissionKey, needs: PermissionKey): Toggle => ({ key, label: "Change", needs });

/** The matrix on the Roles page. Every key is in it once. */
export const FEATURES: { group: string; features: Feature[] }[] = [
  {
    group: "Daily work",
    features: [
      { label: "Today", toggles: [see("today.view")] },
      { label: "Requests", toggles: [see("requests.view"), change("requests.manage", "requests.view")] },
      { label: "ID review", toggles: [{ key: "documents.review", label: "Open and review" }] },
      { label: "Payments", toggles: [see("payments.view"), { key: "payments.record", label: "Record", needs: "payments.view" }, { key: "payments.waive", label: "Waive late fees", needs: "payments.view" }, { key: "payments.refund", label: "Refund", needs: "payments.view" }] },
      { label: "Card fees and totals charged", toggles: [see("finance.view")] },
    ],
  },
  {
    group: "Trips",
    features: [
      { label: "Bookings", toggles: [see("bookings.view"), change("bookings.manage", "bookings.view")] },
      { label: "Trips", toggles: [see("trips.view"), change("trips.manage", "trips.view")] },
      { label: "Rooms and buses", toggles: [see("logistics.view"), change("logistics.manage", "logistics.view")] },
      { label: "Trip-day app", toggles: [{ key: "field.use", label: "Use" }] },
    ],
  },
  {
    group: "Directory and reports",
    features: [
      { label: "Schools", toggles: [see("schools.view")] },
      { label: "Families", toggles: [see("families.view")] },
      { label: "School and family details", toggles: [{ key: "directory.manage", label: "Change" }] },
      { label: "Reports", toggles: [see("reports.view")] },
      { label: "Exports", toggles: [{ key: "exports.run", label: "Download" }] },
    ],
  },
  {
    group: "Admin",
    features: [
      { label: "Website content", toggles: [{ key: "content.manage", label: "Change" }] },
      { label: "Settings", toggles: [{ key: "settings.manage", label: "Change" }] },
      { label: "Team", toggles: [{ key: "team.manage", label: "Change" }] },
      { label: "Roles", toggles: [{ key: "roles.manage", label: "Change" }] },
      { label: "Audit log", toggles: [see("audit.view")] },
    ],
  },
];

const toggles = FEATURES.flatMap(({ features }) => features.flatMap((feature) => feature.toggles));

/** Turning one on brings what it needs. Turning one off takes away what needed it. */
export function togglePermission(permissions: readonly PermissionKey[], key: PermissionKey, on: boolean): PermissionKey[] {
  if (on) {
    const needs = toggles.find((toggle) => toggle.key === key)?.needs;
    return [...new Set([...permissions, key, ...(needs ? [needs] : [])])];
  }
  const gone = new Set([key, ...toggles.filter((toggle) => toggle.needs === key).map((toggle) => toggle.key)]);
  return permissions.filter((item) => !gone.has(item));
}

const NAMES = new Map<string, string>(FEATURES.flatMap(({ features }) => features.flatMap(({ label, toggles: keys }) => keys.map((toggle) => [toggle.key, `${label}: ${toggle.label.toLowerCase()}`] as const))));
/** For the audit log, such as "Payments: record, Reports: see". */
export const describePermissions = (keys: readonly string[]) => keys.map((key) => NAMES.get(key) ?? key).join(", ") || null;
