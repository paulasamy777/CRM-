"use client";

import { useQuery } from "@tanstack/react-query";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth/SessionProvider";
import { cn } from "@/lib/cn";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { SearchTrigger } from "./CommandMenu";
import { ThemeToggle } from "./ThemeToggle";
import { isActive, visibleNav, type NavItem } from "./nav";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href={routes.today} className="flex w-fit items-center gap-3 rounded-control">
      {/* The real logo is yellow on transparent, so it sits on the brand ink in both themes (UX-05). */}
      <span className={cn("flex shrink-0 items-center justify-center rounded-control bg-brand p-1.5", compact ? "size-9" : "size-10")}>
        <Image src="/images/tripit-logo.png" alt="" width={28} height={30} priority />
      </span>
      <span className="leading-tight">
        <span className="block font-semibold">TripIt</span>
        {compact ? null : <span className="block text-sm text-muted">Back office</span>}
      </span>
    </Link>
  );
}

function NavLink({ item, count, active, onNavigate }: { item: NavItem; count?: number; active: boolean; onNavigate?: () => void }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-[42px] items-center gap-3 rounded-control border border-transparent px-3 text-[15px] text-muted transition-colors duration-150 hover:bg-subtle hover:text-text pointer-coarse:h-11",
        active && "border-line bg-subtle font-medium text-text",
      )}
    >
      <Icon aria-hidden="true" className="size-[18px] shrink-0" />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {count ? (
        <span className="text-sm tabular-nums">
          {count}
          <span className="sr-only"> {item.count?.label}</span>
        </span>
      ) : null}
    </Link>
  );
}

/** The same list for the fixed sidebar and the phone drawer. */
export function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { permissions } = useSession();
  const counts = useQuery({
    queryKey: queryKeys.navCounts,
    queryFn: ({ signal }) => api.session.navCounts(signal),
    // Pauses by itself while the tab is hidden.
    refetchInterval: 60_000,
  });

  return (
    <nav aria-label="Main" className="flex flex-col gap-5">
      {visibleNav(permissions).map((group) => (
        <div key={group.label}>
          <h2 className="mb-1.5 px-3 text-xs font-normal tracking-wider text-muted uppercase">{group.label}</h2>
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => (
              <li key={item.href}>
                <NavLink
                  item={item}
                  active={isActive(item.href, pathname)}
                  count={item.count && counts.data?.[item.count.key]}
                  onNavigate={onNavigate}
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/);
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
}

function UserBadge() {
  const { user } = useSession();
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-on-primary">
        {initials(user.name)}
      </span>
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-[15px] font-medium">{user.name}</span>
        <span className="block truncate text-sm text-muted">{user.roleName}</span>
      </span>
    </div>
  );
}

export function SidebarFooter() {
  return (
    <div className="flex w-full items-center justify-between gap-2">
      <UserBadge />
      <ThemeToggle />
    </div>
  );
}

export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-panel lg:flex">
      <div className="px-4 pt-4 pb-3">
        <Brand />
        <div className="mt-4">
          <SearchTrigger />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <NavList />
      </div>
      <div className="border-t border-line px-4 py-3">
        <SidebarFooter />
      </div>
    </aside>
  );
}
