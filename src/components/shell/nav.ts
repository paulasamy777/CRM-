import {
  BedDouble,
  BusFront,
  ChartColumn,
  FileCheck,
  House,
  Images,
  Inbox,
  KeyRound,
  Route,
  ScanLine,
  School,
  ScrollText,
  Settings,
  Ticket,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { NavCounts } from "@/lib/api/schemas/session";
import type { PermissionKey } from "@/lib/auth/permissions";
import { routes } from "@/lib/routes";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  permission: PermissionKey;
  count?: { key: keyof NavCounts; label: string };
  /** Second key after G, for example G then R. */
  shortcut?: string;
}

/** DSH-01. Suppliers stays out: it has no data model yet (DSH-141). */
export const navGroups: { label: string; items: NavItem[] }[] = [
  {
    label: "Daily work",
    items: [
      { label: "Today", href: routes.today, icon: House, permission: "today.view" },
      {
        label: "Requests",
        href: routes.requests,
        icon: Inbox,
        permission: "requests.view",
        count: { key: "requests", label: "waiting for a reply" },
        shortcut: "R",
      },
      {
        label: "ID review",
        href: routes.idReview,
        icon: FileCheck,
        permission: "documents.review",
        count: { key: "documents", label: "waiting for review" },
        shortcut: "I",
      },
      { label: "Payments", href: routes.payments, icon: Wallet, permission: "payments.view" },
    ],
  },
  {
    label: "Trips",
    items: [
      { label: "Trips", href: routes.trips, icon: Route, permission: "trips.view" },
      { label: "Bookings", href: routes.bookings, icon: Ticket, permission: "bookings.view", shortcut: "B" },
      { label: "Buses", href: routes.buses, icon: BusFront, permission: "logistics.view" },
      { label: "Rooms", href: routes.rooms, icon: BedDouble, permission: "logistics.view" },
      { label: "Trip day", href: routes.field, icon: ScanLine, permission: "field.use" },
    ],
  },
  {
    label: "Directory",
    items: [
      { label: "Schools", href: routes.schools, icon: School, permission: "schools.view" },
      { label: "Families", href: routes.families, icon: Users, permission: "families.view" },
    ],
  },
  {
    label: "Admin",
    items: [
      { label: "Reports", href: routes.reports, icon: ChartColumn, permission: "reports.view" },
      { label: "Content", href: routes.content, icon: Images, permission: "content.manage" },
      { label: "Team", href: routes.team, icon: UserCog, permission: "team.manage" },
      { label: "Roles", href: routes.roles, icon: KeyRound, permission: "roles.manage" },
      { label: "Settings", href: routes.settings, icon: Settings, permission: "settings.manage" },
      { label: "Audit", href: routes.audit, icon: ScrollText, permission: "audit.view" },
    ],
  },
];

/** Items without permission are not shown, and a group with no items disappears (RBAC-02). */
export function visibleNav(permissions: readonly PermissionKey[]) {
  return navGroups
    .map((group) => ({ ...group, items: group.items.filter((item) => permissions.includes(item.permission)) }))
    .filter((group) => group.items.length > 0);
}

/** /payments/cancellations belongs to Payments, but /trips does not match /trips-old. */
export const isActive = (href: string, pathname: string) => pathname === href || pathname.startsWith(`${href}/`);
