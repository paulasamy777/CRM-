import { Inbox, Plus, Send, type LucideIcon } from "lucide-react";
import type { PermissionKey } from "@/lib/auth/permissions";
import { routes } from "@/lib/routes";
import { visibleNav } from "./nav";

export interface CommandItem {
  key: string;
  label: string;
  detail?: string;
  href: string;
  icon: LucideIcon;
  keys?: string[];
}

const actions: (CommandItem & { permission: PermissionKey })[] = [
  { key: "new-trip", label: "New trip", href: `${routes.trips}?new=1`, icon: Plus, keys: ["N"], permission: "trips.manage" },
  { key: "new-lead", label: "New lead", detail: "Add a school that called or wrote", href: `${routes.requests}?new=1`, icon: Inbox, permission: "requests.manage" },
  {
    key: "payment-reminders",
    label: "Send payment reminders",
    detail: "Pick the families with an overdue payment",
    href: `${routes.bookings}?view=overdue`,
    icon: Send,
    permission: "bookings.manage",
  },
];

export const visibleActions = (permissions: readonly PermissionKey[]): CommandItem[] =>
  actions.filter((action) => permissions.includes(action.permission));

export const visiblePages = (permissions: readonly PermissionKey[]): CommandItem[] =>
  visibleNav(permissions)
    .flatMap((group) => group.items)
    .map(({ href, label, icon, shortcut }) => ({ key: href, label, href, icon, keys: shortcut ? ["G", shortcut] : undefined }));

/** Every typed word has to appear somewhere in the label or its detail. */
export function filterCommands(items: CommandItem[], q: string): CommandItem[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((item) => words.every((word) => `${item.label} ${item.detail ?? ""}`.toLowerCase().includes(word)));
}

/** Finds the command for one key press. `afterG` is true when G was pressed just before. */
export function commandForKey(items: CommandItem[], key: string, afterG: boolean): CommandItem | undefined {
  const pressed = key.toUpperCase();
  return items.find(({ keys }) => (afterG ? keys?.length === 2 && keys[1] === pressed : keys?.length === 1 && keys[0] === pressed));
}
