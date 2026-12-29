"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { toast } from "@/components/ui";
import { api, getErrorMessage, isApiError } from "@/lib/api";
import type { Roster, Scan } from "@/lib/api/schemas/field";
import { queryKeys } from "@/lib/query/keys";
import { kept, outboxStore, type OutboxItem } from "@/lib/field/store";

const RETRY_EVERY = 15_000;

let items: readonly OutboxItem[] = [];
const listeners = new Set<() => void>();
const change = (next: readonly OutboxItem[]) => {
  items = next;
  for (const listener of listeners) listener();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const NONE: readonly OutboxItem[] = [];
export const useOutbox = () => useSyncExternalStore(subscribe, () => items, () => NONE);

/** Written to the phone first, then sent. So a scan is never lost, with or without signal (OFF-11). */
export async function addToOutbox(item: OutboxItem): Promise<void> {
  change([...items, item]);
  await outboxStore.add(item);
  window.dispatchEvent(new Event("tripit:outbox"));
}

async function done(sent: readonly OutboxItem[]): Promise<void> {
  const ids = new Set(sent.map((item) => item.id));
  await outboxStore.remove([...ids]);
  change(items.filter((item) => !ids.has(item.id)));
}

/** No signal, a slow server or a lost session: try again later. Any other answer will be the same next time. */
const canWait = (error: unknown) => !isApiError(error) || error.status >= 500 || error.status === 401 || error.status === 429;

/** Sends what is waiting while the app is open, now and again when the signal comes back. */
export function useSync(): void {
  const queryClient = useQueryClient();
  useEffect(() => {
    let busy = false;

    async function putScans(tripId: string, scans: Scan[]) {
      const update = (roster?: Roster) => roster && { ...roster, scans };
      queryClient.setQueriesData<Roster>({ queryKey: queryKeys.field.roster(tripId) }, update);
      const saved = update(await kept.get<Roster>(`roster:${tripId}`));
      if (saved) await kept.set(`roster:${tripId}`, saved);
    }

    async function sendScans(tripId: string) {
      const batch = items.filter((item) => item.type === "scan" && item.tripId === tripId).slice(0, 500) as Extract<OutboxItem, { type: "scan" }>[];
      const { scans, refused } = await api.field.sendScans(tripId, batch.map((item) => item.scan));
      // The answer goes on the screen before the waiting ones leave it, so nobody jumps off and on.
      await putScans(tripId, scans);
      await done(batch);
      if (refused.length) toast.error(`${refused.length} ${refused.length === 1 ? "scan was" : "scans were"} not saved. ${refused[0].reason}`);
    }

    async function sendOne(item: OutboxItem) {
      if (item.type === "scan") return sendScans(item.tripId);
      if (item.type === "arrival") queryClient.setQueryData(queryKeys.field.arrivals(item.tripId), await api.field.sendArrival(item.tripId, item.input));
      else queryClient.setQueryData(queryKeys.field.album(item.tripId), await api.field.addPhoto(item.tripId, item));
      await done([item]);
    }

    async function flush() {
      if (busy) return;
      busy = true;
      try {
        while (items.length) {
          const [item] = items;
          try {
            await sendOne(item);
          } catch (error) {
            if (canWait(error)) return;
            await done(item.type === "scan" ? items.filter((other) => other.type === "scan" && other.tripId === item.tripId) : [item]);
            toast.error(`${item.type === "scan" ? "The scans were" : item.type === "arrival" ? "The message was" : "The photo was"} not sent. ${getErrorMessage(error)}`);
          }
        }
      } finally {
        busy = false;
      }
    }

    const start = () => void flush();
    void outboxStore.all().then((stored) => {
      const known = new Set(items.map((item) => item.id));
      change([...stored.filter((item) => !known.has(item.id)), ...items]);
      start();
    }, () => toast.error("This browser cannot keep data. Do not use private mode for the trip day."));
    const timer = setInterval(start, RETRY_EVERY);
    window.addEventListener("tripit:outbox", start);
    window.addEventListener("online", start);
    return () => {
      clearInterval(timer);
      window.removeEventListener("tripit:outbox", start);
      window.removeEventListener("online", start);
    };
  }, [queryClient]);
}
