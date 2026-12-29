"use client";

import { useQuery } from "@tanstack/react-query";
import { Command } from "cmdk";
import { CornerDownLeft, MoveDown, MoveUp, Route, Search, Ticket, Users, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { Dialog as DialogPrimitive } from "radix-ui";
import { createContext, use, useEffect, useRef, useState, type ReactNode } from "react";
import { Spinner } from "@/components/ui";
import { api, getErrorMessage } from "@/lib/api";
import type { SearchHit } from "@/lib/api/schemas/search";
import { useSession } from "@/lib/auth/SessionProvider";
import { cn } from "@/lib/cn";
import { leave } from "@/lib/leave";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { useDebounced } from "@/lib/useDebounced";
import { commandForKey, filterCommands, visibleActions, visiblePages, type CommandItem } from "./commands";

const OpenContext = createContext<() => void>(() => {});
export const useCommandMenu = () => use(OpenContext);

function Key({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-line px-1.5 font-sans text-xs text-muted [&_svg]:size-3.5">
      {children}
    </kbd>
  );
}

/** True while the person types, or while something else is open on top of the page. */
const isBusy = (target: EventTarget | null) =>
  (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) ||
  document.querySelector("[role=dialog], [role=alertdialog], [role=menu]") !== null;

/** Holds the menu and its keyboard shortcuts (DSH-05). */
export function CommandMenuProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { permissions } = useSession();
  const [open, setOpen] = useState(false);
  // Kept in memory only, because it can hold names of families.
  const [recent, setRecent] = useState<CommandItem[]>([]);
  const pressedG = useRef(0);

  const go = (item: CommandItem) => {
    setOpen(false);
    setRecent((items) => [item, ...items.filter((other) => other.key !== item.key)].slice(0, 3));
    leave(() => router.push(item.href));
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      setOpen((value) => !value);
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || isBusy(event.target)) return;
    const afterG = event.timeStamp - pressedG.current < 1_000;
    pressedG.current = event.key.toLowerCase() === "g" ? event.timeStamp : 0;
    const command = commandForKey([...visiblePages(permissions), ...visibleActions(permissions)], event.key, afterG);
    if (!command) return;
    event.preventDefault();
    leave(() => router.push(command.href));
  };
  const latest = useRef(onKeyDown);
  useEffect(() => {
    latest.current = onKeyDown;
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => latest.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  return (
    <OpenContext value={() => setOpen(true)}>
      {children}
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 animate-[fade-in_150ms_ease-out] bg-overlay" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="fixed inset-x-3 top-3 z-50 mx-auto max-w-xl animate-[pop-in_150ms_ease-out] overflow-hidden rounded-dialog border border-line bg-canvas shadow-float focus:outline-none sm:top-[12dvh]"
          >
            <DialogPrimitive.Title className="sr-only">Search or jump to</DialogPrimitive.Title>
            <MenuBody recent={recent} onSelect={go} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </OpenContext>
  );
}

const toItems = (hits: SearchHit[], icon: LucideIcon, href: (id: string) => string): CommandItem[] =>
  hits.map((hit) => ({ key: hit.id, label: hit.title, detail: hit.detail, href: href(hit.id), icon }));

function MenuBody({ recent, onSelect }: { recent: CommandItem[]; onSelect: (item: CommandItem) => void }) {
  const { permissions } = useSession();
  const [text, setText] = useState("");
  const q = useDebounced(text.trim(), 200);
  const isSearch = q.length >= 2;
  const search = useQuery({ queryKey: queryKeys.search(q), queryFn: ({ signal }) => api.search(q, signal), enabled: isSearch });
  // Old results go away as soon as the text changes, so Enter never opens one of them.
  const found = q === text.trim() ? search.data : undefined;

  const groups = [
    { heading: "Recent", items: text.trim() ? [] : recent },
    { heading: "Trips", items: toItems(found?.trips ?? [], Route, (id) => routes.trip(id)) },
    { heading: "Bookings", items: toItems(found?.bookings ?? [], Ticket, routes.booking) },
    { heading: "Families", items: toItems(found?.families ?? [], Users, routes.family) },
    { heading: "Go to", items: filterCommands(visiblePages(permissions), text) },
    { heading: "Actions", items: filterCommands(visibleActions(permissions), text) },
  ].filter((group) => group.items.length > 0);
  const count = groups.reduce((sum, group) => sum + group.items.length, 0);
  const waiting = text.trim().length >= 2 && (q !== text.trim() || search.isFetching);

  return (
    <Command shouldFilter={false} loop label="Search or jump to">
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Search aria-hidden="true" className="size-4.5 shrink-0 text-muted" />
        <Command.Input
          value={text}
          onValueChange={setText}
          placeholder="Search trips, people or actions"
          className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
        />
        {waiting ? <Spinner /> : null}
        <DialogPrimitive.Close className="flex h-11 items-center rounded-lg">
          <Key>Esc</Key>
          <span className="sr-only">Close</span>
        </DialogPrimitive.Close>
      </div>
      <Command.List className="max-h-[min(28rem,60dvh)] overflow-y-auto p-2">
        {search.isError && isSearch ? (
          <p role="alert" className="px-3 py-3 text-sm text-danger">
            {getErrorMessage(search.error)}
          </p>
        ) : null}
        {count === 0 && !waiting ? <p className="px-3 py-8 text-center text-muted">Nothing found for “{text.trim()}”.</p> : null}
        {groups.map((group) => (
          <Command.Group
            key={group.heading}
            heading={group.heading}
            className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-sm [&_[cmdk-group-heading]]:text-muted"
          >
            {group.items.map((item) => (
              <Command.Item
                key={item.key}
                value={`${group.heading}:${item.key}`}
                onSelect={() => onSelect(item)}
                className={cn("flex min-h-12 cursor-pointer items-center gap-3 rounded-control px-3 py-1.5 data-[selected=true]:bg-subtle")}
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-canvas text-muted">
                  <item.icon aria-hidden="true" className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{item.label}</span>
                  {item.detail ? <span className="block truncate text-sm text-muted">{item.detail}</span> : null}
                </span>
                {item.keys ? (
                  <span aria-hidden="true" className="hidden gap-1 sm:flex">
                    {item.keys.map((key) => (
                      <Key key={key}>{key}</Key>
                    ))}
                  </span>
                ) : null}
              </Command.Item>
            ))}
          </Command.Group>
        ))}
      </Command.List>
      <div className="flex items-center justify-between gap-4 border-t border-line px-4 py-2.5 text-sm text-muted">
        <span aria-hidden="true" className="hidden items-center gap-1.5 sm:flex">
          <Key>
            <MoveUp />
          </Key>
          <Key>
            <MoveDown />
          </Key>
          Move
          <span className="ml-3">
            <Key>
              <CornerDownLeft />
            </Key>
          </span>
          Open
        </span>
        <span aria-live="polite" className="tabular-nums">
          {count === 1 ? "1 result" : `${count} results`}
        </span>
      </div>
    </Command>
  );
}

/** Looks like a search box, opens the menu. */
export function SearchTrigger() {
  const open = useCommandMenu();
  return (
    <button
      type="button"
      onClick={open}
      aria-keyshortcuts="Control+K Meta+K"
      className="flex h-10 w-full items-center gap-2.5 rounded-control border border-line bg-canvas px-3 text-left text-[15px] text-muted transition-colors duration-150 hover:border-input-line pointer-coarse:h-11"
    >
      <Search aria-hidden="true" className="size-4 shrink-0" />
      <span className="min-w-0 flex-1 truncate">Search or jump to</span>
      <span aria-hidden="true" className="text-sm">
        Ctrl K
      </span>
    </button>
  );
}
