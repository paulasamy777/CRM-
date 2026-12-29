"use client";

import { ArrowLeft, CloudOff, FileText, Images, Megaphone, RefreshCw, ScanLine, Users } from "lucide-react";
import Link from "next/link";
import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";
import { useEffect, useMemo, useState } from "react";
import { ErrorState, SkeletonRows } from "@/components/feedback";
import { Brand } from "@/components/shell/Sidebar";
import { UserMenu } from "@/components/shell/UserMenu";
import { Button, IconButton, toast } from "@/components/ui";
import { api } from "@/lib/api";
import type { Roster } from "@/lib/api/schemas/field";
import { useSession } from "@/lib/auth/SessionProvider";
import { cn } from "@/lib/cn";
import { formatDateRange, formatDateTime } from "@/lib/dates";
import { queryKeys } from "@/lib/query/keys";
import { routes } from "@/lib/routes";
import { Album } from "./Album";
import { Headcount } from "./Headcount";
import { addToOutbox, useOutbox, useSync } from "./outbox";
import { People } from "./People";
import { kept } from "@/lib/field/store";
import { TripList } from "./TripList";
import { Updates } from "./Updates";
import { useKept, useOnline } from "./useKept";

const TABS = ["count", "people", "updates", "album"] as const;
const TAB = {
  count: { label: "Headcount", icon: ScanLine },
  people: { label: "People", icon: Users },
  updates: { label: "Updates", icon: Megaphone },
  album: { label: "Album", icon: Images },
};

/** Another person on the same phone never sees what the last one kept. */
function useOwnStore(): boolean {
  const { user } = useSession();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void (async () => {
      try {
        if ((await kept.get<string>("owner")) !== user.id) {
          await kept.clear();
          await kept.set("owner", user.id);
        }
        // Ask the browser not to throw this away when the phone is full.
        await navigator.storage?.persist?.();
      } catch {
        // The sync says it when nothing can be kept.
      }
      setReady(true);
    })();
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") void navigator.serviceWorker.register("/field-sw.js", { scope: "/field" }).catch(() => {});
  }, [user.id]);
  return ready;
}

export function FieldApp() {
  const ready = useOwnStore();
  const [{ trip, tab }, go] = useQueryStates({ trip: parseAsString, tab: parseAsStringLiteral(TABS).withDefault("count") }, { history: "push" });
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      {ready ? trip ? <TripDay key={trip} tripId={trip} tab={tab} onTab={(next) => void go({ tab: next })} onBack={() => void go({ trip: null, tab: null })} /> : <Home onOpen={(id) => void go({ trip: id })} /> : <SkeletonRows rows={4} />}
      {ready ? <Sync /> : null}
    </div>
  );
}

function Sync() {
  useSync();
  return null;
}

/** Always says what the phone still has to send (OFF-13). */
function SignalLine() {
  const online = useOnline();
  const waiting = useOutbox().length;
  if (online && !waiting) return null;
  return (
    <p role="status" className={cn("flex items-center gap-2 border-b px-4 py-2 text-sm", online ? "border-line bg-subtle" : "border-warning-line bg-warning-bg text-warning")}>
      {online ? <RefreshCw aria-hidden="true" className="size-4 shrink-0" /> : <CloudOff aria-hidden="true" className="size-4 shrink-0" />}
      {online ? `Sending ${waiting}` : waiting ? `No signal. ${waiting} waiting to send.` : "No signal. You can keep working."}
    </p>
  );
}

function Home({ onOpen }: { onOpen: (id: string) => void }) {
  const { permissions } = useSession();
  return (
    <>
      <header className="flex min-h-14 items-center justify-between gap-3 border-b border-line bg-panel px-4 py-2">
        <Brand compact />
        <UserMenu />
      </header>
      <SignalLine />
      <main className="flex flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl">Trip day</h1>
        <TripList onOpen={onOpen} />
        {permissions.includes("today.view") ? (
          <Link href={routes.today} className="self-start text-sm text-muted underline underline-offset-4">
            Back to the CRM
          </Link>
        ) : null}
      </main>
    </>
  );
}

function TripDay({ tripId, tab, onTab, onBack }: { tripId: string; tab: (typeof TABS)[number]; onTab: (tab: (typeof TABS)[number]) => void; onBack: () => void }) {
  const roster = useKept<Roster>(queryKeys.field.roster(tripId), `roster:${tripId}`, (signal) => api.field.roster(tripId, signal));
  const outbox = useOutbox();
  const scans = useMemo(() => [...(roster.data?.scans ?? []), ...outbox.flatMap((item) => (item.type === "scan" && item.tripId === tripId ? [item.scan] : []))], [roster.data, outbox, tripId]);
  const mark = (bookingId: string, stop: string, present: boolean) => {
    const id = crypto.randomUUID();
    void addToOutbox({ id, tripId, type: "scan", scan: { id, bookingId, stop, present, at: new Date().toISOString() } });
  };

  return (
    <>
      <header className="sticky top-0 z-20 bg-panel">
        <div className="flex min-h-14 items-center gap-1 border-b border-line px-2 py-1.5">
          <IconButton label="All trips" onClick={onBack} className="size-11 [&_svg]:size-5">
            <ArrowLeft />
          </IconButton>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[17px]">{roster.data?.trip.name ?? "Trip"}</h1>
            {roster.data ? <p className="truncate text-sm text-muted">{formatDateRange(roster.data.trip.startDate, roster.data.trip.endDate)}</p> : null}
          </div>
          {roster.data ? <SheetButton tripId={tripId} /> : null}
        </div>
        <SignalLine />
      </header>
      <main className="flex-1 px-4 pt-4 pb-24">
        {roster.isPending ? (
          <SkeletonRows rows={6} />
        ) : roster.data ? (
          <>
            {tab === "count" ? <Headcount roster={roster.data} scans={scans} onMark={mark} /> : null}
            {tab === "people" ? <People travellers={roster.data.travellers} /> : null}
            {tab === "updates" ? <Updates tripId={tripId} travellers={roster.data.travellers} /> : null}
            {tab === "album" ? <Album tripId={tripId} travellers={roster.data.travellers} /> : null}
            <p className="mt-6 text-center text-sm text-muted">Travellers as of {formatDateTime(roster.data.at)}</p>
          </>
        ) : (
          <ErrorState error={roster.error} what="this trip" onRetry={roster.retry} />
        )}
      </main>
      <nav aria-label="Trip day" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)]">
        <ul className="mx-auto grid max-w-xl grid-cols-4">
          {TABS.map((key) => {
            const { label, icon: Icon } = TAB[key];
            return (
              <li key={key}>
                <button type="button" aria-current={tab === key ? "page" : undefined} onClick={() => onTab(key)} className="flex h-15 w-full flex-col items-center justify-center gap-1 text-[13px] text-muted -outline-offset-2 aria-[current=page]:font-medium aria-[current=page]:text-text">
                  <Icon aria-hidden="true" className="size-5" />
                  {label}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

/** The newest PDF when there is signal, the kept one when there is not (OFF-12). */
function SheetButton({ tripId }: { tripId: string }) {
  const [loading, setLoading] = useState(false);
  const open = async () => {
    setLoading(true);
    try {
      const saved = await kept.get<Blob>(`sheet:${tripId}`).catch(() => undefined);
      const file = await api.field.sheet(tripId, saved && AbortSignal.timeout(8000)).then(
        async (fresh) => {
          await kept.set(`sheet:${tripId}`, fresh).catch(() => {});
          return fresh;
        },
        (error) => {
          if (saved) return saved;
          throw error;
        },
      );
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = "trip-sheet.pdf";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    } catch {
      toast.error("The trip sheet is not on this phone yet. Open it once with signal.");
    } finally {
      setLoading(false);
    }
  };
  return (
    <Button size="sm" loading={loading} icon={<FileText />} onClick={() => void open()}>
      Sheet
    </Button>
  );
}
